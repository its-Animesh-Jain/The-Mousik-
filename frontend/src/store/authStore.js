import { create } from 'zustand'
import api, { getApiErrorMessage } from '../lib/api'

function getStoredUser() {
  const stored = localStorage.getItem('mousike_user')
  if (!stored) return null
  try {
    return JSON.parse(stored)
  } catch (_) {
    localStorage.removeItem('mousike_user')
    localStorage.removeItem('mousike_token')
    return null
  }
}

const useAuthStore = create((set) => ({
  user: getStoredUser(),
  token: localStorage.getItem('mousike_token') || null,
  loading: false,
  error: null,

  register: async (email, password, displayName) => {
    set({ loading: true, error: null })
    try {
      const { data } = await api.post('/auth/register', {
        email,
        password,
        display_name: displayName,
      })
      localStorage.setItem('mousike_token', data.access_token)
      localStorage.setItem('mousike_user', JSON.stringify(data.user))
      set({ user: data.user, token: data.access_token, loading: false })
      return true
    } catch (err) {
      set({ error: getApiErrorMessage(err, 'Registration failed'), loading: false })
      return false
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null })
    try {
      // OAuth2PasswordRequestForm expects form data with username/password
      const form = new URLSearchParams()
      form.append('username', email)
      form.append('password', password)
      const { data } = await api.post('/auth/login', form, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      })
      localStorage.setItem('mousike_token', data.access_token)
      localStorage.setItem('mousike_user', JSON.stringify(data.user))
      set({ user: data.user, token: data.access_token, loading: false })
      return true
    } catch (err) {
      set({ error: getApiErrorMessage(err, 'Login failed'), loading: false })
      return false
    }
  },

  logout: () => {
    localStorage.removeItem('mousike_token')
    localStorage.removeItem('mousike_user')
    set({ user: null, token: null })
  },

  clearError: () => set({ error: null }),
}))

export default useAuthStore
