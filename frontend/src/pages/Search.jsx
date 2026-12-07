import React, { useState, useRef } from 'react'
import api from '../lib/api'
import TrackCard from '../components/TrackCard'

export default function Search() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const debounceRef = useRef(null)

  function handleChange(e) {
    const q = e.target.value
    setQuery(q)
    if (!q.trim()) { setResults(null); return }

    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => doSearch(q.trim()), 400)
  }

  async function doSearch(q) {
    setLoading(true)
    setError(null)
    try {
      const { data } = await api.get('/search', { params: { q, limit: 30 } })
      setResults(data)
    } catch (err) {
      setError('Search failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const songs = results?.songs || []

  return (
    <div className="p-6 animate-fade-in">
      {/* Search bar */}
      <div className="relative mb-6">
        <label htmlFor="music-search" className="sr-only">Search songs, artists, and albums</label>
        <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
        </svg>
        <input
          id="music-search"
          name="query"
          type="search"
          value={query}
          onChange={handleChange}
          placeholder="Search songs, artists, albums…"
          className="input-field pl-11"
          autoFocus
        />
        {loading && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        )}
      </div>

      {error && (
        <p className="text-red-400 text-sm mb-4">{error}</p>
      )}

      {/* Empty state */}
      {!query && !results && (
        <div className="text-center py-20 text-text-muted">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
          </svg>
          <p>Start typing to search</p>
        </div>
      )}

      {/* Results */}
      {songs.length > 0 && (
        <section>
          <h3 className="text-text-secondary text-xs uppercase tracking-wider mb-3 font-medium">Songs</h3>
          <div className="space-y-1">
            {songs.map((track, i) => (
              <TrackCard
                key={track.videoId + i}
                track={track}
                queue={songs}
                index={i}
              />
            ))}
          </div>
        </section>
      )}

      {results && songs.length === 0 && !loading && (
        <div className="text-center py-16 text-text-muted">
          <p>No results for "{query}"</p>
        </div>
      )}
    </div>
  )
}
