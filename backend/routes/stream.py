import logging
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from models import User
from routes.auth import get_current_user
from services.auth import decode_token
from services.ytdlp import resolve_stream_url

router = APIRouter(prefix="/stream", tags=["stream"])
logger = logging.getLogger(__name__)

# Headers forwarded from the upstream CDN response to the browser.
# This subset is enough for range-based seeking in HTML5 <audio>.
_FORWARD_HEADERS = {
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
}


# ---------------------------------------------------------------------------
# Auth helper for query-param token
# ---------------------------------------------------------------------------
# HTML5 <audio> / Howler cannot attach custom request headers, so the audio
# proxy route accepts the JWT via ?token= instead of Authorization: Bearer.
# The token is validated identically to the header-based path.
# ---------------------------------------------------------------------------

async def _get_user_from_query_token(
    token: Optional[str] = Query(default=None),
) -> User:
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    # Import here to avoid circular dep at module level
    from sqlalchemy.ext.asyncio import AsyncSession
    from sqlalchemy import select
    from database import get_db
    # We need a db session — reuse the dependency machinery manually
    # by pulling it from the dependency injector via a sub-dependency.
    raise HTTPException(status_code=500, detail="Use _get_user_from_query_token_dep instead")


# Real implementation wired as a proper FastAPI dependency:
async def _query_token_user(
    token: Optional[str] = Query(default=None),
) -> User:
    from sqlalchemy import select
    from database import AsyncSessionLocal
    from models import User as UserModel

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user_id: Optional[str] = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    async with AsyncSessionLocal() as db:
        result = await db.execute(select(UserModel).where(UserModel.id == user_id))
        user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------------------------------------------------------------------------
# Resolve endpoint (kept for backwards-compat / debugging)
# ---------------------------------------------------------------------------

@router.get("/{video_id}")
async def stream_resolve(
    video_id: str,
    _: User = Depends(get_current_user),
):
    """
    Return the resolved CDN URL metadata.  The browser must NOT use this URL
    directly for playback — the CDN token is IP-bound to this server.
    Use GET /stream/{video_id}/audio for actual playback.
    """
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video id")

    result = await run_in_threadpool(resolve_stream_url, video_id)
    if not result:
        raise HTTPException(
            status_code=502,
            detail="Could not resolve stream. The video may be unavailable or region-locked.",
        )
    # Return metadata only — omit the raw CDN url to avoid accidental direct use.
    return {"ext": result["ext"], "duration": result["duration"]}


# ---------------------------------------------------------------------------
# Audio proxy endpoint
# ---------------------------------------------------------------------------

@router.get("/{video_id}/audio")
async def stream_audio(
    video_id: str,
    request: Request,
    _: User = Depends(_query_token_user),
):
    """
    Resolve the YouTube audio stream and proxy bytes back to the browser.

    Accepts auth via ?token=<jwt> because HTML5 <audio> / Howler cannot
    attach Authorization headers.

    Forwards Range / Content-Range so the browser can seek without
    re-downloading from the start.
    """
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video id")

    info = await run_in_threadpool(resolve_stream_url, video_id)
    if not info:
        raise HTTPException(
            status_code=502,
            detail="Could not resolve stream. The video may be unavailable or region-locked.",
        )

    cdn_url: str = info["url"]
    ext: str = info["ext"]

    # Map extension to MIME type for the browser.
    mime = "audio/webm" if ext == "webm" else "audio/mp4"

    # Forward the browser's Range header so partial-content / seeking works.
    upstream_headers: dict[str, str] = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/120.0.0.0 Safari/537.36"
        ),
    }
    range_header = request.headers.get("range")
    if range_header:
        upstream_headers["Range"] = range_header

    async def _stream_generator(client: httpx.AsyncClient, upstream_response: httpx.Response):
        try:
            async for chunk in upstream_response.aiter_bytes(chunk_size=64 * 1024):
                yield chunk
        finally:
            await upstream_response.aclose()
            await client.aclose()

    client = httpx.AsyncClient(timeout=httpx.Timeout(connect=10, read=30, write=30, pool=10))
    try:
        upstream = await client.send(
            client.build_request("GET", cdn_url, headers=upstream_headers),
            stream=True,
        )
    except httpx.TimeoutException:
        await client.aclose()
        logger.error("Timeout reaching CDN for %s", video_id)
        raise HTTPException(status_code=504, detail="Stream CDN timed out")
    except httpx.RequestError as exc:
        await client.aclose()
        logger.error("CDN request error for %s: %s", video_id, exc)
        raise HTTPException(status_code=502, detail="Stream CDN unreachable")

    if upstream.status_code not in (200, 206):
        await upstream.aclose()
        await client.aclose()
        logger.error("CDN returned %s for %s", upstream.status_code, video_id)
        raise HTTPException(status_code=502, detail="Stream CDN returned an error")

    # Forward range metadata. StreamingResponse sets Content-Type from media_type;
    # forwarding the upstream Content-Type too would create a duplicate header.
    response_headers: dict[str, str] = {}
    for key, value in upstream.headers.items():
        normalized_key = key.lower()
        if normalized_key in _FORWARD_HEADERS and normalized_key != "content-type":
            response_headers[normalized_key] = value

    status_code = 206 if upstream.status_code == 206 else 200

    return StreamingResponse(
        _stream_generator(client, upstream),
        status_code=status_code,
        headers=response_headers,
        media_type=mime,
    )
