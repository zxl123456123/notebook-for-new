import { Color, Mesh, NoColorSpace, OrthographicCamera, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector3, WebGLRenderer } from 'three'

export type EarthRenderer = {
  backend: 'webgl' | 'canvas'
  resize(size: number): void
  draw(longitude: number, latitude: number): void
  destroy(): void
}

const radians = Math.PI / 180
// The orthographic camera matches the geographic projection used by the HTML city pins.
const globeVertex = `
varying vec2 mapUV;
varying vec3 viewNormal;
void main() {
  mapUV = uv;
  viewNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const surfaceFragment = `
uniform sampler2D surfaceMap;
uniform sampler2D cloudMap;
uniform float cloudStrength;
uniform vec3 sun;
varying vec2 mapUV;
varying vec3 viewNormal;
void main() {
  vec3 n = normalize(viewNormal);
  vec3 albedo = texture2D(surfaceMap, mapUV).rgb;
  float sunlight = dot(n, sun);
  float day = smoothstep(-0.17, 0.64, sunlight);
  float ocean = smoothstep(0.004, 0.055, albedo.b - albedo.r)
              * (1.0 - smoothstep(0.12, 0.42, albedo.g));
  vec3 sea = mix(vec3(0.004, 0.025, 0.066), vec3(0.028, 0.14, 0.21),
                 smoothstep(0.0, 0.18, albedo.b));
  vec3 surface = mix(albedo, sea, ocean * 0.88);
  float shadow = texture2D(cloudMap, mapUV + vec2(-0.0012, 0.0017)).r * cloudStrength;
  surface *= (0.17 + day * (0.64 + 0.55 * max(sunlight, 0.0))) * (1.0 - 0.24 * shadow);
  vec3 halfway = normalize(sun + vec3(0.0, 0.0, 1.0));
  float glint = pow(max(dot(n, halfway), 0.0), 54.0);
  surface += ocean * glint * vec3(0.26, 0.31, 0.32);
  float limb = pow(1.0 - max(n.z, 0.0), 3.3);
  vec3 sky = mix(vec3(0.018, 0.06, 0.18), vec3(0.20, 0.57, 0.95), day);
  gl_FragColor = vec4(surface + limb * sky, 1.0);
  #include <colorspace_fragment>
}`

const cloudFragment = `
uniform sampler2D cloudMap;
uniform vec3 sun;
varying vec2 mapUV;
varying vec3 viewNormal;
void main() {
  vec3 n = normalize(viewNormal);
  float density = texture2D(cloudMap, mapUV).r;
  float opacity = smoothstep(0.09, 0.9, density) * 0.90;
  float sunward = dot(n, sun);
  float day = smoothstep(-0.17, 0.72, sunward);
  vec3 cloud = mix(vec3(0.032, 0.055, 0.095), vec3(0.93, 0.96, 1.0), day);
  gl_FragColor = vec4(cloud, opacity);
  #include <colorspace_fragment>
}`

export function webglRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement, invalidate?: () => void): EarthRenderer {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setClearColor(new Color(0x000000), 0)
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 6)
  camera.position.z = 3
  const geometry = new SphereGeometry(1, 96, 64)
  const surfaceMap = new Texture(image)
  surfaceMap.colorSpace = SRGBColorSpace
  surfaceMap.wrapS = RepeatWrapping
  surfaceMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  surfaceMap.needsUpdate = true

  const sun = { value: new Vector3(-0.76, 0.48, 0.43).normalize() }
  const cloudMap = { value: null as Texture | null }
  const cloudStrength = { value: 0 }
  const surfaceMaterial = new ShaderMaterial({
    vertexShader: globeVertex, fragmentShader: surfaceFragment,
    uniforms: { surfaceMap: { value: surfaceMap }, cloudMap, cloudStrength, sun },
  })
  const cloudMaterial = new ShaderMaterial({
    vertexShader: globeVertex, fragmentShader: cloudFragment,
    uniforms: { cloudMap, sun }, transparent: true, depthWrite: false,
  })
  const earth = new Mesh(geometry, surfaceMaterial)
  const clouds = new Mesh(geometry, cloudMaterial)
  clouds.visible = false
  clouds.scale.setScalar(1.004)
  earth.add(clouds)
  scene.add(earth)
  let disposed = false
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }).connection
  const useSmallClouds = window.matchMedia('(max-width: 700px)').matches ||
    connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '')
  const cloudUrl = useSmallClouds ? '/alumni/clouds-small.webp' : '/alumni/clouds.webp'
  const cloudTexture = new TextureLoader().load(cloudUrl, texture => {
    if (disposed) return
    texture.colorSpace = NoColorSpace
    texture.wrapS = RepeatWrapping
    texture.anisotropy = surfaceMap.anisotropy
    cloudMap.value = texture
    cloudStrength.value = 1
    clouds.visible = true
    invalidate?.()
  }, undefined, () => { /* The terrain remains usable if the cloud overlay is missing. */ })

  return {
    backend: 'webgl',
    resize(size) { renderer.setSize(size, size, false) },
    draw(longitude, latitude) {
      earth.rotation.set(latitude * radians, -Math.PI / 2 - longitude * radians, 0, 'XYZ')
      renderer.render(scene, camera)
    },
    destroy() {
      disposed = true
      geometry.dispose()
      cloudMaterial.dispose()
      surfaceMaterial.dispose()
      cloudTexture.dispose()
      surfaceMap.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

// Both backends sample the same equirectangular atlas via inverse orthographic projection.
export function canvasRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement): EarthRenderer {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('此设备无法绘制地球')
  const source = document.createElement('canvas')
  const textureWidth = source.width = Math.min(image.naturalWidth, 1024)
  const textureHeight = source.height = Math.round(image.naturalHeight * textureWidth / image.naturalWidth)
  const sourceContext = source.getContext('2d', { willReadFrequently: true })
  if (!sourceContext) throw new Error('无法读取地球纹理')
  sourceContext.imageSmoothingQuality = 'high'
  sourceContext.drawImage(image, 0, 0, textureWidth, textureHeight)
  const atlas = sourceContext.getImageData(0, 0, textureWidth, textureHeight).data
  let frame: ImageData
  let depth: Float32Array
  let light: Float32Array
  let sheen: Float32Array
  let columnAtZero: Float32Array
  let rowStart: Int32Array
  let cachedLatitude = NaN

  // Spinning at a fixed tilt only shifts the sample longitude.
  function projectLatitude(latitude: number) {
    const cos = Math.cos(latitude * radians), sin = Math.sin(latitude * radians)
    const size = canvas.width
    for (let i = 0; i < depth.length; i++) {
      const z = depth[i]
      if (!z) continue
      const x = (i % size + 0.5) / size * 2 - 1
      const y = 1 - (Math.floor(i / size) + 0.5) / size * 2
      const phi = Math.asin(Math.max(-1, Math.min(1, sin * z + cos * y)))
      const row = Math.floor((0.5 - phi / Math.PI) * textureHeight)
      rowStart[i] = Math.max(0, Math.min(textureHeight - 1, row)) * textureWidth * 4
      columnAtZero[i] = (0.5 + Math.atan2(x, cos * z - sin * y) / (2 * Math.PI)) * textureWidth - 0.5
    }
    cachedLatitude = latitude
  }
  return {
    backend: 'canvas',
    resize(requested) {
      const size = Math.min(requested, 448)
      canvas.width = canvas.height = size
      frame = context.createImageData(size, size)
      const pixels = size * size
      cachedLatitude = NaN
      depth = new Float32Array(pixels)
      columnAtZero = new Float32Array(pixels)
      rowStart = new Int32Array(pixels)
      light = new Float32Array(pixels)
      sheen = new Float32Array(pixels)
      for (let i = 0; i < pixels; i++) {
        const x = (i % size + 0.5) / size * 2 - 1
        const y = 1 - (Math.floor(i / size) + 0.5) / size * 2
        const squaredRadius = x*x + y*y
        if (squaredRadius >= 1) continue
        const z = Math.sqrt(1 - squaredRadius)
        depth[i] = z
        const diffuse = Math.max(0, -0.46*x + 0.52*y + 0.72*z)
        light[i] = 0.52 + 0.64 * diffuse
        sheen[i] = 0.40 * diffuse ** 8 + (1 - z) ** 3.5
        frame.data[i*4+3] = Math.min(255, (1 - Math.sqrt(squaredRadius)) * size * 0.5 * 255)
      }
    },
    draw(longitude, latitude) {
      if (latitude !== cachedLatitude) projectLatitude(latitude)
      const shift = longitude / 360 * textureWidth
      for (let i = 0; i < depth.length; i++) {
        if (!depth[i]) continue
        const u = columnAtZero[i] + shift
        const left = Math.floor(u)
        const mix = u - left
        const column = (left + textureWidth) % textureWidth
        const a = rowStart[i] + column * 4
        const b = column + 1 === textureWidth ? rowStart[i] : a + 4
        const r = atlas[a] + (atlas[b] - atlas[a]) * mix
        const g = atlas[a+1] + (atlas[b+1] - atlas[a+1]) * mix
        const blue = atlas[a+2] + (atlas[b+2] - atlas[a+2]) * mix
        frame.data[i*4] = r * light[i] + 41 * sheen[i]
        frame.data[i*4+1] = g * light[i] + 59 * sheen[i]
        frame.data[i*4+2] = blue * light[i] + 54 * sheen[i]
      }
      context.putImageData(frame, 0, 0)
    },
    destroy() { canvas.width = canvas.height = 0 },
  }
}
