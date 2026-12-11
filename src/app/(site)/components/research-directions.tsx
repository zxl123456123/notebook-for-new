'use client'

import { type KeyboardEvent, useRef, useState } from 'react'
import './direction-colors.css'
import './research-terrain.css'

const directions = [
  {
    id: 'evolution', title: '进化计算',
    description: '选择、重组与变异，让候选解逐代演化。',
  },
  {
    id: 'scale', title: '大规模优化',
    description: '分解高维问题，在有限计算预算内寻找更好的解。',
  },
  {
    id: 'robustness', title: '鲁棒优化',
    description: '比较扰动下的表现，找到更稳健的解。',
  },
  {
    id: 'process', title: '工业过程优化',
    description: '在资源与工艺约束下，优化生产调度。',
  },
] as const

// Schematic glyphs illustrate the operations without implying experimental data.
function DirectionGlyph({ id }: { id: (typeof directions)[number]['id'] }) {
  return (
    <svg className="direction-glyph" viewBox="0 0 80 80" fill="none" stroke="currentColor" aria-hidden="true">
      {id === 'evolution' && <>
        <path d="M16 59 36 41 23 19M36 41 50 24 65 14M50 24l15 11M36 41l18 16 12 8" />
        {[[16,59],[36,41],[23,19],[50,24],[65,14],[65,35],[54,57],[66,65]].map(([x,y]) =>
          <circle key={x + ',' + y} cx={x} cy={y} r="3" />)}
      </>}
      {id === 'scale' && <>
        {[0, 1, 2, 3].map((n) => (
          <g key={n}><path d={`M${12 + n * 11} ${39 - n * 7}l26 19M${12 + n * 8.667} ${39 + n * 6.333}l33 -21`} /></g>
        ))}
        <path d="m12 48 26 19 33-21m-59-3 26 19 33-21" />
      </>}
      {id === 'robustness' && <>
        <path d="M9 52c9 0 11-23 23-24s17 15 25 9 8-15 15-16M9 60c8 2 15-23 25-23s15 12 24 8 9-16 14-17M9 44c12-3 11-24 24-25s14 15 23 9 8-13 16-15" />
        <path strokeDasharray="2 3" d="M39 11v53" /><circle cx="39" cy="29" r="3" />
      </>}
      {id === 'process' && <>
        <path d="M17 39h14V22h15m-15 17v18h15m10-35h8v35h-8m8-18h9" />
        <path d="M7 35h10v8H7zM45 17h11v10H45zM45 52h11v10H45z" /><circle cx="31" cy="39" r="3" />
      </>}
    </svg>
  )
}

function DirectionStudy({ id }: { id: (typeof directions)[number]['id'] }) {
  return (
    <svg className="direction-study" aria-hidden="true" viewBox="0 0 170 75" fill="none" stroke="currentColor">
      {id === 'evolution' && <>
        <path className="study-grid" d="M24 6v63m41-63v63m42-63v63m41-63v63" />
        <path d="M24 12C44 12 43 28 65 28S87 40 107 40s23-5 41-5M24 58c19 0 22-30 41-30m0 24c18 0 23-12 42-12M24 31c16 0 24 21 41 21M24 65c19 0 23-13 41-13m42-12c17 0 24 7 41 7M24 21c19 0 23 7 41 7" />
        {[[24,12],[24,21],[24,31],[24,58],[24,65],[65,28],[65,52],[107,40],[148,35],[148,47]].map(([x,y]) => <circle key={x + ',' + y} cx={x} cy={y} r="2.9" />)}
      </>}
      {id === 'scale' && <>
        <path className="study-grid" d="M16 9h61v56H16zM16 23h61m-61 14h61m-61 14h61M31 9v56m16-56v56m15-56v56" />
        <path d="M16 9h31v28H16zm31 28h30v28H47zM83 38h13m-5-5 5 5-5 5M110 10h18v17h-18zM136 45h18v17h-18zM112 47h17v16h-17zM137 11h17v16h-17z" />
      </>}
      {id === 'robustness' && <>
        <path className="study-grid" d="M6 60h158m-151-5V10" />
        <path className="study-band" d="M14 49c16-33 40-43 68-25s52 21 79-11v15c-25 40-49 27-80 13s-49-15-67 17z" />
        <path strokeDasharray="3 3" d="M15 53c17-33 40-40 68-22s49 24 78-10" />
        <path d="M113 9v56" /><circle cx="113" cy="41" r="3"/>
      </>}
      {id === 'process' && <>
        <path className="study-grid" d="M15 60h138m-6-7v-9M22 51v-9" />
        <path d="M8 30h21m18 0h19v-14h27m-27 14v17h27m17-31h18v14h25m-43 17h18V30" />
        <path d="M29 22h18v16H29zm64-13h17v14H93zm0 31h17v14H93z" />
        <circle cx="66" cy="30" r="3" /><circle cx="129" cy="30" r="3" />
      </>}
    </svg>
  )
}

export function ResearchDirections() {
  const [selected, setSelected] = useState(0)
  const tabs = useRef<Array<HTMLButtonElement | null>>([])
  const active = directions[selected]

  function changeByKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const targets: Record<string, number> = {
      ArrowRight: (index + 1) % directions.length,
      ArrowLeft: (index + directions.length - 1) % directions.length,
      ArrowDown: (index + 1) % directions.length,
      ArrowUp: (index + directions.length - 1) % directions.length,
      Home: 0, End: directions.length - 1,
    }
    const next = targets[event.key]
    if (next === undefined) return
    event.preventDefault()
    setSelected(next)
    tabs.current[next]?.focus()
  }

  return (
    <section className="research-section" id="research" aria-labelledby="directions-title">
      <div className="editorial-heading">
        <h2 id="directions-title">研究方向</h2>
      </div>
      <div className="research-index">
        <div className="research-index-tabs" role="tablist" aria-orientation="vertical" aria-labelledby="directions-title">
          {directions.map((direction, index) => (
            <button type="button" role="tab" data-direction={direction.id} key={direction.id} id={`tab-${direction.id}`}
              aria-controls="research-panel" aria-selected={selected === index} tabIndex={selected === index ? 0 : -1}
              ref={(node) => { tabs.current[index] = node }} onKeyDown={(event) => changeByKey(event, index)}
              onClick={() => setSelected(index)}>
              <DirectionGlyph id={direction.id} />
              <span>{direction.title}</span>
            </button>
          ))}
        </div>
        <div className="research-index-plate" role="tabpanel" id="research-panel" tabIndex={0} aria-labelledby={`tab-${active.id}`}>
          <div className="research-index-diagram" key={active.id}>
            <DirectionStudy id={active.id} />
            <p>{active.description}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
