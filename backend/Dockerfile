FROM python:3.11-slim

# ffmpeg is required by yt-dlp for audio extraction
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Run migrations then start the server.
# $PORT is supplied by Render at runtime; default to 8000 for local testing.
CMD alembic upgrade head && \
    uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}"
