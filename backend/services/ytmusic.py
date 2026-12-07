import json
import logging
import os
from typing import Optional

from ytmusicapi import YTMusic

logger = logging.getLogger(__name__)


class MusicServiceError(Exception):
    pass


# ---------------------------------------------------------------------------
# Auth setup
# ---------------------------------------------------------------------------
# On Render, set YTMUSIC_AUTH_JSON to the raw JSON string produced by:
#   python -c "import ytmusicapi; ytmusicapi.setup('oauth')"
# Never commit that value — paste it into Render's Environment Variables UI.
# Locally, leave the variable unset; unauthenticated YTMusic() is used instead.
# ---------------------------------------------------------------------------

_AUTH_PATH = "/tmp/ytmusic_auth.json"
_client: Optional[YTMusic] = None


def _build_client() -> YTMusic:
    raw = os.environ.get("YTMUSIC_AUTH_JSON", "").strip()
    if raw:
        try:
            json.loads(raw)          # validate before writing
            with open(_AUTH_PATH, "w") as fh:
                fh.write(raw)
            logger.info("ytmusicapi: initialising with YTMUSIC_AUTH_JSON credentials")
            return YTMusic(_AUTH_PATH)
        except Exception as exc:
            logger.error("ytmusicapi: failed to load YTMUSIC_AUTH_JSON (%s) — falling back to unauthenticated", exc)

    logger.info("ytmusicapi: initialising unauthenticated (local/dev mode)")
    return YTMusic()


def get_client() -> YTMusic:
    global _client
    if _client is None:
        _client = _build_client()
    return _client


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def search_songs(query: str, limit: int = 20) -> list[dict]:
    try:
        yt = get_client()
        results = yt.search(query, filter="songs", limit=limit)
        tracks = [_normalize_track(r) for r in results if r.get("videoId")]
        if not tracks:
            logger.warning(
                "ytmusicapi search returned 0 results for %r — "
                "YouTube may be blocking this server IP. "
                "Set YTMUSIC_AUTH_JSON with valid browser/oauth credentials.",
                query,
            )
        return tracks
    except Exception as e:
        logger.error("YTMusic search error: %s", e, exc_info=True)
        raise MusicServiceError("YouTube Music search failed") from e


def get_home() -> list[dict]:
    try:
        yt = get_client()
        home = yt.get_home(limit=3)
        shelves = []
        for shelf in home:
            title = shelf.get("title", "")
            contents = shelf.get("contents", [])
            tracks = [_normalize_track(c) for c in contents if c.get("videoId")]
            if tracks:
                shelves.append({"title": title, "tracks": tracks})
        if not shelves:
            logger.warning(
                "ytmusicapi get_home returned 0 shelves — "
                "YouTube may be blocking this server IP. "
                "Set YTMUSIC_AUTH_JSON with valid browser/oauth credentials."
            )
        return shelves
    except Exception as e:
        logger.error("YTMusic get_home error: %s", e, exc_info=True)
        raise MusicServiceError("YouTube Music recommendations failed") from e


# ---------------------------------------------------------------------------
# Normalisation
# ---------------------------------------------------------------------------

def _normalize_track(raw: dict, album_title: str = "", album_thumb: str = None) -> dict:
    thumbnails = raw.get("thumbnails", [])
    thumbnail = thumbnails[-1]["url"] if thumbnails else album_thumb

    artists = raw.get("artists", [])
    artist_name = (
        ", ".join(a.get("name", "") for a in artists)
        if artists
        else raw.get("artist", {}).get("name", "Unknown")
    )

    album = raw.get("album", {})
    album_name = album.get("name", album_title) if isinstance(album, dict) else album_title

    duration = raw.get("duration_seconds") or raw.get("durationSeconds") or 0
    if not duration:
        dur_str = raw.get("duration", "0:00")
        if dur_str:
            parts = str(dur_str).split(":")
            try:
                if len(parts) == 2:
                    duration = int(parts[0]) * 60 + int(parts[1])
                elif len(parts) == 3:
                    duration = int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
            except ValueError:
                duration = 0

    return {
        "videoId": raw.get("videoId"),
        "title": raw.get("title", "Unknown"),
        "artist": artist_name,
        "album": album_name or None,
        "durationSeconds": duration,
        "thumbnailUrl": thumbnail,
    }
