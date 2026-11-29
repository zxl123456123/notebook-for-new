'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useState } from 'react'

const ResearchTerrain = dynamic(() => import('./research-terrain').then(module => module.ResearchTerrain), { ssr: false })

export function ResearchIllustration() {
  const [interactive, setInteractive] = useState(false)

  return (
    <div className="hero-figure">
      <button type="button" className="hero-figure-toggle" aria-controls="hero-figure-content" aria-expanded={interactive}
        onClick={() => setInteractive(current => !current)}>
        <span aria-hidden="true">{interactive ? '←' : '↗'}</span>
        {interactive ? '返回插画' : '交互地形'}
      </button>
      <div className="hero-figure-content" id="hero-figure-content">
        <Image src="/studio.webp" fill preload sizes="(max-width: 680px) 100vw, 60vw"
          alt={interactive ? '' : '绘有优化曲面和搜索路径的研究手稿，叠放在笔记本上'} />
        {interactive && <ResearchTerrain />}
      </div>
    </div>
  )
}
