import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api, { getApiErrorMessage } from '../lib/api'
import TrackCard from '../components/TrackCard'
import usePlayerStore from '../store/playerStore'

export default function Playlist() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [playlist, setPlaylist] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const { playQueue } = usePlayerStore()

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setPlaylist(null)
    setError(null)
    api.get(`/library/playlists/${id}`)
      .then(({ data }) => { if (!cancelled) setPlaylist(data) })
      .catch((err) => {
        if (!cancelled) setError(getApiErrorMessage(err, 'Could not load playlist.'))
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [id])

  async function removeTrack(trackId) {
    try {
      await api.delete(`/library/playlists/${id}/tracks/${trackId}`)
      setPlaylist((prev) => ({
        ...prev,
        tracks: prev.tracks.filter((t) => t.id !== trackId),
      }))
      setError(null)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not remove track from playlist.'))
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!playlist) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-400 mb-4" role="alert">{error || 'Playlist unavailable.'}</p>
        <button onClick={() => navigate('/library')} className="btn-ghost">Back to library</button>
      </div>
    )
  }

  const tracks = playlist?.tracks || []

  return (
    <div className="p-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-end gap-6 mb-8">
        <div className="w-36 h-36 rounded-xl bg-surface-border flex items-center justify-center flex-shrink-0">
          <svg className="w-16 h-16 text-text-muted opacity-30" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/>
          </svg>
        </div>
        <div>
          <p className="text-text-muted text-xs uppercase tracking-wider mb-1">Playlist</p>
          <h2 className="font-display text-3xl text-text-primary mb-2">{playlist?.name}</h2>
          {playlist?.description && (
            <p className="text-text-secondary text-sm mb-3">{playlist.description}</p>
          )}
          <p className="text-text-muted text-sm">{tracks.length} song{tracks.length !== 1 ? 's' : ''}</p>
        </div>
      </div>

      {error && <p className="text-red-400 text-sm mb-4" role="alert">{error}</p>}

      {/* Play all */}
      {tracks.length > 0 && (
        <button
          onClick={() => playQueue(tracks, 0)}
          className="btn-primary flex items-center gap-2 mb-6"
        >
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z"/>
          </svg>
          Play all
        </button>
      )}

      {/* Track list */}
      {tracks.length === 0 ? (
        <div className="text-center py-16 text-text-muted">
          <p>This playlist is empty.</p>
          <p className="text-sm mt-1">Search for songs and add them here.</p>
        </div>
      ) : (
        <div className="space-y-1">
          {tracks.map((track, i) => (
            <div key={track.id} className="group flex items-center">
              <div className="flex-1 min-w-0">
                <TrackCard
                  track={track}
                  queue={tracks}
                  index={i}
                />
              </div>
              <button
                onClick={() => removeTrack(track.id)}
                className="ml-2 opacity-0 group-hover:opacity-100 text-text-muted hover:text-red-400 transition-all p-1 flex-shrink-0"
                title="Remove from playlist"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
