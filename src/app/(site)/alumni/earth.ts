import { canvasRenderer, webglRenderer, type EarthRenderer } from './earth-renderers'
import './earth.css'

type City = { id: string; name: string; lat: number; lon: number }
type EarthOptions = {
  cities: readonly City[]
  selectedId: string
  onActivate(id: string, trigger: HTMLButtonElement, keyboard: boolean): void
  onUnavailable(): void
}
type View = { lon: number; lat: number }
type Travel = View & { dLon: number; dLat: number; elapsed: number; duration: number }
type Gesture = View & {
  id: number; x: number; y: number
  capture: HTMLElement; dragged: boolean; cancelled: boolean
}
const radians = Math.PI / 180
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const wrap = (longitude: number) => ((longitude + 180) % 360 + 360) % 360 - 180

export function createEarth(host: HTMLElement, options: EarthOptions) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController()
  const { signal } = events
  const image = new Image()
  const surface = document.createElement('div')
  surface.className = 'earth-surface'
  const halo = document.createElement('div')
  halo.className = 'earth-halo'
  const label = document.createElement('span')
  label.className = 'earth-marker-label'
  label.setAttribute('aria-hidden', 'true')
  let canvas = document.createElement('canvas')
  surface.append(halo, canvas, label)
  host.append(surface)

  let renderer: EarthRenderer | null = null
  let selected = options.selectedId
  let { lon, lat } = options.cities.find(city => city.id === selected)!
  let travel: Travel | null = null
  let gesture: Gesture | null = null
  let suppressClick = false
  let visible = false
  let destroyed = false
  let frame = 0, lastDraw = 0, pixelSize = 0
  let dirty = true
  let width = 0, height = 0, radius = 0

  const markers = options.cities.map(city => {
    const marker = document.createElement('button')
    marker.type = 'button'
    marker.className = 'earth-marker'
    marker.dataset.cityId = city.id
    marker.setAttribute('aria-label', city.name)
    marker.setAttribute('aria-controls', 'atlas-city-card')
    marker.setAttribute('aria-expanded', 'false')
    marker.disabled = true
    marker.addEventListener('click', event => {
      if (event.detail === 0) options.onActivate(city.id, marker, true)
      else if (!suppressClick) activateAt(event.clientX, event.clientY, marker)
    }, { signal })
    surface.append(marker)
    return { city, marker, x: 0, y: 0 }
  })

  function activateAt(clientX: number, clientY: number, trigger: HTMLButtonElement) {
    const bounds = surface.getBoundingClientRect()
    const x = clientX - bounds.left, y = clientY - bounds.top
    const hitRadius = trigger.offsetWidth / 2
    let closest = trigger, distance = Infinity
    // Two near-side buttons can overlap near the limb. Use the nearest beacon.
    for (const point of markers) {
      if (point.marker.disabled) continue
      const dx = x - point.x, dy = y - point.y
      if (Math.abs(dx) > hitRadius || Math.abs(dy) > hitRadius) continue
      const squared = dx * dx + dy * dy
      if (squared < distance) { closest = point.marker; distance = squared }
    }
    options.onActivate(closest.dataset.cityId!, closest, false)
  }

  function markSelected(expanded: boolean) {
    for (const { city, marker } of markers) {
      marker.dataset.selected = String(city.id === selected)
      marker.setAttribute('aria-expanded', String(expanded && city.id === selected))
    }
    label.textContent = options.cities.find(city => city.id === selected)?.name ?? ''
  }

  function canDraw() {
    return visible && !document.hidden && radius > 0
  }

  function draw() {
    // Texture decoding and backend recovery can finish while the globe is offscreen.
    // The next visibility notification invalidates the view and paints it on demand.
    if (!renderer || !canDraw()) return
    renderer.draw(lon, lat)
    const sin = Math.sin(lat * radians), cos = Math.cos(lat * radians)
    label.style.visibility = 'hidden'
    for (const point of markers) {
      const { city, marker } = point
      const delta = (city.lon - lon) * radians
      const phi = city.lat * radians, cp = Math.cos(phi), sp = Math.sin(phi)
      const depth = sp * sin + cp * cos * Math.cos(delta)
      const shown = depth > 0.025
      marker.disabled = !shown
      marker.style.visibility = shown ? 'visible' : 'hidden'
      if (!shown) continue
      const x = width / 2 + radius * cp * Math.sin(delta)
      const y = height / 2 - radius * (sp * cos - cp * sin * Math.cos(delta))
      point.x = x
      point.y = y
      marker.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`
      if (city.id === selected) {
        label.style.visibility = 'visible'
        const left = clamp(x + 13, 12, width - label.offsetWidth - 12)
        const top = clamp(y - 24, 12, height - label.offsetHeight - 12)
        label.style.transform = `translate(${left}px, ${top}px)`
      }
    }
    dirty = false
  }

  function schedule() {
    if (!destroyed && renderer && !frame && canDraw()) {
      frame = requestAnimationFrame(render)
    }
  }

  function animating() {
    return !gesture && (!media.matches || travel !== null)
  }

  function invalidate() {
    dirty = true
    schedule()
  }

  function stopFrame() {
    cancelAnimationFrame(frame)
    frame = 0
    lastDraw = 0
  }

  function render(now: number) {
    frame = 0
    if (!renderer || !canDraw()) { lastDraw = 0; return }
    const elapsed = lastDraw ? now - lastDraw : 0
    const minimumFrameTime = renderer.backend === 'canvas' ? 1000 / 24 : 1000 / 32
    if (dirty || !lastDraw || elapsed >= minimumFrameTime) {
      if (travel && !gesture) {
        travel.elapsed += elapsed
        const t = Math.min(travel.elapsed / travel.duration, 1)
        const progress = t * t * (3 - 2 * t)
        lon = wrap(travel.lon + travel.dLon * progress)
        lat = travel.lat + travel.dLat * progress
        if (t === 1) travel = null
      } else if (!gesture && !media.matches) {
        lon = wrap(lon + elapsed * 360 / 100_000)
      }
      try {
        draw()
      } catch {
        recoverRenderer()
        return
      }
      lastDraw = now
    }
    if (animating()) schedule()
    else lastDraw = 0
  }

  function measure() {
    const rect = host.getBoundingClientRect()
    width = rect.width
    height = rect.height
    radius = Math.max(0, Math.min(width * 0.425, height * 0.414))
    for (const element of [canvas, halo]) {
      const r = radius + (element === halo ? 1 : 0)
      element.style.left = `${width / 2 - r}px`
      element.style.top = `${height / 2 - r}px`
      element.style.width = element.style.height = `${2 * r}px`
    }
    const size = Math.max(1, Math.round(radius * 2 * Math.min(devicePixelRatio || 1, 1.6)))
    if (renderer && size !== pixelSize) {
      renderer.resize(size)
      pixelSize = size
    }
  }

  function moveTo(target: View) {
    lastDraw = 0
    const dLon = wrap(target.lon - lon), dLat = target.lat - lat
    if (!renderer || media.matches || Math.abs(dLon) + Math.abs(dLat) < 0.2) {
      lon = target.lon
      lat = target.lat
      travel = null
    } else {
      travel = { lon, lat, dLon, dLat, elapsed: 0, duration: clamp(Math.hypot(dLon, dLat) * 7, 340, 1020) }
    }
    invalidate()
  }

  function select(id: string, expanded: boolean) {
    const city = options.cities.find(item => item.id === id)
    if (destroyed || !city) return
    selected = id
    markSelected(expanded)
    if (expanded) {
      moveTo(city)
      return
    }
    if (travel) {
      travel = null
      lastDraw = 0
    }
    invalidate()
  }

  function startGesture(event: PointerEvent) {
    if (gesture && gesture.id !== event.pointerId) {
      gesture.cancelled = true
      suppressClick = true
      return
    }
    if (!event.isPrimary || event.button !== 0 || !renderer) return
    const capture = (event.target instanceof Element && event.target.closest('button.earth-marker')) || surface
    if (!(capture instanceof HTMLElement)) return
    suppressClick = false
    travel = null
    stopFrame()
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, lon, lat, capture, dragged: false, cancelled: false }
    capture.setPointerCapture(event.pointerId)
  }

  function drag(event: PointerEvent) {
    if (!gesture || gesture.id !== event.pointerId || gesture.cancelled) return
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y
    if (!gesture.dragged) {
      if (Math.hypot(dx, dy) < 5) return
      suppressClick = true
      if (event.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) {
        gesture.cancelled = true
        return
      }
      gesture.dragged = true
      // A beacon can rotate behind the limb during a long drag.
      if (gesture.capture !== surface) {
        gesture.capture = surface
        surface.setPointerCapture(event.pointerId)
      }
      surface.dataset.dragging = 'true'
    }
    lon = wrap(gesture.lon - dx * 58 / Math.max(radius, 1))
    lat = clamp(gesture.lat + dy * 58 / Math.max(radius, 1), -85, 85)
    invalidate()
  }

  function releaseGesture(cancelled: boolean) {
    if (!gesture) return
    const { id, capture } = gesture
    gesture = null
    if (cancelled) suppressClick = true
    delete surface.dataset.dragging
    if (capture.hasPointerCapture(id)) capture.releasePointerCapture(id)
    lastDraw = 0
    invalidate()
  }

  function endGesture(event: PointerEvent) {
    if (event.type === 'lostpointercapture' && event.target !== gesture?.capture) return
    if (gesture?.id === event.pointerId) releaseGesture(event.type !== 'pointerup')
  }

  function onVisibility() {
    if (document.hidden || !visible) {
      releaseGesture(true)
      stopFrame()
    } else invalidate()
  }

  const intersection = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting
    onVisibility()
  })
  const resizing = new ResizeObserver(() => {
    try {
      measure()
      invalidate()
    } catch {
      recoverRenderer()
    }
  })
  function destroy() {
    if (destroyed) return
    destroyed = true
    events.abort()
    stopFrame()
    intersection.disconnect()
    resizing.disconnect()
    renderer?.destroy()
    renderer = null
    surface.remove()
    delete host.dataset.earthBackend
  }

  // A canvas that has acquired a GL context cannot acquire a 2D context.
  function startCanvas() {
    stopFrame()
    const oldCanvas = canvas
    oldCanvas.removeEventListener('webglcontextlost', onContextLost)
    renderer?.destroy()
    renderer = null
    pixelSize = 0
    canvas = oldCanvas.cloneNode(false) as HTMLCanvasElement
    oldCanvas.replaceWith(canvas)
    renderer = canvasRenderer(canvas, image)
    measure()
    draw()
    host.dataset.earthBackend = renderer.backend
    if (animating()) schedule()
  }

  function recoverRenderer() {
    if (destroyed) return
    if (renderer?.backend === 'webgl') {
      try {
        startCanvas()
        return
      } catch {
        // Both backends failed; the React page retains the city list and details.
      }
    }
    destroy()
    options.onUnavailable()
  }

  function onContextLost(event: Event) {
    event.preventDefault()
    recoverRenderer()
  }

  document.addEventListener('visibilitychange', onVisibility, { signal })
  surface.addEventListener('pointerdown', startGesture, { signal })
  surface.addEventListener('pointermove', drag, { signal })
  surface.addEventListener('pointerup', endGesture, { signal })
  surface.addEventListener('pointercancel', endGesture, { signal })
  surface.addEventListener('lostpointercapture', endGesture, { signal })
  window.addEventListener('blur', () => releaseGesture(true), { signal })
  media.addEventListener('change', () => {
    if (media.matches && travel) {
      lon = wrap(travel.lon + travel.dLon)
      lat = travel.lat + travel.dLat
      travel = null
    }
    lastDraw = 0
    invalidate()
  }, { signal })
  intersection.observe(host)
  resizing.observe(host)
  markSelected(false)
  image.src = '/alumni/atlas.webp'
  const ready = image.decode().then(() => {
    if (destroyed) return
    try {
      renderer = webglRenderer(canvas, image, invalidate)
      measure()
      draw()
      host.dataset.earthBackend = renderer.backend
      canvas.addEventListener('webglcontextlost', onContextLost, { signal })
    } catch {
      startCanvas()
    }
    if (animating()) schedule()
  }).catch(error => {
    destroy()
    throw error
  })
  return { ready, select, destroy }
}
