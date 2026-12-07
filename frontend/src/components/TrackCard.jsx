import React, { useState } from 'react'
import usePlayerStore from '../store/playerStore'
import api from '../lib/api'

export default function TrackCard({ track, queue = [], index = 0, showQueue = true }) {
  const { play, playQueue, track: currentTrack, playing } = usePlayerStore()
  const [menuOpen, setMenuOpen] = useState(false)
  const [playlists, setPlaylists] = useState([])
  const [showPlaylists, setShowPlaylists] = useState(false)

  const isCurrentTrack = currentTrack?.videoId === track.videoId

  function formatDuration(secs) {
    if (!secs) return ''
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  async function handlePlay() {
    if (showQueue && queue.length > 1) {
      await playQueue(queue, index)
    } else {
      await play(track)
    }
  }

  async function fetchPlaylists() {
    try {
      const { data } = await api.get('/library/playlists')
      setPlaylists(data.playlists)
      setShowPlaylists(true)
    } catch (_) {}
  }

  async function addToPlaylist(playlistId) {
    try {
      await api.post(`/library/playlists/${playlistId}/tracks`, {
        videoId: track.videoId,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationSeconds: track.durationSeconds,
        thumbnailUrl: track.thumbnailUrl,
      })
      setMenuOpen(false)
      setShowPlaylists(false)
    } catch (_) {}
  }

  return (
    <div
      className={`flex items-center gap-3 px-3 py-2 rounded-lg group hover:bg-surface-overlay transition-colors relative ${isCurrentTrack ? 'bg-surface-overlay' : ''}`}
    >
      {/* Thumbnail / play indicator */}
      <div className="relative w-10 h-10 flex-shrink-0 cursor-pointer" onClick={handlePlay}>
        {track.thumbnailUrl ? (
          <img src={track.thumbnailUrl} alt={track.title} className="w-full h-full rounded object-cover" />
        ) : (
          <div className="w-full h-full rounded bg-surface-border flex items-center justify-center">
            <svg className="w-4 h-4 text-text-muted" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/>
            </svg>
          </div>
        )}
        <div className={`absolute inset-0 rounded bg-black/50 flex items-center justify-center transition-opacity ${isCurrentTrack && playing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
          {isCurrentTrack && playing ? (
            <div className="flex gap-0.5 items-end h-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="w-1 bg-accent rounded-full animate-bounce" style={{ height: `${[12, 16, 10][i - 1]}px`, animationDelay: `${i * 0.1}s` }} />
              ))}
            </div>
          ) : (
            <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z"/>
            </svg>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0 cursor-pointer" onClick={handlePlay}>
        <p className={`text-sm font-medium truncate ${isCurrentTrack ? 'text-accent' : 'text-text-primary'}`}>
          {track.title}
        </p>
        <p className="text-xs text-text-secondary truncate">{track.artist}</p>
      </div>

      {/* Album */}
      {track.album && (
        <p className="text-xs text-text-muted truncate hidden md:block max-w-[140px]">{track.album}</p>
      )}

      {/* Duration */}
      <span className="text-xs text-text-muted w-10 text-right flex-shrink-0">
        {formatDuration(track.durationSeconds)}
      </span>

      {/* Context menu */}
      <div className="relative">
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={`More options for ${track.title}`}
          className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-text-primary transition-all p-1 rounded"
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
          </svg>
        </button>

        {menuOpen && (
          <div className="absolute right-0 bottom-8 bg-surface-overlay border border-surface-border rounded-lg shadow-xl z-10 py-1 w-44 animate-fade-in">
            {!showPlaylists ? (
              <>
                <button
                  onClick={() => { usePlayerStore.getState().enqueue(track); setMenuOpen(false) }}
                  className="w-full text-left px-4 py-2 text-sm text-text-secondary hover:text-text-primary hover:bg-surface-border transition-colors"
                >
                  Add to queue
                </button>
                <button
                  onClick={fetchPlaylists}
                  className="w-full text-left px-4 py-2 text-sm text-text-secondary hover:text-text-primary hover:bg-surface-border transition-colors"
                >
                  Add to playlist
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setShowPlaylists(false)}
                  className="w-full text-left px-4 py-2 text-sm text-text-muted hover:text-text-primary hover:bg-surface-border transition-colors flex items-center gap-2"
                >
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
                  Back
                </button>
                {playlists.length === 0 && (
                  <p className="px-4 py-2 text-xs text-text-muted">No playlists yet</p>
                )}
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    onClick={() => addToPlaylist(pl.id)}
                    className="w-full text-left px-4 py-2 text-sm text-text-secondary hover:text-text-primary hover:bg-surface-border transition-colors truncate"
                  >
                    {pl.name}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
