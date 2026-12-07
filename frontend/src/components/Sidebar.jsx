import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import useAuthStore from '../store/authStore'
import usePlayerStore from '../store/playerStore'

const navItems = [
  {
    to: '/',
    label: 'Home',
    icon: (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>
      </svg>
    ),
  },
  {
    to: '/search',
    label: 'Search',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
      </svg>
    ),
  },
  {
    to: '/library',
    label: 'Library',
    icon: (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/>
      </svg>
    ),
  },
  {
    to: '/liked',
    label: 'Liked Songs',
    icon: (
      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
      </svg>
    ),
  },
]

export default function Sidebar() {
  const { user, logout } = useAuthStore()
  const stopPlayback = usePlayerStore((state) => state.stop)
  const navigate = useNavigate()

  function handleLogout() {
    stopPlayback()
    logout()
    navigate('/login')
  }

  return (
    <aside className="w-16 sm:w-56 flex-shrink-0 h-full pb-24 bg-surface flex flex-col border-r border-surface-border">
      {/* Logo */}
      <div className="px-3 sm:px-6 py-5 border-b border-surface-border text-center sm:text-left">
        <h1 className="font-display text-lg text-accent tracking-wide">
          <span className="hidden sm:inline">The Mousikē</span>
          <span className="sm:hidden" aria-label="The Mousikē">M</span>
        </h1>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            aria-label={label}
            className={({ isActive }) =>
              `flex items-center justify-center sm:justify-start gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-surface-overlay text-accent'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-overlay'
              }`
            }
          >
            {icon}
            <span className="hidden sm:inline">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User */}
      <div className="px-3 py-4 border-t border-surface-border">
        <div className="flex items-center justify-center sm:justify-start gap-3 px-0 sm:px-3 py-2">
          <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center flex-shrink-0">
            <span className="text-accent text-sm font-medium">
              {user?.displayName?.[0]?.toUpperCase() || '?'}
            </span>
          </div>
          <div className="hidden sm:block flex-1 min-w-0">
            <p className="text-text-primary text-sm truncate">{user?.displayName}</p>
            <p className="text-text-muted text-xs truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          aria-label="Sign out"
          className="w-full text-left flex items-center justify-center sm:justify-start gap-3 px-3 py-2 rounded-lg text-sm text-text-muted hover:text-text-primary hover:bg-surface-overlay transition-colors mt-1"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
          </svg>
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </aside>
  )
}
