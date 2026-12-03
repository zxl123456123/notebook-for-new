'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CountUp } from '../components/count-up'
import { useSlideIndicator } from '../components/slide-indicator'
import { cities } from './destinations'
import type { createEarth } from './earth'

type Earth = ReturnType<typeof createEarth>
type MapState = 'loading' | 'ready' | 'unavailable'

const initialCity = 'shanghai'
const recordCount = cities.reduce((sum, city) => sum + city.records.length, 0)
const mapMessages: Record<MapState, string> = {
  loading: '正在加载地球…',
  ready: '',
  unavailable: '地图暂不可用，请从下方选择城市。',
}

function coordinate(value: number, positive: string, negative: string) {
  return Math.abs(value).toFixed(2) + '° ' + (value < 0 ? negative : positive)
}

export function AlumniAtlas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const earthRef = useRef<Earth | null>(null)
  const [selection, setSelection] = useState({ id: initialCity, expanded: false })
  const latestSelection = useRef(selection)
  const opener = useRef<HTMLButtonElement | null>(null)
  const keyboardOpen = useRef(false)
  const closeButton = useRef<HTMLButtonElement>(null)
  const cityList = useRef<HTMLDivElement>(null)
  const slide = useSlideIndicator(cityList, 'button[aria-pressed="true"]', selection.id)
  const [mapState, setMapState] = useState<MapState>('loading')
  const selected = cities.find(city => city.id === selection.id)!

  const chooseCity = useCallback((id: string, trigger: HTMLButtonElement, keyboard: boolean) => {
    opener.current = trigger
    keyboardOpen.current = keyboard
    setSelection(previous => ({ id, expanded: previous.id !== id || !previous.expanded }))
  }, [])

  function closeCard() {
    setSelection(previous => ({ ...previous, expanded: false }))
  }

  useEffect(() => {
    latestSelection.current = selection
    earthRef.current?.select(selection.id, selection.expanded)
    if (selection.expanded) {
      if (keyboardOpen.current) closeButton.current?.focus()
      function onKey(event: KeyboardEvent) {
        if (event.key === 'Escape') { event.preventDefault(); closeCard() }
      }
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }
    const trigger = opener.current
    if (trigger) {
      const available = trigger.isConnected && !trigger.disabled && getComputedStyle(trigger).visibility === 'visible'
      const fallback = cityList.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      const target = available ? trigger : fallback
      target?.focus()
      opener.current = null
    }
  }, [selection])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let instance: Earth | null = null

    function release() {
      earthRef.current = null
      instance?.destroy()
      instance = null
    }

    function unavailable() {
      if (disposed) return
      release()
      setMapState('unavailable')
    }

    async function mount(container: HTMLDivElement) {
      const { createEarth } = await import('./earth')
      if (disposed) return
      instance = createEarth(container, {
        cities,
        selectedId: latestSelection.current.id,
        onActivate: chooseCity,
        onUnavailable: unavailable,
      })
      earthRef.current = instance
      // Restore a selection made before the map module loaded.
      const { id, expanded } = latestSelection.current
      instance.select(id, expanded)
      await instance.ready
      if (disposed || !instance) return
      setMapState('ready')
    }

    void mount(host).catch(unavailable)
    return () => {
      disposed = true
      release()
    }
  }, [chooseCity])

  return (
    <article className="alumni-atlas" aria-labelledby="alumni-title">
      <header className="atlas-heading">
        <div><h1 id="alumni-title">毕业去向</h1><span id="scope"><CountUp value={cities.length} /> 座城市 · <CountUp value={recordCount} /> 条去向</span></div>
        <span className="atlas-example">示例数据 · 单位与岗位记录均为虚构</span>
      </header>
      <div className="atlas-spread">
        <section className="atlas-map" data-state={mapState} aria-label="城市分布">
          <div className="atlas-map-stage">
            <div id="earth" ref={hostRef} />
            <div className="atlas-map-head">
              <span className="atlas-map-label">城市分布</span>
              <span id="coords">{coordinate(selected.lat, 'N', 'S')} / {coordinate(selected.lon, 'E', 'W')}</span>
            </div>
            <div className="atlas-map-foot">
              <span id="map-status" role="status">{mapMessages[mapState]}</span>
            </div>
          </div>
          {selection.expanded && (
            <section id="atlas-city-card" className="atlas-city-card" key={selected.id} aria-labelledby="atlas-card-title">
              <header>
                <h3 id="atlas-card-title">{selected.name}</h3>
                <button ref={closeButton} className="atlas-card-close" type="button" aria-label="关闭城市卡片" onClick={closeCard}>×</button>
              </header>
              <ul>{selected.records.map(record => (
                <li key={record.unit}><strong>{record.unit}</strong><time dateTime={record.year}>{record.year}</time></li>
              ))}</ul>
            </section>
          )}
        </section>
        <section className="atlas-index" aria-label="选择城市">
          <span>选择城市</span>
          <div id="city-list" role="group" aria-label="城市" ref={cityList} className={slide.box ? 'has-slide' : undefined}>
            {slide.box && (
              <span className="slide-indicator" data-animate={slide.animate ? '' : undefined} aria-hidden="true" style={{
                width: slide.box.w, height: slide.box.h, transform: `translate3d(${slide.box.x}px, ${slide.box.y}px, 0)`,
              }} />
            )}
            {cities.map(city => (
              <button className="city-button" type="button" data-city={city.id} key={city.id}
                aria-label={city.name + '，' + city.records.length + '条去向'} aria-pressed={city.id === selection.id}
                aria-expanded={city.id === selection.id && selection.expanded} aria-controls="atlas-city-card"
                onClick={event => chooseCity(city.id, event.currentTarget, event.detail === 0)}>
                {city.name}<small aria-hidden="true">{city.records.length}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="atlas-details" aria-labelledby="city-name">
          <div className="atlas-detail-intro" key={selected.id + '-intro'}>
            <div className="atlas-region" id="region">{selected.region}</div>
            <div className="atlas-city-head"><h2 id="city-name">{selected.name}</h2><span id="city-count"><CountUp value={selected.records.length} /> 条去向</span></div>
          </div>
          <div className="atlas-list-head"><span>工作单位 / 岗位方向</span><span>毕业年份</span></div>
          <ul id="records" key={selected.id + '-records'}>
            {selected.records.map(record => (
              <li key={record.unit}>
                <strong>{record.unit}</strong><time dateTime={record.year}>{record.year}</time>
                <span className="role">{record.role}</span>
              </li>
            ))}
          </ul>
          <span className="atlas-sr-only" id="announce" role="status">已选择{selected.name}，{selected.records.length}条示例去向</span>
        </section>
      </div>
      <div className="atlas-source"><a href="/alumni/sources.txt">地图来源</a></div>
    </article>
  )
}
