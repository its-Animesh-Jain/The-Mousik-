# The Mousikē

A personal music player web app — streams from YouTube Music, ad-free.

## Stack
- **Backend**: Python + FastAPI, yt-dlp, ytmusicapi, SQLite
- **Frontend**: React + Vite + Tailwind CSS, Howler.js, Zustand

---

## Prerequisites

Install these before anything else:

1. **Python 3.11+** — https://python.org/downloads (check "Add to PATH")
2. **Node.js 20+** — https://nodejs.org
3. **ffmpeg** — required by yt-dlp
   - Windows: `winget install ffmpeg` or download from https://ffmpeg.org/download.html and add to PATH
   - macOS: `brew install ffmpeg`
   - Linux: `sudo apt install ffmpeg`

---

## Local Development

### Backend

```bash
cd backend

# Create virtual environment
py -m venv .venv          # Windows
python3 -m venv .venv     # macOS/Linux

# Activate it
.venv\Scripts\activate    # Windows
source .venv/bin/activate # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Configure
copy .env.example .env    # Windows
cp .env.example .env      # macOS/Linux
# Edit .env — set a strong SECRET_KEY

# Run
uvicorn main:app --reload
# API is at http://localhost:8000
# Interactive docs at http://localhost:8000/docs
```

### Frontend

```bash
cd frontend
npm install

# Configure
copy .env.example .env    # Windows
cp .env.example .env      # macOS/Linux
# Leave VITE_API_URL blank for local dev (Vite proxies /api → localhost:8000)

npm run dev
# App is at http://localhost:5173
```

---

## Deployment

### Backend → Railway

1. Push the `backend/` folder to a GitHub repo (or the whole monorepo)
2. Create a new project on https://railway.app
3. Connect your GitHub repo, set root directory to `backend/`
4. Add environment variables in Railway dashboard:
   - `SECRET_KEY` — a long random string
   - `FRONTEND_URL` — your Vercel URL (e.g. `https://the-mousike.vercel.app`)
5. Railway auto-detects the `Procfile` and deploys

### Frontend → Vercel

1. Push the `frontend/` folder to GitHub
2. Import on https://vercel.com
3. Set root directory to `frontend/`
4. Add environment variable:
   - `VITE_API_URL` — your Railway backend URL
5. Deploy

---

## Project Structure

```
the-mousike/
├── backend/
│   ├── main.py           FastAPI app entry point
│   ├── database.py       SQLite async setup
│   ├── models/           SQLAlchemy models (User, Playlist, LikedSong)
│   ├── routes/           API route handlers
│   │   ├── auth.py       Register, login, /me
│   │   ├── search.py     Search + home feed
│   │   ├── stream.py     Resolve audio stream URL
│   │   ├── lyrics.py     Fetch synced lyrics from LRCLIB
│   │   └── library.py    Liked songs + playlists CRUD
│   └── services/
│       ├── auth.py       JWT + bcrypt
│       ├── ytmusic.py    ytmusicapi wrapper
│       └── ytdlp.py      yt-dlp stream resolver
└── frontend/
    └── src/
        ├── App.jsx        Routes + auth guard
        ├── store/
        │   ├── authStore.js   Login/register/logout state
        │   └── playerStore.js Queue, playback, like toggle
        ├── components/
        │   ├── Player.jsx     Bottom player bar
        │   ├── TrackCard.jsx  Song row with context menu
        │   └── Sidebar.jsx    Navigation
        └── pages/
            ├── Home.jsx       Home feed
            ├── Search.jsx     Search with debounce
            ├── Library.jsx    Playlist grid
            ├── Playlist.jsx   Single playlist view
            ├── Liked.jsx      Liked songs
            ├── Login.jsx
            └── Register.jsx
```
