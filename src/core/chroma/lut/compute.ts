import type { Raster } from './bake'
import { eligible } from './gpu'
import { type Stack, requireValue } from './model'
// The project's DOM declarations predate WebGPU. Limit the structural types to the API in use.
interface BufferHandle {
  destroy(): void
  mapAsync(mode: number): Promise<void>
  getMappedRange(): ArrayBuffer
  unmap(): void
}
interface Pipeline {
  getBindGroupLayout(index: number): unknown
}
export interface ComputeDevice {
  queue: {
    writeBuffer: (
      b: BufferHandle,
      o: number,
      data: Uint8ClampedArray | Float32Array | ArrayBuffer,
    ) => void
    submit: (v: unknown[]) => void
  }
  lost: Promise<unknown>
  createShaderModule(o: { code: string }): {
    getCompilationInfo(): Promise<{ messages: { type: string; message: string }[] }>
  }
  createComputePipelineAsync(o: {
    layout: string
    compute: { module: unknown; entryPoint: string }
  }): Promise<Pipeline>
  createBuffer(o: { size: number; usage: number }): BufferHandle
  createBindGroup(o: {
    layout: unknown
    entries: { binding: number; resource: { buffer: BufferHandle } }[]
  }): unknown
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: Pipeline): void
      setBindGroup(i: number, g: unknown): void
      dispatchWorkgroups(n: number): void
      end(): void
    }
    copyBufferToBuffer(a: BufferHandle, i: number, b: BufferHandle, j: number, n: number): void
    finish(): unknown
  }
  destroy(): void
}
const shader = `
@group(0) @binding(0) var<storage,read> src:array<u32>;
@group(0) @binding(1) var<storage,read> lut:array<f32>;
@group(0) @binding(2) var<storage,read_write> dst:array<u32>;
@group(0) @binding(3) var<storage,read> params:array<f32>;
fn at(i:u32)->vec3f{
 let j=3u*i;
 return vec3f(lut[j],lut[j+1u],lut[j+2u]);
}
fn sampleColor(v:vec3f)->vec3f{
 let n=u32(params[0]);
 let lo=vec3f(params[3],params[4],params[5]);
 let hi=vec3f(params[6],params[7],params[8]);
 let q=clamp((v-lo)/(hi-lo),vec3f(0.),vec3f(1.))*f32(n-1u);
 if(params[1]==0.){
 let j=vec3u(floor(q+vec3f(.5)));
 return at(j.x+n*(j.y+n*j.z));
 }
 let p=min(vec3u(q),vec3u(n-2u));
 let i=p.x+n*(p.y+n*p.z);
 let f=q-vec3f(p);
 let b=n*n;
 if(params[1]==1.){
 let low=mix(mix(at(i),at(i+1u),f.x),mix(at(i+n),at(i+n+1u),f.x),f.y);
 let high=mix(mix(at(i+b),at(i+b+1u),f.x),mix(at(i+b+n),at(i+b+n+1u),f.x),f.y);
 return mix(low,high,f.z);
 }
 var d=f;
 var axis=vec3u(1u,n,b);
 if(d.x<d.y){d=d.yxz;axis=axis.yxz;}
 if(d.y<d.z){d=d.xzy;axis=axis.xzy;}
 if(d.x<d.y){d=d.yxz;axis=axis.yxz;}
 return at(i)*(1.-d.x)+at(i+axis.x)*(d.x-d.y)+at(i+axis.x+axis.y)*(d.y-d.z)+at(i+1u+n+b)*d.z;
}
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=arrayLength(&src)){return;}
 let pixel=unpack4x8unorm(src[i]);
 if(pixel.a==0.){dst[i]=src[i];return;}
 dst[i]=pack4x8unorm(vec4f(mix(pixel.rgb,sampleColor(pixel.rgb),params[2]),pixel.a));
}`
export class Compute {
  private device?: ComputeDevice
  private pipeline?: Pipeline
  private cache?: { bytes: ArrayBuffer; buffer: BufferHandle }
  async run({ data }: Raster, s: Stack) {
    requireValue(eligible(s) && data.length <= 4 * 256 * 65535)
    const api = globalThis as unknown as {
      GPUBufferUsage: Record<'COPY_SRC' | 'COPY_DST' | 'STORAGE' | 'MAP_READ', number>
      GPUMapMode: { READ: number }
      navigator: {
        gpu?: { requestAdapter(): Promise<{ requestDevice(): Promise<ComputeDevice> } | null> }
      }
    }
    const usage = api.GPUBufferUsage
    if (!this.device) {
      const adapter = await api.navigator.gpu?.requestAdapter()
      requireValue(adapter, 'No adapter')
      const d = (this.device = await adapter.requestDevice())
      d.lost.then(() => {
        if (this.device === d) this.dispose()
      })
      const module = d.createShaderModule({ code: shader })
      const info = await module.getCompilationInfo()
      const errors = info.messages.filter((x) => x.type === 'error')
      if (errors.length) {
        this.dispose()
        throw Error(errors.map((x) => x.message).join(', '))
      }
      this.pipeline = await d.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'main' },
      })
    }
    const device = this.device,
      pipe = this.pipeline
    requireValue(device && pipe)
    const step = s.stack[0]!,
      t = step.table,
      len = data.length
    const temp: BufferHandle[] = []
    function create(size: number, usage: number) {
      const x = device!.createBuffer({ size, usage })
      temp.push(x)
      return x
    }
    try {
      if (t.data !== this.cache?.bytes) {
        this.cache?.buffer.destroy()
        const buffer = device.createBuffer({
          size: t.data.byteLength,
          usage: usage.STORAGE | usage.COPY_DST,
        })
        device.queue.writeBuffer(buffer, 0, t.data)
        this.cache = { bytes: t.data, buffer }
      }
      const src = create(len, usage.STORAGE | usage.COPY_DST),
        out = create(len, usage.STORAGE | usage.COPY_SRC),
        params = create(36, usage.STORAGE | usage.COPY_DST),
        dest = create(len, usage.MAP_READ | usage.COPY_DST)
      device.queue.writeBuffer(src, 0, data)
      device.queue.writeBuffer(
        params,
        0,
        new Float32Array([
          t.size,
          ['Nearest', 'Trilinear', 'Tetrahedral'].indexOf(t.method),
          step.intensity,
          ...t.min,
          ...t.max,
        ]),
      )
      const group = device.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: [src, this.cache.buffer, out, params].map((buffer, binding) => ({
          binding,
          resource: { buffer },
        })),
      })
      const encoder = device.createCommandEncoder(),
        pass = encoder.beginComputePass()
      pass.setPipeline(pipe)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(Math.ceil(len / 1024))
      pass.end()
      encoder.copyBufferToBuffer(out, 0, dest, 0, len)
      device.queue.submit([encoder.finish()])
      await dest.mapAsync(api.GPUMapMode.READ)
      const bytes = new Uint8ClampedArray(dest.getMappedRange().slice(0))
      dest.unmap()
      return bytes
    } finally {
      for (const b of temp) b.destroy()
    }
  }
  dispose() {
    this.cache?.buffer.destroy()
    this.cache = undefined
    this.device?.destroy()
    this.device = undefined
    this.pipeline = undefined
  }
}
