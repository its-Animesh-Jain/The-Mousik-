from fastapi import APIRouter, Query, Depends
from routes.auth import get_current_user
from models import User
import services.ytmusic as ytmusic

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def search(
    q: str = Query(..., min_length=1),
    limit: int = Query(20, ge=1, le=50),
    _: User = Depends(get_current_user),
):
    songs = ytmusic.search_songs(q, limit=limit)
    return {"songs": songs}


@router.get("/home")
async def home(_: User = Depends(get_current_user)):
    return {"shelves": ytmusic.get_home()}
