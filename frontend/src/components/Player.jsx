import React from 'react'
import usePlayerStore from '../store/playerStore'

function formatTime(secs) {
  if (!secs || isNaN(secs)) return '0:00'
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function Player() {
  const {
    track, playing, loading, currentTime, duration, volume, liked, playbackError,
    togglePlay, seek, setVolume, next, prev, toggleLike,
  } = usePlayerStore()

  if (!track) return null

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-surface-raised border-t border-surface-border px-3 sm:px-6 py-2 sm:py-3 flex items-center gap-3 sm:gap-6 animate-slide-up">
      {/* Track info */}
      <div className="flex items-center gap-2 sm:gap-3 w-32 sm:w-64 min-w-0">
        {track.thumbnailUrl && (
          <img
            src={track.thumbnailUrl}
            alt={track.title}
            className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
          />
        )}
        <div className="min-w-0">
          <p className="text-text-primary text-sm font-medium truncate">{track.title}</p>
          {playbackError ? (
            <p className="text-red-400 text-xs truncate" role="status">{playbackError}</p>
          ) : (
            <p className="text-text-secondary text-xs truncate">{track.artist}</p>
          )}
        </div>
        {/* Like button */}
        <button
          onClick={toggleLike}
          className={`ml-1 sm:ml-2 flex-shrink-0 transition-colors ${liked ? 'text-accent' : 'text-text-muted hover:text-text-secondary'}`}
          title={liked ? 'Unlike' : 'Like'}
        >
          {liked ? (
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
            </svg>
          )}
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center gap-1 flex-1 min-w-0 max-w-xl">
        <div className="flex items-center gap-4 sm:gap-6">
          {/* Prev */}
          <button onClick={prev} aria-label="Previous track" className="text-text-secondary hover:text-text-primary transition-colors">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/>
            </svg>
          </button>

          {/* Play / Pause */}
          <button
            onClick={togglePlay}
            disabled={loading}
            aria-label={loading ? 'Loading track' : playing ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-accent hover:bg-accent-hover flex items-center justify-center transition-colors disabled:opacity-50"
          >
            {loading ? (
              <svg className="w-5 h-5 text-surface animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
              </svg>
            ) : playing ? (
              <svg className="w-5 h-5 text-surface" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
              </svg>
            ) : (
              <svg className="w-5 h-5 text-surface ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z"/>
              </svg>
            )}
          </button>

          {/* Next */}
          <button onClick={next} aria-label="Next track" className="text-text-secondary hover:text-text-primary transition-colors">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 18l8.5-6L6 6v12zm2.5-6 5.5 3.9V8.1L8.5 12zM16 6h2v12h-2z"/>
            </svg>
          </button>
        </div>

        {/* Progress bar */}
        <div className="flex items-center gap-2 w-full">
          <span className="text-text-muted text-xs w-8 text-right">{formatTime(currentTime)}</span>
          <div
            className="flex-1 h-1 bg-surface-border rounded-full cursor-pointer group relative"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              const pct = (e.clientX - rect.left) / rect.width
              seek(pct * duration)
            }}
          >
            <div
              className="h-full bg-accent rounded-full relative"
              style={{ width: `${progress}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-accent rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </div>
          <span className="text-text-muted text-xs w-8">{formatTime(duration)}</span>
        </div>
      </div>

      {/* Volume */}
      <div className="hidden sm:flex items-center gap-2 w-32">
        <svg className="w-4 h-4 text-text-secondary flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
          <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
        </svg>
        <input
          id="player-volume"
          name="volume"
          aria-label="Volume"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          className="w-full h-1 accent-accent cursor-pointer"
          style={{ accentColor: '#c9a84c' }}
        />
      </div>
    </div>
  )
}
