import yt_dlp
import logging
from typing import Optional

logger = logging.getLogger(__name__)

# yt-dlp options — audio only, best quality, no actual download.
# We extract the direct URL and hand it to the browser.
YDL_OPTS = {
    "format": "bestaudio[ext=webm]/bestaudio[ext=m4a]/bestaudio",
    "quiet": True,
    "no_warnings": True,
    "skip_download": True,
    "noplaylist": True,
    # Prefer opus/webm since browsers handle it natively.
    # Falls back to m4a (AAC) which all browsers support too.
}


def resolve_stream_url(video_id: str) -> Optional[dict]:
    """
    Return the direct audio stream URL for a YouTube video id.
    The URL points to Google's CDN — the browser streams it directly,
    this server never proxies audio bytes.

    Returns:
        {
            "url": str,          # direct googlevideo.com URL
            "ext": str,          # "webm" or "m4a"
            "duration": int,     # seconds
            "expire_approx": str # rough expiry info from URL params
        }
    """
    url = f"https://www.youtube.com/watch?v={video_id}"
    try:
        with yt_dlp.YoutubeDL(YDL_OPTS) as ydl:
            info = ydl.extract_info(url, download=False)
            if not info:
                return None

            # Pluck the best audio format
            formats = info.get("formats", [])
            audio_formats = [
                f for f in formats
                if f.get("acodec") != "none" and f.get("vcodec") == "none"
            ]
            if not audio_formats:
                # Fallback: use the resolved url directly
                stream_url = info.get("url")
                ext = info.get("ext", "webm")
            else:
                # Pick highest quality audio-only stream
                best = max(audio_formats, key=lambda f: f.get("abr") or 0)
                stream_url = best.get("url")
                ext = best.get("ext", "webm")

            if not stream_url:
                return None

            return {
                "url": stream_url,
                "ext": ext,
                "duration": info.get("duration", 0),
            }

    except yt_dlp.utils.DownloadError as e:
        logger.error(f"yt-dlp resolve error for {video_id}: {e}")
        return None
    except Exception as e:
        logger.error(f"Unexpected error resolving {video_id}: {e}")
        return None
