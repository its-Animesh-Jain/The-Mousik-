from fastapi import APIRouter, HTTPException, Depends
from starlette.concurrency import run_in_threadpool
from routes.auth import get_current_user
from models import User
from services.ytdlp import resolve_stream_url
import logging

router = APIRouter(prefix="/stream", tags=["stream"])
logger = logging.getLogger(__name__)


@router.get("/{video_id}")
async def stream(video_id: str, _: User = Depends(get_current_user)):
    """
    Resolve a YouTube video id to a direct audio stream URL.
    The browser fetches audio directly from Google's CDN — no bytes pass
    through this server.
    
    The returned URL is valid for roughly 6 hours (YouTube's CDN expiry).
    The frontend should re-call this endpoint if playback fails with a 403.
    """
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video id")

    result = await run_in_threadpool(resolve_stream_url, video_id)
    if not result:
        raise HTTPException(
            status_code=502,
            detail="Could not resolve stream. The video may be unavailable or region-locked.",
        )

    return result
