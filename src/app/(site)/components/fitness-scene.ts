import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  LineSegments,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from 'three'
import {
  fitnessReplay,
  heightScale,
  homePose,
  landscapeFitness,
  parentOf,
  visibleFrom,
  type CameraPose,
  type Candidate,
} from './fitness-model'

export type FitnessView = {
  generation: number
  phase: number
  pose: CameraPose
  selectedId: number | null
  links: 'auto' | 'all' | 'off'
}

const surfaceVertex = `
  varying vec3 surface;
  varying vec3 up;
  varying float tangentOffset;
  void main() {
    surface = position;
    up = normal;
    tangentOffset = dot(position, normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const surfaceFragment = `
  varying vec3 surface;
  varying vec3 up;
  varying float tangentOffset;

  // Fade crowded contours as the surface turns away from the viewer.
  float contour(float level, float width) {
    float footprint = max(fwidth(level), .0001);
    float pixels = abs(fract(level + .5) - .5) / footprint;
    return (1. - smoothstep(0., width, pixels)) * (1. - smoothstep(.16, .38, footprint));
  }

  void main() {
    // Blend the mesh and interpolated tangent planes to round contours at high zoom.
    float tangentDelta = (tangentOffset - dot(surface, up)) / up.y;
    float h = clamp((surface.y + .5 * tangentDelta) / 4.7, 0., 1.);
    vec3 normal = normalize(up);
    float light = smoothstep(-.50, 1., dot(normal, normalize(vec3(-.84,.45,-.54))));
    vec3 shade = mix(vec3(.019,.122,.137), vec3(.08,.307,.28), h);
    vec3 sun = mix(vec3(.25,.445,.393), vec3(.56,.68,.491), smoothstep(.38, 1., h));
    vec3 pigment = mix(shade, sun, light);
    pigment += vec3(.12,.085,.04) * smoothstep(.88, 1., h) * smoothstep(.50, 1., normal.y);

    // Fine intervals every five fitness units, stronger lines every twenty.
    float fine = contour(h * 20., 1.05);
    float major = contour(h * 5., 1.50);
    float ink = (.15 * fine + .12 * major) * smoothstep(.04, .13, h) * (1. - smoothstep(.96, 1., h));
    gl_FragColor = vec4(mix(pigment, vec3(.85,.87,.66), ink), 1.);
  }
`

const markerVertex = `
  attribute float kind;
  attribute float opacity;
  varying float role;
  varying float alpha;
  uniform float pixelRatio;
  void main() {
    role = kind;
    alpha = opacity;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    gl_PointSize = (kind > 1.5 ? 10. : 5.) * pixelRatio;
  }
`
const markerFragment = `
  varying float role;
  varying float alpha;
  void main() {
    vec2 uv = abs(gl_PointCoord * 2. - 1.);
    float edge = role > 1.5 ? uv.x + uv.y : length(uv);
    if(edge > 1.) discard;
    vec3 ink = role > 1.5 ? vec3(1.,.86,.53) : role > .5 ? vec3(1.,.59,.35) : vec3(.84,.94,.81);
    gl_FragColor = vec4(mix(ink,ink*.40,smoothstep(.65,1.,edge)),alpha);
  }
`

const baseHeight = 0.1

function makeWalls(steps: number) {
  const coordinates: number[] = []
  const corners = [
    [-5, -5],
    [5, -5],
    [5, 5],
    [-5, 5],
  ]
  for (const [i, a] of corners.entries()) {
    const b = corners[(i + 1) % corners.length]
    for (let j = 0; j < steps; j++) {
      const edge = (t: number) => {
        const x = a[0] + (b[0] - a[0]) * t,
          z = a[1] + (b[1] - a[1]) * t
        return [x, landscapeFitness(x, z) * heightScale, z]
      }
      const p = edge(j / steps),
        q = edge((j + 1) / steps)
      const lowerP = [p[0], baseHeight, p[2]],
        lowerQ = [q[0], baseHeight, q[2]]
      coordinates.push(...p, ...q, ...lowerQ, ...p, ...lowerQ, ...lowerP)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(coordinates), 3))
  const material = new ShaderMaterial({
    side: DoubleSide,
    vertexShader:
      'varying float h; void main(){h=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying float h;
      void main() {
        vec3 edge = mix(vec3(.025,.13,.14), vec3(.12,.31,.27), smoothstep(.0, .95, h));
        gl_FragColor = vec4(edge, 1.);
      }
    `,
  })
  return new Mesh(geometry, material)
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const stepsPerLink = 48
const populationSize = fitnessReplay[0].length
const memberships = fitnessReplay.map((frame) => new Set(frame.map((p) => p.id)))

