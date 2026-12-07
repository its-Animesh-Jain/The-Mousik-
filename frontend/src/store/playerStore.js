import { create } from 'zustand'
import { Howl } from 'howler'
import api from '../lib/api'

let howl = null
let playbackRequestId = 0

// ---------------------------------------------------------------------------
// Build the audio proxy URL.
// HTML5 <audio> / Howler cannot attach Authorization headers, so the JWT is
// passed as a ?token= query parameter to GET /stream/{videoId}/audio.
// ---------------------------------------------------------------------------
function buildAudioUrl(videoId) {
  const base = import.meta.env.VITE_API_URL || ''
  const token = localStorage.getItem('mousike_token') || ''
  return `${base}/stream/${videoId}/audio?token=${encodeURIComponent(token)}`
}

const usePlayerStore = create((set, get) => ({
  // current track
  track: null,
  // queue
  queue: [],
  queueIndex: 0,
  // playback state
  playing: false,
  loading: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  // liked status of current track
  liked: false,
  playbackError: null,

  _tick: null,

  _startTick: () => {
    const { _tick } = get()
    if (_tick) clearInterval(_tick)
    const id = setInterval(() => {
      if (howl && howl.playing()) {
        set({ currentTime: howl.seek() || 0 })
      }
    }, 500)
    set({ _tick: id })
  },

  _stopTick: () => {
    const { _tick } = get()
    if (_tick) clearInterval(_tick)
    set({ _tick: null })
  },

  play: async (track) => {
    const requestId = ++playbackRequestId
    get()._stopTick()
    if (howl) {
      const previous = howl
      howl = null
      previous.unload()
    }
    set({
      loading: true,
      track,
      liked: false,
      playing: false,
      currentTime: 0,
      duration: 0,
      playbackError: null,
    })

    // Build the proxy URL — no API round-trip needed before playback starts.
    const audioUrl = buildAudioUrl(track.videoId)

    const currentHowl = new Howl({
      src: [audioUrl],
      // Howler infers format from the URL extension; with a path like
      // /audio?token=... it cannot, so we hint webm (CDN default).
      // The proxy sets Content-Type correctly so the browser handles it.
      format: ['webm', 'm4a'],
      html5: true,
      volume: get().volume,
      onplay: () => {
        if (howl !== currentHowl) return
        set({
          playing: true,
          loading: false,
          duration: currentHowl.duration() || track.durationSeconds || 0,
        })
        get()._startTick()
      },
      onpause: () => {
        if (howl !== currentHowl) return
        set({ playing: false })
        get()._stopTick()
      },
      onend: () => {
        if (howl !== currentHowl) return
        get()._stopTick()
        get().next()
      },
      onloaderror: (_id, err) => {
        if (howl !== currentHowl) return
        get()._stopTick()
        console.error('Howler load error:', err)
        set({ loading: false, playing: false, playbackError: 'This track could not be loaded.' })
      },
      onplayerror: (_id, err) => {
        if (howl !== currentHowl) return
        get()._stopTick()
        console.error('Howler play error:', err)
        set({ loading: false, playing: false, playbackError: 'Playback could not start. Try again.' })
      },
    })

    howl = currentHowl
    if (requestId === playbackRequestId) {
      currentHowl.play()
    }

    // Check liked status in background — don't block playback.
    if (requestId === playbackRequestId) {
      api.get(`/library/liked/${track.videoId}/status`)
        .then(({ data }) => {
          if (requestId === playbackRequestId) set({ liked: data.liked })
        })
        .catch(() => {})
    }
  },

  stop: () => {
    playbackRequestId += 1
    if (howl) {
      const current = howl
      howl = null
      current.stop()
      current.unload()
    }
    get()._stopTick()
    set({
      track: null,
      queue: [],
      queueIndex: 0,
      playing: false,
      loading: false,
      currentTime: 0,
      duration: 0,
      liked: false,
      playbackError: null,
    })
  },

  enqueue: (track) => {
    set((state) => ({ queue: [...state.queue, track] }))
  },

  playQueue: async (tracks, startIndex = 0) => {
    set({ queue: tracks, queueIndex: startIndex })
    if (tracks.length > 0) {
      await get().play(tracks[startIndex])
    }
  },

  next: async () => {
    const { queue, queueIndex } = get()
    if (queue.length === 0) return
    const nextIndex = (queueIndex + 1) % queue.length
    set({ queueIndex: nextIndex })
    await get().play(queue[nextIndex])
  },

  prev: async () => {
    const { queue, queueIndex, currentTime } = get()
    if (currentTime > 3) {
      howl?.seek(0)
      set({ currentTime: 0 })
      return
    }
    if (queue.length === 0) return
    const prevIndex = (queueIndex - 1 + queue.length) % queue.length
    set({ queueIndex: prevIndex })
    await get().play(queue[prevIndex])
  },

  togglePlay: () => {
    if (!howl) {
      const { track } = get()
      if (track) get().play(track)
      return
    }
    if (howl.playing()) {
      howl.pause()
    } else {
      howl.play()
      set({ playing: true })
      get()._startTick()
    }
  },

  seek: (seconds) => {
    if (howl) {
      howl.seek(seconds)
      set({ currentTime: seconds })
    }
  },

  setVolume: (vol) => {
    if (howl) howl.volume(vol)
    set({ volume: vol })
  },

  toggleLike: async () => {
    const { track, liked } = get()
    if (!track) return
    try {
      if (liked) {
        await api.delete(`/library/liked/${track.videoId}`)
        set({ liked: false })
      } else {
        await api.post('/library/liked', {
          videoId: track.videoId,
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationSeconds: track.durationSeconds,
          thumbnailUrl: track.thumbnailUrl,
        })
        set({ liked: true })
      }
    } catch (err) {
      console.error('Like toggle error:', err)
    }
  },
}))

export default usePlayerStore
