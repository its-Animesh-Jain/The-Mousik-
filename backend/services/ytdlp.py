import base64
import logging
import os
from typing import Optional

import yt_dlp

logger = logging.getLogger(__name__)

_COOKIE_PATH = "/tmp/yt_cookies.txt"

# ---------------------------------------------------------------------------
# Cookie setup
# ---------------------------------------------------------------------------
# On Render, set YTDLP_COOKIES_B64 to the base64-encoded contents of a
# Netscape-format cookies.txt exported from your browser while logged into
# YouTube (use the "Get cookies.txt LOCALLY" Chrome extension, for example).
# Encode it with:  base64 -w0 cookies.txt
# Never commit the raw file or the encoded value — paste into Render's UI.
# ---------------------------------------------------------------------------

def _ensure_cookies() -> Optional[str]:
    """
    Decode YTDLP_COOKIES_B64 to /tmp/yt_cookies.txt on first call.
    Returns the path if the cookie file is ready, None otherwise.
    """
    b64 = os.environ.get("YTDLP_COOKIES_B64", "").strip()
    if not b64:
        return None
    try:
        data = base64.b64decode(b64)
        with open(_COOKIE_PATH, "wb") as fh:
            fh.write(data)
        logger.info("yt-dlp: wrote cookie file from YTDLP_COOKIES_B64")
        return _COOKIE_PATH
    except Exception as exc:
        logger.error("yt-dlp: failed to decode YTDLP_COOKIES_B64 (%s) — proceeding without cookies", exc)
        return None


# Decode once at import time so every request reuses the file.
_COOKIE_FILE: Optional[str] = _ensure_cookies()


def _build_opts() -> dict:
    opts = {
        "format": "bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio",
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "noplaylist": True,
        # Fail fast: if YouTube is throttling / blocking, don't hang for 30s.
        "socket_timeout": 10,
    }
    if _COOKIE_FILE:
        opts["cookiefile"] = _COOKIE_FILE
    return opts


def resolve_stream_url(video_id: str) -> Optional[dict]:
    """
    Resolve a YouTube video ID to a direct audio stream URL.

    The caller (stream route) is responsible for proxying the bytes back to
    the browser — do NOT redirect the client to this URL directly, because
    googlevideo.com CDN tokens are bound to the requesting IP.

    Returns:
        {
            "url":      str,  # direct googlevideo.com URL
            "ext":      str,  # "webm" or "m4a"
            "duration": int,  # seconds
        }
        or None on failure.
    """
    url = f"https://www.youtube.com/watch?v={video_id}"
    try:
        with yt_dlp.YoutubeDL(_build_opts()) as ydl:
            info = ydl.extract_info(url, download=False)
            if not info:
                logger.error("yt-dlp: no info returned for %s", video_id)
                return None

            formats = info.get("formats", [])
            audio_formats = [
                f for f in formats
                if f.get("acodec") != "none" and f.get("vcodec") == "none"
            ]

            if audio_formats:
                best = max(audio_formats, key=lambda f: f.get("abr") or 0)
                stream_url = best.get("url")
                ext = best.get("ext", "webm")
            else:
                stream_url = info.get("url")
                ext = info.get("ext", "webm")

            if not stream_url:
                logger.error("yt-dlp: no stream URL in info for %s", video_id)
                return None

            return {
                "url": stream_url,
                "ext": ext,
                "duration": info.get("duration", 0),
            }

    except yt_dlp.utils.DownloadError as e:
        logger.error("yt-dlp resolve error for %s: %s", video_id, e)
        return None
    except Exception as e:
        logger.error("yt-dlp unexpected error for %s: %s", video_id, e)
        return None
