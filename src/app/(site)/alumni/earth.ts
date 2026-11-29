import { canvasRenderer, webglRenderer, type EarthRenderer } from './earth-renderers'
import './earth.css'

type City = { id: string; name: string; lat: number; lon: number }
type EarthOptions = {
  cities: readonly City[]
  selectedId: string
  onSelect(id: string): void
  onRotationChange(value: boolean): void
  onResetRequest(): void
  onUnavailable(): void
}
type View = { lon: number; lat: number }
type Travel = View & { dLon: number; dLat: number; start: number; duration: number }
type Drag = View & { pointerId: number; x: number; y: number }
const initialView: View = { lon: 110, lat: 28 }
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
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', '毕业去向地球，拖动或使用方向键旋转，Home 复位')
  surface.append(halo, canvas, label)
  host.append(surface)

  let renderer: EarthRenderer | null = null
  let selected = options.selectedId
  let { lon, lat } = initialView
  let rotating = false
  let travel: Travel | null = null
  let drag: Drag | null = null
  let dragMoved = false
  let visible = false
  let destroyed = false
  let frame = 0, lastDraw = 0, pixelSize = 0
  let dirty = true
  let width = 0, height = 0, radius = 0

  const markers = options.cities.map(city => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'earth-marker'
    button.dataset.cityId = city.id
    button.setAttribute('aria-label', '在地球上选择' + city.name)
    button.append(document.createElement('span'))
    button.addEventListener('click', event => {
      if (event.detail > 0 && dragMoved) return
      select(city.id)
      options.onSelect(city.id)
    }, { signal })
    surface.append(button)
    return { city, button }
  })

  function markSelected() {
    for (const { city, button } of markers) {
      button.setAttribute('aria-pressed', String(city.id === selected))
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
    for (const { city, button } of markers) {
      const delta = (city.lon - lon) * radians
      const phi = city.lat * radians, cp = Math.cos(phi), sp = Math.sin(phi)
      const depth = sp * sin + cp * cos * Math.cos(delta)
      const shown = depth > 0.025
      button.style.visibility = shown ? 'visible' : 'hidden'
      if (!shown) continue
      const x = width / 2 + radius * cp * Math.sin(delta)
      const y = height / 2 - radius * (sp * cos - cp * sin * Math.cos(delta))
      button.style.transform = `translate(${Math.round(x - 10)}px, ${Math.round(y - 10)}px)`
      if (city.id === selected) {
        label.style.visibility = 'visible'
        const left = clamp(x + 13, 4, width - label.offsetWidth - 4)
        const top = clamp(y - 24, 4, height - 30)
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
    const elapsed = lastDraw ? now - lastDraw : 0
    if (dirty || !lastDraw || elapsed >= 29) {
      if (travel) {
        const t = clamp((now - travel.start) / travel.duration, 0, 1)
        const progress = t * t * (3 - 2 * t)
        lon = wrap(travel.lon + travel.dLon * progress)
        lat = travel.lat + travel.dLat * progress
        if (t === 1) travel = null
      } else if (rotating && !drag) {
        lon = wrap(lon + Math.min(elapsed, 64) * 0.0029)
      }
      try {
        draw()
      } catch {
        recoverRenderer()
        return
      }
      lastDraw = now
    }
    if (rotating || travel) schedule()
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

  function setRotation(value: boolean) {
    if (destroyed) return
    if (rotating !== value) {
      rotating = value
      lastDraw = 0
      options.onRotationChange(value)
    }
    if (rotating) travel = null
    invalidate()
  }

  function moveTo(target: View) {
    const dLon = wrap(target.lon - lon), dLat = target.lat - lat
    if (media.matches || Math.abs(dLon) + Math.abs(dLat) < 0.2) {
      lon = target.lon
      lat = target.lat
      travel = null
    } else {
      travel = { lon, lat, dLon, dLat, start: performance.now(), duration: clamp(Math.hypot(dLon, dLat) * 7, 340, 1020) }
    }
    invalidate()
  }

  function select(id: string) {
    const city = options.cities.find(item => item.id === id)
    if (destroyed || !city) return
    setRotation(false)
    selected = id
    markSelected()
    moveTo(city)
  }

  function reset() {
    if (destroyed) return
    setRotation(false)
    selected = 'shanghai'
    markSelected()
    moveTo(initialView)
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary || event.target === surface || event.target === halo) return
    dragMoved = false
    setRotation(false)
    travel = null
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, lon, lat }
    if (event.target === canvas) canvas.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (Math.hypot(dx, dy) > 3) dragMoved = true
    if (!dragMoved) return
    lon = wrap(drag.lon - dx * 58 / Math.max(radius, 1))
    lat = clamp(drag.lat + dy * 58 / Math.max(radius, 1), -85, 85)
    invalidate()
  }

  function onPointerUp(event: PointerEvent) {
    if (drag?.pointerId === event.pointerId) drag = null
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Home') {
      event.preventDefault()
      options.onResetRequest()
      return
    }
    switch (event.key) {
      case 'ArrowLeft': lon = wrap(lon - 9); break
      case 'ArrowRight': lon = wrap(lon + 9); break
      case 'ArrowUp': lat = clamp(lat + 7, -85, 85); break
      case 'ArrowDown': lat = clamp(lat - 7, -85, 85); break
      default: return
    }
    event.preventDefault()
    travel = null
    setRotation(false)
  }

  function onVisibility() {
    if (document.hidden || !visible) stopFrame()
    else invalidate()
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
    const hadFocus = document.activeElement === oldCanvas
    oldCanvas.removeEventListener('webglcontextlost', onContextLost)
    oldCanvas.removeEventListener('keydown', onKey)
    renderer?.destroy()
    renderer = null
    pixelSize = 0
    canvas = oldCanvas.cloneNode(false) as HTMLCanvasElement
    oldCanvas.replaceWith(canvas)
    canvas.addEventListener('keydown', onKey, { signal })
    drag = null
    renderer = canvasRenderer(canvas, image)
    measure()
    draw()
    host.dataset.earthBackend = renderer.backend
    if (hadFocus) canvas.focus({ preventScroll: true })
    if (rotating || travel) schedule()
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

  surface.addEventListener('pointerdown', onPointerDown, { signal })
  window.addEventListener('pointermove', onPointerMove, { signal })
  window.addEventListener('pointerup', onPointerUp, { signal })
  window.addEventListener('pointercancel', onPointerUp, { signal })
  canvas.addEventListener('keydown', onKey, { signal })
  document.addEventListener('visibilitychange', onVisibility, { signal })
  media.addEventListener('change', () => {
    if (!media.matches) return
    setRotation(false)
    if (travel) moveTo({ lon: wrap(travel.lon + travel.dLon), lat: travel.lat + travel.dLat })
  }, { signal })
  intersection.observe(host)
  resizing.observe(host)
  markSelected()
  image.src = '/alumni/atlas.webp'
  const ready = image.decode().then(() => {
    if (destroyed) return
    try {
      renderer = webglRenderer(canvas, image)
      measure()
      draw()
      host.dataset.earthBackend = renderer.backend
      canvas.addEventListener('webglcontextlost', onContextLost, { signal })
    } catch {
      startCanvas()
    }
  }).catch(error => {
    destroy()
    throw error
  })
  return { ready, select, setRotation, reset, destroy }
}
