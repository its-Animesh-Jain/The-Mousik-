from fastapi import APIRouter, HTTPException, Depends, Query
from routes.auth import get_current_user
from models import User
import httpx
import logging

router = APIRouter(prefix="/lyrics", tags=["lyrics"])
logger = logging.getLogger(__name__)

LRCLIB_BASE = "https://lrclib.net/api"


@router.get("")
async def get_lyrics(
    title: str = Query(...),
    artist: str = Query(...),
    duration: int = Query(0),
    _: User = Depends(get_current_user),
):
    """
    Fetch synced (LRC) or plain lyrics from LRCLIB.
    Returns synced lyrics when available, plain text as fallback.
    """
    params = {"track_name": title, "artist_name": artist}
    if duration:
        params["duration"] = duration

    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            resp = await client.get(f"{LRCLIB_BASE}/get", params=params)
        except httpx.RequestError as e:
            logger.error(f"LRCLIB request error: {e}")
            raise HTTPException(status_code=502, detail="Lyrics service unavailable")

    if resp.status_code == 404:
        raise HTTPException(status_code=404, detail="Lyrics not found")

    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Lyrics service error")

    data = resp.json()
    synced = data.get("syncedLyrics")
    plain = data.get("plainLyrics")

    return {
        "synced": synced,       # LRC format string, or null
        "plain": plain,         # plain text, or null
        "hasSynced": bool(synced),
    }
