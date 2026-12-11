'use client'

import { useEffect, useRef, useState } from 'react'
import { fitnessReplay } from './fitness-model'

const last = fitnessReplay.length - 1
const duration = 1550

export function useFitnessClock(visible: boolean, held: boolean) {
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [reduced, setReduced] = useState(true)
  const [frame, setFrame] = useState({ generation: 0, phase: 0 })
  const elapsed = useRef(0)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    setReady(true)
    setReduced(media.matches)
    setPlaying(!media.matches)
    const change = () => {
      setReduced(media.matches)
      if (media.matches) {
        setPlaying(false)
        elapsed.current = Math.floor(elapsed.current / duration) * duration
        setFrame({ generation: elapsed.current / duration, phase: 0 })
      }
    }
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    if (!playing || !visible || held) return
    let id = 0,
      previous: number | undefined
    const tick = (now: number) => {
      if (previous !== undefined) elapsed.current += Math.min(100, now - previous)
      previous = now
      const generation = Math.min(last, Math.floor(elapsed.current / duration))
      const linear = Math.max(0, Math.min(1, ((elapsed.current % duration) / duration - 0.46) / 0.54))
      const phase =
        reduced || generation === last ? 0 : Math.round(linear * linear * (3 - 2 * linear) * 24) / 24
      setFrame((old) => (old.generation === generation && old.phase === phase ? old : { generation, phase }))
      if (generation === last) setPlaying(false)
      else id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [held, playing, reduced, visible])
  function seek(generation: number) {
    setPlaying(false)
    elapsed.current = generation * duration
    setFrame({ generation, phase: 0 })
  }
  function toggle() {
    if (playing) seek(frame.generation)
    else {
      if (frame.generation === last) seek(0)
      setPlaying(true)
    }
  }
  return { ...frame, ready, playing, reduced, seek, toggle }
}
