export type EarthRenderer = {
  backend: 'webgl' | 'canvas'
  resize(size: number): void
  draw(longitude: number, latitude: number): void
  destroy(): void
}

const radians = Math.PI / 180
const vertexSource = `
attribute vec2 position;
varying vec2 xy;
void main() {
  xy = position;
  gl_Position = vec4(position, 0.0, 1.0);
}`
const fragmentSource = `
precision highp float;
varying vec2 xy;
uniform sampler2D atlas;
uniform vec3 camera;
uniform float diameter;
void main() {
  float rr = dot(xy, xy);
  if (rr > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec3 normal = vec3(xy, sqrt(max(0.0, 1.0 - rr)));
  float lat = asin(clamp(camera.y * normal.z + camera.z * normal.y, -1.0, 1.0));
  float lon = camera.x + atan(normal.x, camera.z * normal.z - camera.y * normal.y);
  vec2 uv = vec2(lon / 6.2831853 + 0.5, 0.5 - lat / 3.14159265);
  vec3 paper = texture2D(atlas, uv).rgb;
  float diffuse = max(0.0, dot(normal, vec3(-0.46, 0.52, 0.72)));
  vec3 color = paper * (0.59 + 0.49 * diffuse);
  color += vec3(0.12, 0.19, 0.17) * pow(1.0 - normal.z, 3.5);
  float alpha = clamp((1.0 - sqrt(rr)) * diameter * 0.5, 0.0, 1.0);
  gl_FragColor = vec4(color * alpha, alpha);
}`

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('无法创建地球材质')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    throw new Error('地球材质编译失败')
  }
  return shader
}

export function webglRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement): EarthRenderer {
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: false, premultipliedAlpha: true,
    depth: false, stencil: false, powerPreference: 'low-power',
  })
  if (!gl) throw new Error('WebGL 不可用')
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const texture = gl.createTexture()
  const shaders: WebGLShader[] = []
  function release() {
    gl!.deleteTexture(texture)
    gl!.deleteBuffer(buffer)
    gl!.deleteProgram(program)
    if (!gl!.isContextLost()) gl!.getExtension('WEBGL_lose_context')?.loseContext()
  }

  try {
    if (!program || !buffer || !texture) throw new Error('无法分配地球绘图资源')
    shaders.push(compileShader(gl, gl.VERTEX_SHADER, vertexSource))
    shaders.push(compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource))
    for (const shader of shaders) gl.attachShader(program, shader)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('地球材质链接失败')
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'position')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
    if (gl.getError() !== gl.NO_ERROR) throw new Error('无法载入地球纹理')
    const camera = gl.getUniformLocation(program, 'camera')
    const diameter = gl.getUniformLocation(program, 'diameter')
    return {
      backend: 'webgl',
      resize(size) {
        canvas.width = canvas.height = size
        gl.viewport(0, 0, size, size)
        gl.uniform1f(diameter, size)
      },
      draw(longitude, latitude) {
        gl.uniform3f(camera, longitude * radians, Math.sin(latitude * radians), Math.cos(latitude * radians))
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      },
      destroy: release,
    }
  } catch (error) {
    release()
    throw error
  } finally {
    for (const shader of shaders) gl.deleteShader(shader)
  }
}

// Both backends sample the same equirectangular atlas via inverse orthographic projection.
export function canvasRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement): EarthRenderer {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('此设备无法绘制地球')
  const source = document.createElement('canvas')
  const textureWidth = source.width = image.naturalWidth
  const textureHeight = source.height = image.naturalHeight
  const sourceContext = source.getContext('2d', { willReadFrequently: true })
  if (!sourceContext) throw new Error('无法读取地球纹理')
  sourceContext.drawImage(image, 0, 0)
  const atlas = sourceContext.getImageData(0, 0, textureWidth, textureHeight).data
  let frame: ImageData
  let normals: Float32Array
  let light: Float32Array
  let rim: Float32Array
  return {
    backend: 'canvas',
    resize(requested) {
      const size = Math.min(requested, 448)
      canvas.width = canvas.height = size
      frame = context.createImageData(size, size)
      const pixels = size * size
      normals = new Float32Array(pixels * 3)
      light = new Float32Array(pixels)
      rim = new Float32Array(pixels)
      for (let i = 0; i < pixels; i++) {
        const x = (i % size + 0.5) / size * 2 - 1
        const y = 1 - (Math.floor(i / size) + 0.5) / size * 2
        const squaredRadius = x*x + y*y
        if (squaredRadius >= 1) continue
        const z = Math.sqrt(1 - squaredRadius)
        normals[i*3] = x
        normals[i*3+1] = y
        normals[i*3+2] = z
        light[i] = 0.59 + 0.49 * Math.max(0, -0.46*x + 0.52*y + 0.72*z)
        rim[i] = (1 - z) ** 3.5
        frame.data[i*4+3] = Math.min(255, (1 - Math.sqrt(squaredRadius)) * size * 0.5 * 255)
      }
    },
    draw(longitude, latitude) {
      const cos = Math.cos(latitude * radians), sin = Math.sin(latitude * radians)
      const meridian = longitude / 360 + 0.5
      for (let i = 0; i < light.length; i++) {
        const z = normals[i*3+2]
        if (!z) continue
        const x = normals[i*3], y = normals[i*3+1]
        const phi = Math.asin(Math.max(-1, Math.min(1, sin*z + cos*y)))
        const u = meridian + Math.atan2(x, cos*z - sin*y) / (2*Math.PI)
        const row = Math.max(0, Math.min(textureHeight - 1, Math.floor((0.5 - phi / Math.PI) * textureHeight)))
        const column = Math.floor((u - Math.floor(u)) * textureWidth)
        const offset = 4 * (row * textureWidth + column)
        frame.data[i*4] = atlas[offset] * light[i] + 31 * rim[i]
        frame.data[i*4+1] = atlas[offset+1] * light[i] + 48 * rim[i]
        frame.data[i*4+2] = atlas[offset+2] * light[i] + 43 * rim[i]
      }
      context.putImageData(frame, 0, 0)
    },
    destroy() { canvas.width = canvas.height = 0 },
  }
}
