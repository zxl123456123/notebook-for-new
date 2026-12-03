'use client'

import { useEffect, useRef } from 'react'

const vertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`
const fragment = `
  precision mediump float;
  varying vec2 vUv;
  uniform float uTime;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  void main() {
    vec2 uv = vUv;
    float drift = noise(uv * 3.2 + uTime * 0.035);
    float fiber = noise(uv * vec2(9.0, 2.4) - uTime * 0.02);
    vec3 paper = vec3(0.973, 0.957, 0.910);
    vec3 sage = vec3(0.42, 0.56, 0.46);
    vec3 clay = vec3(0.62, 0.40, 0.28);
    vec3 color = mix(paper, sage, 0.22 + 0.28 * drift);
    color = mix(color, clay, 0.08 * fiber);
    float vignette = smoothstep(1.15, 0.2, length(uv - vec2(0.45, 0.35)));
    float alpha = (0.34 + 0.22 * drift) * vignette;
    gl_FragColor = vec4(color, alpha);
  }
`

export function PaperWash({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const bag: { stop: () => void } = { stop() {} }
    let cancelled = false

    void import('three').then(THREE => {
      if (cancelled) return
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25))
      renderer.setClearColor(0x000000, 0)
      const scene = new THREE.Scene()
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
      const material = new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthTest: false,
      })
      const geometry = new THREE.PlaneGeometry(2, 2)
      scene.add(new THREE.Mesh(geometry, material))
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      let frame = 0
      let running = true
      const resize = () => {
        const bounds = canvas.getBoundingClientRect()
        const width = Math.max(1, Math.round(bounds.width))
        const height = Math.max(1, Math.round(bounds.height))
        renderer.setSize(width, height, false)
      }
      resize()
      const observer = new ResizeObserver(resize)
      observer.observe(canvas)
      const draw = (time: number) => {
        if (!running) return
        material.uniforms.uTime.value = time * 0.001
        renderer.render(scene, camera)
        if (!reduce) frame = requestAnimationFrame(draw)
      }
      const onHide = () => {
        running = document.visibilityState === 'visible'
        if (running && !reduce) frame = requestAnimationFrame(draw)
      }
      document.addEventListener('visibilitychange', onHide)
      frame = requestAnimationFrame(draw)
      bag.stop = () => {
        running = false
        cancelAnimationFrame(frame)
        observer.disconnect()
        document.removeEventListener('visibilitychange', onHide)
        geometry.dispose()
        material.dispose()
        renderer.dispose()
      }
    }).catch(() => {})

    return () => {
      cancelled = true
      bag.stop()
    }
  }, [])

  return <canvas ref={ref} className={className} aria-hidden="true" />
}