export function createFitnessScene(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new WebGLRenderer({ canvas, context, alpha: true })
  renderer.setClearColor(0x000000, 0)
  const scene = new Scene()
  const camera = new OrthographicCamera(-8, 8, 6, -6, 0.1, 80)
  const steps = 160
  const ground = new PlaneGeometry(10, 10, steps, steps)
  ground.rotateX(-Math.PI / 2)
  const vertices = ground.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, landscapeFitness(vertices.getX(i), vertices.getZ(i)) * heightScale)
  }
  ground.computeVertexNormals()
  const surface = new ShaderMaterial({ vertexShader: surfaceVertex, fragmentShader: surfaceFragment })
  const walls = makeWalls(steps)
  scene.add(new Mesh(ground, surface), walls)

  const points = new BufferGeometry()
  const capacity = 2 * populationSize + 1
  const positions = new BufferAttribute(new Float32Array(capacity * 3), 3)
  const kinds = new BufferAttribute(new Float32Array(capacity), 1)
  const opacity = new BufferAttribute(new Float32Array(capacity), 1)
  points.setAttribute('position', positions)
  points.setAttribute('kind', kinds)
  points.setAttribute('opacity', opacity)
  const material = new ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 } },
    vertexShader: markerVertex,
    fragmentShader: markerFragment,
    transparent: true,
    depthWrite: false,
  })
  const population = new Points(points, material)
  population.frustumCulled = false
  population.renderOrder = 2

  const lineGeometry = new BufferGeometry()
  const lineCapacity = 2 * stepsPerLink * capacity
  const linePositions = new BufferAttribute(new Float32Array(lineCapacity * 3), 3)
  const lineAlpha = new BufferAttribute(new Float32Array(lineCapacity), 1)
  lineGeometry.setAttribute('position', linePositions)
  lineGeometry.setAttribute('opacity', lineAlpha)
  const lineMaterial = new ShaderMaterial({
    vertexShader:
      'attribute float opacity; varying float alpha; void main(){alpha=opacity;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float alpha; void main(){gl_FragColor=vec4(1.,.78,.38,alpha);}',
    transparent: true,
    depthWrite: false,
  })
  const lines = new LineSegments(lineGeometry, lineMaterial)
  lines.frustumCulled = false
  lines.renderOrder = 1
  scene.add(lines, population)
  const projected = new Vector3(),
    target = new Vector3(),
    right = new Vector3(),
    up = new Vector3()
  let width = 0,
    height = 0,
    ratio = 0
  let latestPose = homePose
  let previousYaw = NaN,
    previousElevation = NaN,
    groundHalfHeight = 0
  let pickable: Candidate[] = []

  function setCamera(pose: CameraPose) {
    const ca = Math.cos(pose.yaw),
      sa = Math.sin(pose.yaw),
      ce = Math.cos(pose.elevation),
      se = Math.sin(pose.elevation)
    if (pose.yaw !== previousYaw || pose.elevation !== previousElevation) {
      // Measure the overview independently of the current pan or focus.
      groundHalfHeight = 0
      for (let row = 0; row <= steps; row += 4) {
        for (let col = 0; col <= steps; col += 4) {
          const index = row * (steps + 1) + col
          const projection =
            (vertices.getY(index) - homePose.centerY) * ce -
            (vertices.getX(index) * sa + vertices.getZ(index) * ca) * se
          groundHalfHeight = Math.max(groundHalfHeight, Math.abs(projection))
        }
      }
      groundHalfHeight = Math.max(
        groundHalfHeight,
        (homePose.centerY - baseHeight) * ce + 5 * (Math.abs(sa) + Math.abs(ca)) * se,
      )
      previousYaw = pose.yaw
      previousElevation = pose.elevation
    }
    const half =
      (Math.max(groundHalfHeight, (5 * (Math.abs(sa) + Math.abs(ca)) * height) / width) * 1.05) / pose.zoom
    target.set(pose.centerX, pose.centerY, pose.centerZ)
    camera.position.set(28 * sa * ce, 28 * se, 28 * ca * ce).add(target)
    camera.lookAt(target)
    camera.top = half
    camera.bottom = -half
    // The wide terrain panel gives relief extra horizontal room while keeping every corner in frame.
    const corner = (5 * (Math.abs(sa) + Math.abs(ca)) * 1.05) / pose.zoom
    camera.right = Math.max(corner, (half * width) / (height * 1.22))
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    latestPose = pose
  }

  function project(p: Candidate) {
    projected.set(p.x, p.fitness * heightScale + 0.075, p.y).project(camera)
    return { x: ((projected.x + 1) * width) / 2, y: ((1 - projected.y) * height) / 2 }
  }

  function pan(pose: CameraPose, dx: number, dy: number): CameraPose {
    const horizontalUnits = (camera.right - camera.left) / Math.max(1, width)
    const verticalUnits = (camera.top - camera.bottom) / Math.max(1, height)
    right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-dx * horizontalUnits)
    up.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(dy * verticalUnits)
    return {
      ...pose,
      centerX: clamp(pose.centerX + right.x + up.x, -7, 7),
      centerY: clamp(pose.centerY + right.y + up.y, -3, 8),
      centerZ: clamp(pose.centerZ + right.z + up.z, -7, 7),
    }
  }

  function updatePopulation(view: FitnessView) {
    const { generation, phase, selectedId, links } = view
    const current = fitnessReplay[generation]
    const nextGen = Math.min(generation + 1, fitnessReplay.length - 1)
    const next = fitnessReplay[nextGen]
    const selected = current.find((p) => p.id === selectedId)
    const parent = selected && parentOf(selected)
    let pointIndex = 0,
      lineIndex = 0
    pickable = []
    function link(child: Candidate, alpha: number) {
      const from = parentOf(child)
      if (!from || alpha <= 0) return
      let x = from.x,
        z = from.y,
        y = from.fitness * heightScale + 0.045
      for (let j = 1; j <= stepsPerLink; j++) {
        linePositions.setXYZ(lineIndex, x, y, z)
        lineAlpha.setX(lineIndex++, alpha)
        x = from.x + ((child.x - from.x) * j) / stepsPerLink
        z = from.y + ((child.y - from.y) * j) / stepsPerLink
        y = landscapeFitness(x, z) * heightScale + 0.045
        linePositions.setXYZ(lineIndex, x, y, z)
        lineAlpha.setX(lineIndex++, alpha)
      }
    }
    function mark(p: Candidate, alpha: number, fresh: boolean, best: boolean) {
      if (alpha <= 0) return
      const muted = selected && p.id !== selected.id && p.id !== parent?.id
      positions.setXYZ(pointIndex, p.x, p.fitness * heightScale + 0.075, p.y)
      kinds.setX(pointIndex, best ? 2 : fresh ? 1 : 0)
      opacity.setX(pointIndex++, muted ? alpha * 0.3 : alpha)
      if (alpha >= 0.97 && (memberships[generation].has(p.id) || memberships[nextGen].has(p.id))) {
        pickable.push(p)
      }
    }
    for (let i = current.length - 1; i >= 0; i--) {
      const p = current[i],
        fresh = generation > 0 && p.born === generation
      const alpha = memberships[nextGen].has(p.id) ? 1 : 1 - phase
      mark(p, alpha, fresh, i === 0)
      if (!selected && links === 'all' && fresh) link(p, 0.72 * alpha)
    }
    if (phase > 0) {
      for (const p of next) {
        if (memberships[generation].has(p.id)) continue
        mark(p, phase, true, false)
        if (!selected && links !== 'off')
          link(p, links === 'all' ? 0.72 * phase : 0.86 * Math.sin(Math.PI * phase))
      }
    }
    if (selected && parent) {
      if (!memberships[generation].has(parent.id)) mark(parent, 0.9, false, false)
      if (links !== 'off') link(selected, 0.94)
    }
    positions.needsUpdate = kinds.needsUpdate = opacity.needsUpdate = true
    linePositions.needsUpdate = lineAlpha.needsUpdate = true
    points.setDrawRange(0, pointIndex)
    lineGeometry.setDrawRange(0, lineIndex)
  }
  return {
    draw(view: FitnessView) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (w !== width || h !== height || dpr !== ratio) {
        width = w
        height = h
        ratio = dpr
        renderer.setPixelRatio(ratio)
        renderer.setSize(width, height, false)
        material.uniforms.pixelRatio.value = ratio
      }
      setCamera(view.pose)
      updatePopulation(view)
      renderer.render(scene, camera)
    },
    project,
    pan,
    zoomAt(pose: CameraPose, factor: number, x: number, y: number): CameraPose {
      const zoom = clamp(pose.zoom * factor, 0.7, 8)
      const relative = 1 - pose.zoom / zoom
      return { ...pan(pose, (width / 2 - x) * relative, (height / 2 - y) * relative), zoom }
    },
    pick(x: number, y: number, radius = 12): Candidate | null {
      let nearest: Candidate | null = null,
        distance = radius
      for (const p of pickable) {
        const screen = project(p)
        const d = Math.hypot(screen.x - x, screen.y - y)
        if (d <= distance && visibleFrom(p, latestPose.yaw, latestPose.elevation)) {
          nearest = p
          distance = d
        }
      }
      return nearest
    },
    dispose() {
      for (const mesh of [walls, lines, population]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      ground.dispose()
      surface.dispose()
      renderer.dispose()
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    },
  }
}
