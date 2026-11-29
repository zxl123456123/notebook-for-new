'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { cities } from './destinations'
import type { createEarth } from './earth'

type Earth = ReturnType<typeof createEarth>
type MapState = 'loading' | 'ready' | 'unavailable'

const initialCity = 'shanghai'
const recordCount = cities.reduce((sum, city) => sum + city.records.length, 0)
const mapMessages: Record<MapState, string> = {
  loading: '正在加载地球…',
  ready: '拖动旋转 · 点选城市',
  unavailable: '地图暂不可用，请从下方选择城市。',
}

function coordinate(value: number, positive: string, negative: string) {
  return Math.abs(value).toFixed(2) + '° ' + (value < 0 ? negative : positive)
}

export function AlumniAtlas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const earthRef = useRef<Earth | null>(null)
  const latestSelection = useRef<string | null>(null)
  const [selectedId, setSelectedId] = useState(initialCity)
  const [mapState, setMapState] = useState<MapState>('loading')
  const [rotating, setRotating] = useState(false)
  const selected = cities.find(city => city.id === selectedId)!

  const showCity = useCallback((id: string) => {
    latestSelection.current = id
    setSelectedId(id)
  }, [])

  const reset = useCallback(() => {
    showCity(initialCity)
    setRotating(false)
    earthRef.current?.reset()
  }, [showCity])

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
      setRotating(false)
      setMapState('unavailable')
    }

    async function mount(container: HTMLDivElement) {
      const { createEarth } = await import('./earth')
      if (disposed) return
      instance = createEarth(container, {
        cities,
        selectedId: initialCity,
        onSelect: id => { if (!disposed) showCity(id) },
        onResetRequest: () => { if (!disposed) reset() },
        onRotationChange: on => { if (!disposed) setRotating(on) },
        onUnavailable: unavailable,
      })
      await instance.ready
      if (disposed || !instance) return
      // A list choice may have changed while the texture was decoding.
      if (latestSelection.current !== null) instance.select(latestSelection.current)
      earthRef.current = instance
      setMapState('ready')
    }

    void mount(host).catch(unavailable)
    return () => {
      disposed = true
      release()
    }
  }, [reset, showCity])

  function chooseCity(id: string) {
    showCity(id)
    earthRef.current?.setRotation(false)
    earthRef.current?.select(id)
  }

  return (
    <article className="alumni-atlas" aria-labelledby="alumni-title">
      <header className="atlas-heading">
        <div><h1 id="alumni-title">毕业去向</h1><span id="scope">{cities.length} 座城市 · {recordCount} 条去向</span></div>
        <span className="atlas-example">示例数据 · 单位与岗位记录均为虚构</span>
      </header>
      <div className="atlas-spread">
        <section className="atlas-map" aria-label="交互式城市地球">
          <div id="earth" ref={hostRef} role="group" aria-label="可拖动的三维地球，城市亦可从下方列表选择" />
          <div className="atlas-map-head">
            <span className="atlas-map-label">城市分布</span>
            <span id="coords">{coordinate(selected.lat, 'N', 'S')} / {coordinate(selected.lon, 'E', 'W')}</span>
          </div>
          <div className="atlas-map-foot">
            <span id="map-status" role="status">{mapMessages[mapState]}</span>
            <div className="atlas-controls">
              <button id="rotate" type="button" disabled={mapState !== 'ready'} aria-pressed={rotating}
                onClick={() => earthRef.current?.setRotation(!rotating)}>
                <span className="atlas-play-icon" aria-hidden="true" />
                <span id="rotate-name">{rotating ? '暂停旋转' : '自动旋转'}</span>
              </button>
              <button id="reset" type="button" disabled={mapState !== 'ready'} onClick={reset}
                aria-label="返回初始视角" title="返回初始视角"><span aria-hidden="true">↺</span></button>
            </div>
          </div>
        </section>
        <section className="atlas-details" aria-labelledby="city-name">
          <div className="atlas-region" id="region">{selected.region}</div>
          <div className="atlas-city-head"><h2 id="city-name">{selected.name}</h2><span id="city-count">{selected.records.length} 条去向</span></div>
          <div className="atlas-list-head"><span>工作单位 / 岗位方向</span><span>毕业年份</span></div>
          <ul id="records">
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
      <section className="atlas-index" aria-label="选择城市">
        <span>选择城市</span>
        <div id="city-list" role="group" aria-label="城市">
          {cities.map(city => (
            <button className="city-button" type="button" data-city={city.id} key={city.id}
              aria-label={city.name + '，' + city.records.length + '条去向'} aria-pressed={city.id === selectedId}
              onClick={() => chooseCity(city.id)}>
              {city.name}<small aria-hidden="true">{city.records.length}</small>
            </button>
          ))}
        </div>
      </section>
      <div className="atlas-source"><a href="/alumni/sources.txt">地图来源</a></div>
    </article>
  )
}
