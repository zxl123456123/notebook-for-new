import {
  BufferAttribute, BufferGeometry, OrthographicCamera, Mesh, PlaneGeometry, Points,
  Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from 'three'
import { fitnessReplay, landscapeFitness } from './fitness-model'

const heightScale = 0.0515

const surfaceVertex = `
  varying vec3 surface;
  varying vec3 up;
  void main() {
    surface = position;
    up = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const surfaceFragment = `
  varying vec3 surface;
  varying vec3 up;
  float line(float t) {
    float d = abs(fract(t + 0.5) - 0.5);
    return 1.0 - smoothstep(0.0, max(fwidth(t), 0.001), d);
  }
  void main() {
    float h = clamp(surface.y / 5.15, 0.0, 1.0);
    vec3 sage = mix(vec3(0.87, 0.89, 0.82), vec3(0.44, 0.59, 0.47), smoothstep(0.0, 0.54, h));
    vec3 pigment = mix(sage, vec3(0.90, 0.81, 0.57), smoothstep(0.54, 1.0, h));
    float sun = dot(normalize(up), normalize(vec3(-0.48, 0.83, -0.29)));
    pigment *= 0.86 + 0.18 * sun;
    float grid = max(line(surface.x * 1.6), line(surface.z * 1.6));
    float contour = line(h * 10.0) * smoothstep(0.055, 0.12, h);
    pigment = mix(pigment, vec3(0.23, 0.34, 0.25), max(0.23 * grid, 0.32 * contour));
    gl_FragColor = vec4(pigment, 1.0);
  }
`
const markerVertex = `
  attribute float leader;
  varying float isLeader;
  uniform float pixelRatio;
  void main() {
    isLeader = leader;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = mix(8.0, 14.0, leader) * pixelRatio;
  }
`
const markerFragment = `
  varying float isLeader;
  void main() {
    vec2 uv = abs(gl_PointCoord * 2.0 - 1.0);
    float distanceToEdge = mix(length(uv), uv.x + uv.y, isLeader);
    if (distanceToEdge > 1.0) discard;
    vec3 ink = mix(vec3(0.68, 0.33, 0.18), vec3(0.14, 0.35, 0.51), isLeader);
    vec3 color = mix(ink, vec3(1.0, 0.985, 0.93), smoothstep(0.65, 0.82, distanceToEdge));
    gl_FragColor = vec4(color, 1.0);
  }
`

export function createFitnessScene(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new WebGLRenderer({ canvas, context, alpha: true })
  renderer.setClearColor(0x000000, 0)
  const scene = new Scene()
  const camera = new OrthographicCamera(-8, 8, 6, -6, 0.1, 60)
  const ground = new PlaneGeometry(10, 10, 80, 80)
  ground.rotateX(-Math.PI / 2)
  const vertices = ground.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, landscapeFitness(vertices.getX(i), vertices.getZ(i)) * heightScale)
  }
  ground.computeVertexNormals()
  const surface = new ShaderMaterial({ vertexShader: surfaceVertex, fragmentShader: surfaceFragment })
  scene.add(new Mesh(ground, surface))
  const count = fitnessReplay[0].length
  const points = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(count * 3), 3)
  // Paint the leader last where two individuals share a position.
  const leaders = new Float32Array(count)
  leaders[count - 1] = 1
  points.setAttribute('position', positions)
  points.setAttribute('leader', new BufferAttribute(leaders, 1))
  const markers = new ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 } }, vertexShader: markerVertex, fragmentShader: markerFragment,
  })
  const population = new Points(points, markers)
  population.frustumCulled = false
  population.renderOrder = 1
  scene.add(population)
  const target = new Vector3(0, 1.55, 0)
  let previousWidth = 0, previousHeight = 0, previousRatio = 0, previousGeneration = -1
  return {
    draw(generation: number, yaw: number, elevation: number) {
      const width = canvas.clientWidth, height = canvas.clientHeight
      if (!width || !height) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      if (width !== previousWidth || height !== previousHeight || ratio !== previousRatio) {
        renderer.setPixelRatio(ratio)
        renderer.setSize(width, height, false)
        markers.uniforms.pixelRatio.value = ratio
        previousWidth = width
        previousHeight = height
        previousRatio = ratio
      }
      const ca = Math.cos(yaw), sa = Math.sin(yaw), ce = Math.cos(elevation), se = Math.sin(elevation)
      camera.position.set(24 * sa * ce, 24 * se, 24 * ca * ce).add(target)
      camera.lookAt(target)
      // Project samples to fit the peaks and corners while the view turns.
      let low = Infinity, high = -Infinity
      for (let row = 0; row <= 80; row += 4) {
        for (let col = 0; col <= 80; col += 4) {
          const i = row * 81 + col
          const y = (vertices.getY(i) - target.y) * ce - (vertices.getX(i) * sa + vertices.getZ(i) * ca) * se
          low = Math.min(low, y)
          high = Math.max(high, y)
        }
      }
      const half = Math.max((high - low) / 2, 5 * (Math.abs(sa) + Math.abs(ca)) * height / width) * 1.11
      const middle = (high + low) / 2
      camera.left = -half * width / height
      camera.right = -camera.left
      camera.top = middle + half
      camera.bottom = middle - half
      camera.updateProjectionMatrix()
      if (generation !== previousGeneration) {
        const group = fitnessReplay[generation]
        for (let i = 0; i < count; i++) {
          const p = group[count - 1 - i]
          positions.setXYZ(i, p.x, p.fitness * heightScale + 0.045, p.y)
        }
        positions.needsUpdate = true
        previousGeneration = generation
      }
      renderer.render(scene, camera)
    },
    dispose() {
      ground.dispose()
      surface.dispose()
      points.dispose()
      markers.dispose()
      renderer.dispose()
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    },
  }
}
