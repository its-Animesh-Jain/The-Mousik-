from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from pydantic import BaseModel, field_validator
from typing import Optional
from database import get_db
from models import User, Playlist, PlaylistTrack, LikedSong
from routes.auth import get_current_user

router = APIRouter(prefix="/library", tags=["library"])


# ── schemas ───────────────────────────────────────────────────────────────────

class TrackIn(BaseModel):
    videoId: str
    title: str
    artist: str
    album: Optional[str] = None
    durationSeconds: Optional[int] = None
    thumbnailUrl: Optional[str] = None


class PlaylistCreate(BaseModel):
    name: str
    description: Optional[str] = None

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Playlist name cannot be empty")
        return name


# ── liked songs ───────────────────────────────────────────────────────────────

@router.get("/liked")
async def get_liked(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(LikedSong).where(LikedSong.user_id == user.id).order_by(LikedSong.liked_at.desc())
    )
    songs = result.scalars().all()
    return {"songs": [_serialize_liked(s) for s in songs]}


@router.post("/liked", status_code=status.HTTP_201_CREATED)
async def like_song(
    track: TrackIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Idempotent — liking an already-liked song is a no-op
    existing = await db.execute(
        select(LikedSong).where(LikedSong.user_id == user.id, LikedSong.video_id == track.videoId)
    )
    if existing.scalar_one_or_none():
        return {"liked": True}

    liked = LikedSong(
        user_id=user.id,
        video_id=track.videoId,
        title=track.title,
        artist=track.artist,
        album=track.album,
        duration_seconds=track.durationSeconds,
        thumbnail_url=track.thumbnailUrl,
    )
    db.add(liked)
    await db.commit()
    return {"liked": True}


@router.delete("/liked/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unlike_song(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await db.execute(
        delete(LikedSong).where(LikedSong.user_id == user.id, LikedSong.video_id == video_id)
    )
    await db.commit()


@router.get("/liked/{video_id}/status")
async def liked_status(
    video_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(LikedSong).where(LikedSong.user_id == user.id, LikedSong.video_id == video_id)
    )
    return {"liked": result.scalar_one_or_none() is not None}


# ── playlists ─────────────────────────────────────────────────────────────────

@router.get("/playlists")
async def get_playlists(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Playlist).where(Playlist.user_id == user.id).order_by(Playlist.created_at.desc())
    )
    playlists = result.scalars().all()
    return {"playlists": [_serialize_playlist(p) for p in playlists]}


@router.post("/playlists", status_code=status.HTTP_201_CREATED)
async def create_playlist(
    body: PlaylistCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    playlist = Playlist(user_id=user.id, name=body.name.strip(), description=body.description)
    db.add(playlist)
    await db.commit()
    await db.refresh(playlist)
    return _serialize_playlist(playlist)


@router.get("/playlists/{playlist_id}")
async def get_playlist(
    playlist_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    playlist = await _get_owned_playlist(playlist_id, user.id, db)
    tracks_result = await db.execute(
        select(PlaylistTrack)
        .where(PlaylistTrack.playlist_id == playlist_id)
        .order_by(PlaylistTrack.position)
    )
    tracks = tracks_result.scalars().all()
    data = _serialize_playlist(playlist)
    data["tracks"] = [_serialize_track(t) for t in tracks]
    return data


@router.delete("/playlists/{playlist_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_playlist(
    playlist_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    playlist = await _get_owned_playlist(playlist_id, user.id, db)
    await db.delete(playlist)
    await db.commit()


@router.post("/playlists/{playlist_id}/tracks", status_code=status.HTTP_201_CREATED)
async def add_track(
    playlist_id: str,
    track: TrackIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await _get_owned_playlist(playlist_id, user.id, db)

    # Next position = current max + 1
    result = await db.execute(
        select(PlaylistTrack).where(PlaylistTrack.playlist_id == playlist_id)
    )
    existing = result.scalars().all()
    position = max((t.position for t in existing), default=-1) + 1

    pt = PlaylistTrack(
        playlist_id=playlist_id,
        video_id=track.videoId,
        title=track.title,
        artist=track.artist,
        album=track.album,
        duration_seconds=track.durationSeconds,
        thumbnail_url=track.thumbnailUrl,
        position=position,
    )
    db.add(pt)
    await db.commit()
    return {"added": True, "position": position}


@router.delete("/playlists/{playlist_id}/tracks/{track_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_track(
    playlist_id: str,
    track_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await _get_owned_playlist(playlist_id, user.id, db)
    await db.execute(
        delete(PlaylistTrack).where(
            PlaylistTrack.id == track_id,
            PlaylistTrack.playlist_id == playlist_id,
        )
    )
    await db.commit()


# ── helpers ───────────────────────────────────────────────────────────────────

async def _get_owned_playlist(playlist_id: str, user_id: str, db: AsyncSession) -> Playlist:
    result = await db.execute(
        select(Playlist).where(Playlist.id == playlist_id, Playlist.user_id == user_id)
    )
    playlist = result.scalar_one_or_none()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return playlist


def _serialize_playlist(p: Playlist) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "description": p.description,
        "createdAt": p.created_at,
    }


def _serialize_track(t: PlaylistTrack) -> dict:
    return {
        "id": t.id,
        "videoId": t.video_id,
        "title": t.title,
        "artist": t.artist,
        "album": t.album,
        "durationSeconds": t.duration_seconds,
        "thumbnailUrl": t.thumbnail_url,
        "position": t.position,
    }


def _serialize_liked(s: LikedSong) -> dict:
    return {
        "videoId": s.video_id,
        "title": s.title,
        "artist": s.artist,
        "album": s.album,
        "durationSeconds": s.duration_seconds,
        "thumbnailUrl": s.thumbnail_url,
        "likedAt": s.liked_at,
    }
