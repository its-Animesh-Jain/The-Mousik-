import axios from 'axios'

export function getApiErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg).filter(Boolean).join(', ') || fallback
  }
  return fallback
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Attach JWT to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('mousike_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// On 401, clear token and redirect to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthFormRequest = ['/auth/login', '/auth/register'].some((endpoint) =>
      err.config?.url?.endsWith(endpoint)
    )
    if (err.response?.status === 401 && !isAuthFormRequest) {
      localStorage.removeItem('mousike_token')
      localStorage.removeItem('mousike_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api
