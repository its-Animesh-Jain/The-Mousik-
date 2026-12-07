import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { getApiErrorMessage } from '../lib/api'

export default function Library() {
  const [playlists, setPlaylists] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => { fetchPlaylists() }, [])

  async function fetchPlaylists() {
    try {
      const { data } = await api.get('/library/playlists')
      setPlaylists(data.playlists)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load playlists.'))
    }
    finally { setLoading(false) }
  }

  async function createPlaylist(e) {
    e.preventDefault()
    if (!newName.trim()) return
    try {
      const { data } = await api.post('/library/playlists', { name: newName.trim() })
      setPlaylists((prev) => [data, ...prev])
      setNewName('')
      setCreating(false)
      setError(null)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create playlist.'))
    }
  }

  async function deletePlaylist(id) {
    if (!confirm('Delete this playlist?')) return
    try {
      await api.delete(`/library/playlists/${id}`)
      setPlaylists((prev) => prev.filter((p) => p.id !== id))
      setError(null)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not delete playlist.'))
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="p-6 animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-display text-2xl text-text-primary">Your Library</h2>
        <button
          onClick={() => setCreating(!creating)}
          className="btn-ghost flex items-center gap-2 text-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4"/>
          </svg>
          New playlist
        </button>
      </div>

      {error && <p className="text-red-400 text-sm mb-4" role="alert">{error}</p>}

      {creating && (
        <form onSubmit={createPlaylist} className="flex gap-3 mb-6 animate-fade-in">
          <label htmlFor="playlist-name" className="sr-only">Playlist name</label>
          <input
            id="playlist-name"
            name="name"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist name"
            className="input-field flex-1"
            autoFocus
          />
          <button type="submit" className="btn-primary">Create</button>
          <button type="button" onClick={() => setCreating(false)} className="btn-ghost">Cancel</button>
        </form>
      )}

      {playlists.length === 0 ? (
        <div className="text-center py-20 text-text-muted">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/>
          </svg>
          <p>No playlists yet</p>
          <p className="text-sm mt-1">Create one to start organizing your music</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {playlists.map((pl) => (
            <div key={pl.id} className="card group relative">
              <Link to={`/playlist/${pl.id}`} className="block">
                <div className="w-full aspect-square rounded-lg bg-surface-border mb-3 flex items-center justify-center">
                  <svg className="w-10 h-10 text-text-muted opacity-40" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/>
                  </svg>
                </div>
                <p className="text-text-primary text-sm font-medium truncate">{pl.name}</p>
                {pl.description && (
                  <p className="text-text-muted text-xs truncate mt-0.5">{pl.description}</p>
                )}
              </Link>
              <button
                onClick={() => deletePlaylist(pl.id)}
                className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 text-text-muted hover:text-red-400 transition-all"
                title="Delete playlist"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
