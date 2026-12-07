import React, { useEffect, useState } from 'react'
import api from '../lib/api'
import TrackCard from '../components/TrackCard'
import useAuthStore from '../store/authStore'

export default function Home() {
  const [shelves, setShelves] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const { user } = useAuthStore()

  useEffect(() => {
    api.get('/search/home')
      .then(({ data }) => setShelves(data.shelves || []))
      .catch(() => { setShelves([]); setError(true) })
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="p-6 space-y-8 animate-fade-in">
      <div>
        <h2 className="font-display text-2xl text-text-primary mb-1">
          Good {getTimeOfDay()}, {user?.displayName?.split(' ')[0]}
        </h2>
        <p className="text-text-secondary text-sm">What would you like to listen to?</p>
      </div>

      {error && (
        <p className="text-center py-16 text-text-muted">Recommendations are unavailable right now.</p>
      )}

      {!error && shelves.length === 0 && (
        <div className="text-center py-16 text-text-muted">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/>
          </svg>
          <p>No recommendations right now.</p>
          <p className="text-sm mt-1">Try searching for something.</p>
        </div>
      )}

      {shelves.map((shelf, si) => {
        const allTracks = shelf.tracks
        return (
          <section key={si}>
            <h3 className="text-text-primary font-medium mb-3">{shelf.title}</h3>
            <div className="space-y-1">
              {allTracks.map((track, ti) => (
                <TrackCard
                  key={track.videoId + ti}
                  track={track}
                  queue={allTracks}
                  index={ti}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function getTimeOfDay() {
  const h = new Date().getHours()
  if (h < 12) return 'morning'
  if (h < 17) return 'afternoon'
  return 'evening'
}
