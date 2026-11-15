import { create } from 'zustand'
import { Howl } from 'howler'
import api from '../lib/api'

let howl = null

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

  _tick: null, // interval id for progress updates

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

  // Play a single track (replaces queue)
  play: async (track) => {
    set({ loading: true, track, liked: false })
    try {
      const { data } = await api.get(`/stream/${track.videoId}`)
      const { url, ext } = data

      if (howl) {
        howl.unload()
        howl = null
      }

      howl = new Howl({
        src: [url],
        format: [ext],
        html5: true,
        volume: get().volume,
        onplay: () => {
          set({ playing: true, loading: false, duration: howl.duration() || track.durationSeconds || 0 })
          get()._startTick()
        },
        onpause: () => {
          set({ playing: false })
          get()._stopTick()
        },
        onend: () => {
          get()._stopTick()
          get().next()
        },
        onloaderror: () => {
          set({ loading: false, playing: false })
        },
      })

      howl.play()

      // Check liked status
      try {
        const { data: likeData } = await api.get(`/library/liked/${track.videoId}/status`)
        set({ liked: likeData.liked })
      } catch (_) {}

    } catch (err) {
      console.error('Stream resolve error:', err)
      set({ loading: false })
    }
  },

  // Add track to end of queue
  enqueue: (track) => {
    set((state) => ({ queue: [...state.queue, track] }))
  },

  // Replace queue and start playing from index 0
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
    // If more than 3s in, restart; otherwise go to previous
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
    if (!howl) return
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
