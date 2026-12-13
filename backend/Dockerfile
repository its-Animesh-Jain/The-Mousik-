FROM python:3.11-slim

ARG DENO_VERSION=2.9.9

# ffmpeg is required by yt-dlp for audio extraction
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl unzip \
    && deno_arch="$(dpkg --print-architecture)" \
    && case "$deno_arch" in \
        amd64) deno_arch=x86_64 ;; \
        arm64) deno_arch=aarch64 ;; \
        *) echo "Unsupported architecture for Deno: $deno_arch" >&2; exit 1 ;; \
    esac \
    && curl --fail --location --silent --show-error \
        "https://github.com/denoland/deno/releases/download/v${DENO_VERSION}/deno-${deno_arch}-unknown-linux-gnu.zip" \
        --output /tmp/deno.zip \
    && unzip -q /tmp/deno.zip -d /usr/local/bin \
    && chmod +x /usr/local/bin/deno \
    && rm /tmp/deno.zip \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Run migrations then start the server.
# $PORT is supplied by Render at runtime; default to 8000 for local testing.
CMD alembic upgrade head && \
    uvicorn main:app --host 0.0.0.0 --port "${PORT:-8000}"
