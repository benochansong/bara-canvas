import { useEffect, useState, useRef } from 'react'
import type { Packing, Semantic } from '../../engines/channels/model'
import type { Image } from '../../engines/channels/png'
import type { maps } from '../../engines/channels/packing'
import { Toggle, Num, Select, useLang } from './ui'
const shapes = ['sphere', 'cube', 'cylinder', 'plane', 'roundedCube'] as const
const lights = ['neutralStudio', 'warmStudio', 'coolStudio', 'outdoorDay', 'darkStudio'] as const
const vertex = `#version 300 es
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(p*2.-1.,0,1);
}`
const fragment = `#version 300 es
precision highp float;
out vec4 outputColor;
uniform sampler2D packedMap,baseMap,normalMap,emissionMap,opacityMap;
uniform int model,studio,aoSlot,mSlot,rSlot,eSlot,oSlot,normalPacked,directX;
uniform vec4 has;
uniform float yaw,pitch,zoom,angle,power,ambient,smoothMap;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 local(vec3 p){p.xz=rot(yaw)*p.xz;p.yz=rot(pitch)*p.yz;return p;}
float scene(vec3 p){
 if(model==0)return length(p)-.82;
 if(model==2)return max(length(p.xz)-.56,abs(p.y)-.68);
 float r=model==4?.16:.006;
 vec3 q=abs(p)-(model==3?vec3(.79,.79,.016):vec3(.55))+r;
 return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;
}
float slot(vec4 v,int i,float def){if(i<0)return def;return v[i];}
void main(){
 vec2 uv=gl_FragCoord.xy/512.;
 vec3 bg=mix(vec3(.009,.013,.021),vec3(.061,.085,.125),uv.y);
 vec3 eye=local(vec3((uv*2.-1.)/zoom,2.7)),dir=local(vec3(0,0,-1));
 float t=0.;vec3 p=eye;
 for(int j=0;j<90;j++){
   p=eye+t*dir;float d=scene(p);if(d<.00025||t>5.)break;t+=d;
 }
 vec3 color=bg;
 if(t<5.&&scene(p)<.001){
 vec2 e=vec2(.001,0.);
 vec3 n=normalize(vec3(scene(p+e.xyy)-scene(p-e.xyy),scene(p+e.yxy)-scene(p-e.yxy),scene(p+e.yyx)-scene(p-e.yyx)));
 vec3 an=abs(n);
 bool roundSide=(model==0||(model==2&&an.y<.9));
 vec2 tc=roundSide?vec2(.5+atan(p.x,p.z)/6.283185,.5-p.y*.61):.5+vec2(an.x>an.z?p.z:p.x,an.y>max(an.x,an.z)?p.z:-p.y)*(model==3?.63:.89);
 vec4 v=texture(packedMap,tc);
 float ao=slot(v,aoSlot,1.),metal=slot(v,mSlot,0.),rough=slot(v,rSlot,.46);
 rough=clamp(mix(rough,1.-rough,smoothMap),.06,1.);
 vec3 base=has.x>0.?pow(texture(baseMap,tc).rgb,vec3(2.2)):vec3(.52,.55,.59);
 if(has.y>0.||normalPacked==1){
 vec3 m=(normalPacked==1?v.rgb:texture(normalMap,tc).rgb)*2.-1.;
 if(directX==1)m.y=-m.y;
 vec3 u=normalize(cross(an.y>.99?vec3(0,0,1):vec3(0,1,0),n));
 if(length(m)>.007)n=normalize(mat3(u,cross(n,u),n)*m);
 }
 vec3 l=local(normalize(vec3(cos(angle),.68,sin(angle)))),view=-dir,h=normalize(l+view);
 float ndv=max(.002,dot(n,view)),ndl=max(0.,dot(n,l)),ndh=max(0.,dot(n,h));
 float a=rough*rough,a2=a*a,k=(rough+1.)*(rough+1.)/8.;
 float D=a2/(3.14159*pow(ndh*ndh*(a2-1.)+1.,2.));
 float G=(ndv/(ndv*(1.-k)+k))*(ndl/(ndl*(1.-k)+k));
 vec3 f0=mix(vec3(.04),base,metal),F=f0+(1.-f0)*pow(1.-max(0.,dot(h,view)),5.);
 vec3 spec=D*G*F/max(.001,4.*ndv*ndl);
 vec3 lamp=studio==1?vec3(1.3,.9,.64):studio==2?vec3(.65,.9,1.3):studio==3?vec3(1.5,1.46,1.3):studio==4?vec3(.48):vec3(1.);
 vec3 refl=reflect(dir,n);
 vec3 env=mix(vec3(.09,.1,.13),vec3(.9,.95,1.),smoothstep(-.2-rough,.2+rough,refl.y));
 env+=vec3(1.3)*pow(max(0.,dot(refl,local(normalize(vec3(-.8,.55,.4))))),mix(70.,3.,rough))*(1.-rough);
 vec3 radiance=((1.-F)*(1.-metal)*base/3.14159+spec)*lamp*power*ndl;
 radiance+=ambient*ao*(studio==4?.18:1.)*(base*(1.-metal)*.42+f0*env*(1.-rough*.42));
 radiance+=(has.z>0.?pow(texture(emissionMap,tc).rgb,vec3(2.2)):vec3(1.))*slot(v,eSlot,has.z);
 float alpha=slot(v,oSlot,1.)*(has.w>0.?texture(opacityMap,tc).r:1.);
 color=mix(bg,radiance/(1.+radiance),alpha);
 }
 outputColor=vec4(pow(max(color,vec3(0.)),vec3(1./2.2)),1.);
}`
const initial = {
  shape: shapes[0] as (typeof shapes)[number],
  studio: lights[0] as (typeof lights)[number],
  zoom: 1,
  angle: 60,
  power: 3,
  ambient: 0.55,
  spin: false,
  yaw: 0.36,
  pitch: -0.22,
}
type Props = { image: Image; p: Packing; material: ReturnType<typeof maps>; fail: () => void }
export function Material({ image, p, material, fail }: Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    [state, update] = useState(initial),
    l = useLang()
  const params = useRef(state)
  useEffect(() => {
    params.current = state
  }, [state])
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext('webgl2', { preserveDrawingBuffer: true, alpha: false })
    if (!g) {
      fail()
      return
    }
    const program = g.createProgram()!,
      textures: WebGLTexture[] = [],
      shaders: WebGLShader[] = []
    let frame = 0
    const release = () => {
      cancelAnimationFrame(frame)
      textures.forEach((v) => g.deleteTexture(v))
      shaders.forEach((s) => g.deleteShader(s))
      g.deleteProgram(program)
    }
    try {
      for (const [type, code] of [
        [g.VERTEX_SHADER, vertex],
        [g.FRAGMENT_SHADER, fragment],
      ] as const) {
        const s = g.createShader(type)!
        shaders.push(s)
        g.shaderSource(s, code)
        g.compileShader(s)
        if (!g.getShaderParameter(s, g.COMPILE_STATUS))
          throw Error(g.getShaderInfoLog(s) ?? 'shader')
        g.attachShader(program, s)
      }
      g.linkProgram(program)
      if (!g.getProgramParameter(program, g.LINK_STATUS)) throw Error('program')
      g.useProgram(program)
      const loc = (s: string) => g.getUniformLocation(program, s)
      const list = [image, material.baseColor, material.normal, material.emissive, material.opacity]
      list.forEach((src, i) => {
        const texture = g.createTexture()!
        textures.push(texture)
        g.activeTexture(g.TEXTURE0 + i)
        g.bindTexture(g.TEXTURE_2D, texture)
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
        g.texImage2D(
          g.TEXTURE_2D,
          0,
          g.RGBA,
          src?.width ?? 1,
          src?.height ?? 1,
          0,
          g.RGBA,
          g.UNSIGNED_BYTE,
          src?.data ?? new Uint8Array(4),
        )
        g.uniform1i(loc(['packedMap', 'baseMap', 'normalMap', 'emissionMap', 'opacityMap'][i]!), i)
      })
      const slot = (...k: Semantic[]) =>
        p.slots.slice(0, p.rgb ? 3 : 4).findIndex((s) => k.includes(s.semantic))
      const rough = slot('roughness', 'glossiness', 'smoothness')
      for (const [key, value] of Object.entries({
        aoSlot: slot('ambientOcclusion'),
        mSlot: slot('metallic'),
        rSlot: rough,
        eSlot: slot('emissive'),
        oSlot: slot('opacity'),
        normalPacked: +(p.layout === 'Normal'),
        directX: +(p.convention === 'directx'),
      }))
        g.uniform1i(loc(key), value)
      g.uniform1f(loc('smoothMap'), +(rough >= 0 && p.slots[rough]!.semantic !== 'roughness'))
      g.uniform4fv(
        loc('has'),
        list.slice(1).map((m) => (m ? 1 : 0)),
      )
      let last: typeof state | undefined,
        turn = 0,
        clock = performance.now()
      function draw(now: number) {
        const s = params.current
        if (s.spin) turn += (now - clock) * 0.0005
        if (last !== s || s.spin) {
          g!.uniform1i(loc('model'), shapes.indexOf(s.shape))
          g!.uniform1i(loc('studio'), lights.indexOf(s.studio))
          for (const [k, n] of Object.entries({
            pitch: s.pitch,
            yaw: s.yaw + turn,
            angle: (s.angle * Math.PI) / 180,
            zoom: s.zoom,
            power: s.power,
            ambient: s.ambient,
          }))
            g!.uniform1f(loc(k), n)
          g!.drawArrays(g!.TRIANGLES, 0, 3)
          last = s
        }
        clock = now
        frame = requestAnimationFrame(draw)
      }
      draw(clock)
    } catch {
      release()
      fail()
      return
    }
    canvas.addEventListener('webglcontextlost', fail)
    return () => {
      canvas.removeEventListener('webglcontextlost', fail)
      release()
    }
  }, [image, p, material, fail])
  return (
    <>
      <div className="ch-backdrop">
        <canvas
          width={512}
          height={512}
          ref={ref}
          className="ch-3d"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const { movementX: x, movementY: y } = e
              update((s) => ({ ...s, yaw: s.yaw + x * 0.012, pitch: s.pitch + y * 0.012 }))
            }
          }}
          onWheel={(e) =>
            update({ ...state, zoom: Math.min(3, Math.max(0.3, state.zoom - e.deltaY * 0.001)) })
          }
        />
      </div>
      <div className="ch-grid">
        <Select
          title={l('Model', '모델')}
          value={state.shape}
          items={shapes}
          on={(shape) => update({ ...state, shape })}
        />
        <Select
          title={l('Light', '조명')}
          value={state.studio}
          items={lights}
          on={(studio) => update({ ...state, studio })}
        />
        {(['angle', 'power', 'ambient', 'zoom'] as const).map((k, i) => (
          <Num
            key={k}
            range
            label={
              [
                l('Direction', '방향'),
                l('Intensity', '강도'),
                l('Environment', '환경광'),
                l('Zoom', '확대'),
              ][i]!
            }
            n={state[k]}
            min={k === 'zoom' ? 0.3 : 0}
            max={[360, 12, 3, 3][i]}
            step={i === 0 ? 1 : 0.05}
            on={(v) => update({ ...state, [k]: v })}
          />
        ))}
        <Toggle
          title={l('Auto rotate', '자동 회전')}
          value={state.spin}
          on={(spin) => update({ ...state, spin })}
        />
        <button onClick={() => update({ ...initial })}>{l('Reset view', '보기 초기화')}</button>
      </div>
    </>
  )
}
