import React, { useEffect, useState } from 'react'
import api, { getApiErrorMessage } from '../lib/api'
import TrackCard from '../components/TrackCard'
import usePlayerStore from '../store/playerStore'

export default function Liked() {
  const [songs, setSongs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const playQueue = usePlayerStore((state) => state.playQueue)
  const currentLiked = usePlayerStore((state) => state.liked)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api.get('/library/liked')
      .then(({ data }) => {
        if (!cancelled) {
          setSongs(data.songs)
          setError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSongs([])
          setError(getApiErrorMessage(err, 'Could not load liked songs.'))
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [currentLiked])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="p-6 animate-fade-in">
      <div className="flex items-end gap-6 mb-8">
        <div className="w-36 h-36 rounded-xl bg-gradient-to-br from-accent/30 to-accent/10 flex items-center justify-center flex-shrink-0">
          <svg className="w-16 h-16 text-accent opacity-70" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>
        </div>
        <div>
          <p className="text-text-muted text-xs uppercase tracking-wider mb-1">Playlist</p>
          <h2 className="font-display text-3xl text-text-primary mb-2">Liked Songs</h2>
          <p className="text-text-muted text-sm">{songs.length} song{songs.length !== 1 ? 's' : ''}</p>
        </div>
      </div>

      {songs.length > 0 && (
        <button
          onClick={() => playQueue(songs, 0)}
          className="btn-primary flex items-center gap-2 mb-6"
        >
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z"/>
          </svg>
          Play all
        </button>
      )}

      {error ? (
        <p className="text-center py-16 text-red-400" role="alert">{error}</p>
      ) : songs.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>
          <p>No liked songs yet</p>
          <p className="text-sm mt-1">Heart a song while it's playing to save it here</p>
        </div>
      ) : (
        <div className="space-y-1">
          {songs.map((track, i) => (
            <TrackCard key={track.videoId + i} track={track} queue={songs} index={i} />
          ))}
        </div>
      )}
    </div>
  )
}
