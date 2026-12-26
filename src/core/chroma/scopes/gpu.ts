import type { ComputeDevice } from '../lut/compute'
type Buffer = ReturnType<ComputeDevice['createBuffer']>
const code = `
@group(0) @binding(0) var<storage,read> src:array<u32>;
@group(0) @binding(1) var<storage,read_write> bins:array<atomic<u32>>;
@group(0) @binding(2) var<storage,read> config:array<u32>;
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=config[2]){return;}
 let n=config[1];
 let w=config[0];
 let d=max(w-1u,1u);
 let x=((i%w)*(n-1u)+d/2u)/d;
 for(var j=0u;j<3u;j++){
 let y=(((src[i]>>(j*8u))&255u)*(n-1u)+127u)/255u;
 atomicAdd(&bins[(n*j+y)*n+x],1u);
 }
}`
export class ScopeGPU {
  private device?: ComputeDevice
  private pipe?: Awaited<ReturnType<ComputeDevice['createComputePipelineAsync']>>
  private buffers?: {
    src: Buffer
    bins: Buffer
    params: Buffer
    read: Buffer
    capacity: number
    size: number
    clear: Uint8ClampedArray
  }
  failed = false
  dispose() {
    const d = this.device
    this.device = undefined
    this.pipe = undefined
    const b = this.buffers
    if (b) for (const v of [b.src, b.params, b.read, b.bins]) v.destroy()
    this.buffers = undefined
    d?.destroy()
  }
  async run(data: Uint8ClampedArray, width: number, n: number) {
    if (
      this.failed ||
      !data.length ||
      data.length > 4194304 ||
      n > 512 ||
      n < 2 ||
      width > 12000 ||
      width <= 0
    )
      return
    const api = globalThis as unknown as {
      navigator: {
        gpu?: { requestAdapter(): Promise<{ requestDevice(): Promise<ComputeDevice> } | null> }
      }
      GPUBufferUsage: Record<'STORAGE' | 'COPY_DST' | 'COPY_SRC' | 'MAP_READ', number>
      GPUMapMode: { READ: number }
    }
    try {
      if (!this.device) {
        const a = await api.navigator.gpu?.requestAdapter()
        if (!a) throw Error('adapter')
        const d = (this.device = await a.requestDevice())
        d.lost.then(() => {
          if (d === this.device) {
            this.failed = true
            this.dispose()
          }
        })
        this.pipe = await d.createComputePipelineAsync({
          layout: 'auto',
          compute: { module: d.createShaderModule({ code }), entryPoint: 'main' },
        })
      }
      const d = this.device,
        p = this.pipe,
        u = api.GPUBufferUsage,
        size = 12 * n * n
      if (!p || !d) throw Error('lost')
      if (!this.buffers || this.buffers.size !== size || this.buffers.capacity < data.length) {
        const b = this.buffers
        if (b) for (const v of [b.src, b.params, b.read, b.bins]) v.destroy()
        const create = (size: number, usage = u.STORAGE | u.COPY_DST) =>
          d.createBuffer({ size, usage })
        this.buffers = {
          src: create(data.length),
          bins: create(size, u.COPY_DST | u.COPY_SRC | u.STORAGE),
          params: create(12),
          read: create(size, u.COPY_DST | u.MAP_READ),
          capacity: data.length,
          size,
          clear: new Uint8ClampedArray(size),
        }
      }
      const { src, bins, params, read, clear } = this.buffers
      d.queue.writeBuffer(src, 0, data)
      d.queue.writeBuffer(bins, 0, clear)
      d.queue.writeBuffer(params, 0, new Uint32Array([width, n, data.length / 4]).buffer)
      const encoder = d.createCommandEncoder(),
        pass = encoder.beginComputePass()
      pass.setPipeline(p)
      pass.setBindGroup(
        0,
        d.createBindGroup({
          layout: p.getBindGroupLayout(0),
          entries: [src, bins, params].map((buffer, binding) => ({
            binding,
            resource: { buffer },
          })),
        }),
      )
      pass.dispatchWorkgroups(Math.ceil(data.length / 1024))
      pass.end()
      encoder.copyBufferToBuffer(bins, 0, read, 0, size)
      d.queue.submit([encoder.finish()])
      await read.mapAsync(api.GPUMapMode.READ)
      const out = new Uint32Array(read.getMappedRange().slice(0))
      read.unmap()
      for (let c = 0; c < 3; c++) {
        let count = 0
        for (let i = c * n * n; i < (c + 1) * n * n; i++) count += out[i]!
        if (count !== data.length / 4) throw Error('count')
      }
      return out
    } catch {
      this.failed = true
      this.dispose()
      return
    }
  }
}
