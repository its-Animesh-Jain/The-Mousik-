from fastapi import APIRouter, HTTPException, Query, Depends
from starlette.concurrency import run_in_threadpool
from routes.auth import get_current_user
from models import User
import services.ytmusic as ytmusic
from services.ytmusic import MusicServiceError

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def search(
    q: str = Query(..., min_length=1),
    limit: int = Query(20, ge=1, le=50),
    _: User = Depends(get_current_user),
):
    try:
        songs = await run_in_threadpool(ytmusic.search_songs, q, limit=limit)
    except MusicServiceError as e:
        raise HTTPException(status_code=502, detail="Music search service unavailable") from e
    return {"songs": songs}


@router.get("/home")
async def home(_: User = Depends(get_current_user)):
    try:
        shelves = await run_in_threadpool(ytmusic.get_home)
    except MusicServiceError as e:
        raise HTTPException(status_code=502, detail="Music recommendations unavailable") from e
    return {"shelves": shelves}
