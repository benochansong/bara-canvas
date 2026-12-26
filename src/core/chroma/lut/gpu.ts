import { type Stack, pixels, requireValue } from './model'
import type { Raster } from './bake'
const vertex = `#version 300 es
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(p*2.-1.,0.,1.);
}`
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D src;
uniform highp sampler3D lut;
uniform vec3 lo,hi;
uniform int n,method;
uniform float amount;
out vec4 color;
vec3 at(ivec3 p){return texelFetch(lut,p,0).rgb;}
vec3 applyLut(vec3 v){
 vec3 t=clamp((v-lo)/(hi-lo),0.,1.)*float(n-1);
 if(method==0)return at(ivec3(floor(t+0.5)));
 ivec3 p=min(ivec3(t),ivec3(n-2));
 vec3 f=t-vec3(p);
 ivec3 x=ivec3(1,0,0),y=ivec3(0,1,0),z=ivec3(0,0,1);
 if(method==1){
 return mix(mix(mix(at(p),at(p+x),f.x),mix(at(p+y),at(p+y+x),f.x),f.y),
 mix(mix(at(p+z),at(p+z+x),f.x),mix(at(p+y+z),at(p+x+y+z),f.x),f.y),f.z);
 }
 ivec3 u;
 if(f.x<f.y){f.xy=f.yx;u=x;x=y;y=u;}
 if(f.y<f.z){f.yz=f.zy;u=y;y=z;z=u;}
 if(f.x<f.y){f.xy=f.yx;u=x;x=y;y=u;}
 return (1.-f.x)*at(p)+(f.x-f.y)*at(p+x)+(f.y-f.z)*at(p+x+y)+f.z*at(p+ivec3(1));
}
void main(){vec4 v=texelFetch(src,ivec2(gl_FragCoord.xy),0);
color=v.a==0.?v:vec4(mix(v.rgb,applyLut(v.rgb),amount),v.a);}
`
export function eligible(s: Stack) {
  const x = s.stack[0]!,
    l = x.table
  return (
    s.enabled &&
    s.stack.length === 1 &&
    x.enabled &&
    x.mode === 'Normal' &&
    !x.shaper &&
    l.type === '3D' &&
    l.boundary === 'Clamp' &&
    l.input === 'srgb' &&
    l.output === 'srgb'
  )
}
export class CubeGPU {
  readonly gl: WebGL2RenderingContext
  private program: WebGLProgram
  private image: WebGLTexture
  private cube: WebGLTexture
  private cached?: ArrayBuffer
  constructor() {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    })
    requireValue(gl)
    this.gl = gl
    const program = gl.createProgram()!
    for (const [type, code] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      requireValue(
        gl.getShaderParameter(shader, gl.COMPILE_STATUS),
        gl.getShaderInfoLog(shader) ?? 'shader',
      )
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    requireValue(
      gl.getProgramParameter(program, gl.LINK_STATUS),
      gl.getProgramInfoLog(program) ?? 'link',
    )
    this.program = program
    gl.useProgram(program)
    gl.disable(gl.DITHER)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    const texture = (i: number, target: number, name: string) => {
      const tex = gl.createTexture()!
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(target, tex)
      gl.uniform1i(gl.getUniformLocation(program, name), i)
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      return tex
    }
    this.image = texture(0, gl.TEXTURE_2D, 'src')
    this.cube = texture(1, gl.TEXTURE_3D, 'lut')
  }
  render({ data, width, height }: Raster, s: Stack) {
    const g = this.gl,
      entry = s.stack[0]!,
      t = entry.table,
      n = t.size
    requireValue(
      eligible(s) &&
        !g.isContextLost() &&
        g.getParameter(g.MAX_3D_TEXTURE_SIZE) >= n &&
        data.length === width * height * 4,
    )
    if (g.canvas.width !== width || g.canvas.height !== height) {
      g.canvas.width = width
      g.canvas.height = height
    }
    requireValue(g.drawingBufferWidth === width && g.drawingBufferHeight === height)
    g.viewport(0, 0, width, height)
    g.activeTexture(g.TEXTURE0)
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, width, height, 0, g.RGBA, g.UNSIGNED_BYTE, data)
    if (this.cached !== t.data) {
      g.activeTexture(g.TEXTURE1)
      g.texImage3D(g.TEXTURE_3D, 0, g.RGB32F, n, n, n, 0, g.RGB, g.FLOAT, pixels(t))
      requireValue(g.getError() === g.NO_ERROR)
      this.cached = t.data
    }
    const uniform = (name: string) => g.getUniformLocation(this.program, name)
    g.uniform1f(uniform('amount'), entry.intensity)
    g.uniform3fv(uniform('lo'), t.min)
    g.uniform3fv(uniform('hi'), t.max)
    g.uniform1i(uniform('n'), n)
    g.uniform1i(uniform('method'), t.method === 'Nearest' ? 0 : t.method === 'Trilinear' ? 1 : 2)
    g.drawArrays(g.TRIANGLES, 0, 3)
    const out = new Uint8Array(data.length)
    g.readPixels(0, 0, width, height, g.RGBA, g.UNSIGNED_BYTE, out)
    requireValue(!g.isContextLost() && g.getError() === g.NO_ERROR)
    return new Uint8ClampedArray(out.buffer)
  }
  dispose() {
    const g = this.gl
    g.deleteTexture(this.image)
    g.deleteTexture(this.cube)
    g.deleteProgram(this.program)
    this.cached = undefined
    g.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
