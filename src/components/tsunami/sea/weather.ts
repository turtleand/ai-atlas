import * as T from 'three';
import { createSeededRandom } from '../scene-utils';
import sprayVert from './spray.vert.glsl?raw';
import sprayFrag from './spray.frag.glsl?raw';

type Uniforms = Record<string, T.IUniform>;
function spindrift(common: string, uniforms: Uniforms) {
  const rand = createSeededRandom(65418);
  const crest = 17400,
    hull = 5360,
    count = crest + hull;
  const g = new T.BufferGeometry();
  const position = [],
    seed = [];
  for (let i = 0; i < count; i++) {
    position.push(i < crest ? rand() * Math.PI * 2 : i % 2 === 0 ? -1 : 1, i < crest ? 0 : 1, rand());
    seed.push(rand(), rand(), rand(), rand());
  }
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('seed', new T.Float32BufferAttribute(seed, 4));
  const m = new T.ShaderMaterial({
    vertexShader: common + sprayVert,
    fragmentShader: sprayFrag,
    uniforms,
    transparent: true,
    depthWrite: false,
  });
  const spray = new T.Points(g, m);
  spray.frustumCulled = false;
  spray.renderOrder = 17;
  return spray;
}

const rainVertex = `
attribute vec4 drop;
attribute vec2 wind;
uniform float uWind;
uniform float uPixelHeight;
varying vec3 vRain;
void main(){
  float width=position.x;
  float h=position.y;
  float speed=8.+5.1*wind.y;
  float radius=22.;
  vec3 motion=vec3(-.36*uWind,-1.,.17)*speed;
  float trail=(.018+.012*wind.x);
  vec3 seedPos=drop.xyz*vec3(radius*2.,23.,radius*2.);
  vec3 end=mod(seedPos+motion*uTime,vec3(radius*2.,23.,radius*2.))-vec3(radius,4.,radius);
  float water=waveHeight(end.xz);
  vec3 p=end-motion*(h*trail);
  vec4 eye=viewMatrix*vec4(p,1.);
  vec2 along=normalize((mat3(viewMatrix)*motion).xy);
  float size=mix(.44,1.06,drop.w)*clamp(9./max(-eye.z,.5),.54,1.91);
  eye.xy+=vec2(-along.y,along.x)*width*size*(-eye.z)/uPixelHeight;
  float strength=uWind*pow(uGale,1.56)*(.055+.14*wind.x);
  strength*=smoothstep(.42,3.25,-eye.z)*(1.-smoothstep(12.,22.,-eye.z));
  strength*=smoothstep(-.19,.08,p.y-water)*(1.-eyeShelter(length(p.xz)));
  strength*=1.-uUnder;
  vRain=vec3(width,h,strength);
  gl_Position=projectionMatrix*eye;
  if(uGale<.0001)gl_Position=vec4(2.,2.,2.,1.);
}`;
function squall(common: string, uniforms: Uniforms) {
  const geo = new T.InstancedBufferGeometry();
  const positions = [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0];
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const rand = createSeededRandom(17155);
  const count = 8700,
    drop = [],
    wind = [];
  for (let i = 0; i < count; i++) {
    drop.push(rand(), rand(), rand(), rand());
    wind.push(rand(), rand());
  }
  geo.setAttribute('drop', new T.InstancedBufferAttribute(new Float32Array(drop), 4));
  geo.setAttribute('wind', new T.InstancedBufferAttribute(new Float32Array(wind), 2));
  geo.instanceCount = count;
  const m = new T.ShaderMaterial({
    vertexShader: common + rainVertex,
    fragmentShader: `
    uniform float uFlash;
    varying vec3 vRain;
    void main(){
      vec3 c=vec3(.29,.36,.45)*.64+vec3(.56,.79,.97)*uFlash;
      gl_FragColor=vec4(c,vRain.z*(1.-abs(vRain.x))*sin(vRain.y*3.14159));
    }`,
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  m.forceSinglePass = true;
  const drops = new T.Mesh(geo, m);
  drops.frustumCulled = false;
  drops.renderOrder = 19;
  return drops;
}

// Each path is built in metres, including tapering offshoots. Individual
// ribbons have a narrow bright core and a softer corona in the HDR buffer.
function lightning(uniforms: Uniforms) {
  const rand = createSeededRandom(10871);
  const vertices: number[] = [],
    others: number[] = [],
    attrs: number[] = [],
    idx: number[] = [];
  function segment(a: T.Vector3, b: T.Vector3, brightness: number, decay: number) {
    const base = vertices.length / 3;
    for (const [from, to] of [
      [a, b],
      [b, a],
    ])
      for (const side of [-1, 1]) {
        vertices.push(...from.toArray());
        others.push(...to.toArray());
        attrs.push(from === a ? side : -side, from === a ? brightness : decay, side);
      }
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  function fracture(a: T.Vector3, b: T.Vector3, it: number, power: number, tip = power) {
    if (it === 0) {
      segment(a, b, power, tip);
      return;
    }
    const scale = a.distanceTo(b) * 0.54;
    const m = a
      .clone()
      .lerp(b, 0.5)
      .add(new T.Vector3((rand() - 0.5) * scale, (rand() - 0.5) * scale * 0.55, (rand() - 0.5) * scale * 0.42));
    const middle = (power + tip) * 0.5;
    fracture(a, m, it - 1, power, middle);
    fracture(m, b, it - 1, middle, tip);
    if (power > 0.28 && it > 1 && rand() < (power > 0.6 ? 0.63 : 0.26)) {
      const dir = rand() > 0.52 ? 1 : -1;
      const off = m
        .clone()
        .add(new T.Vector3(dir * scale * (0.4 + rand()), -scale * (0.67 + 0.6 * rand()), scale * (rand() - 0.5)));
      fracture(m, off, it - 1, power * 0.34, power * 0.044);
    }
  }
  const start = new T.Vector3(-4, 25, 0),
    end = new T.Vector3(0.8, -1, 0.4);
  fracture(start, end, 7, 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('other', new T.Float32BufferAttribute(others, 3));
  g.setAttribute('shape', new T.Float32BufferAttribute(attrs, 3));
  g.setIndex(idx);
  const m = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 other;
      attribute vec3 shape;
      uniform vec3 uFlashDirection;
      uniform float uPixelHeight;
      uniform float uFlash;
      varying vec3 vBolt;
      vec3 strike(vec3 p){
        vec3 f=normalize(vec3(uFlashDirection.x,0.,uFlashDirection.z));
        return f*(65.+p.z)+vec3(-f.z,0.,f.x)*p.x+vec3(0.,p.y,0.);
      }
      void main(){
        vec4 e=viewMatrix*vec4(strike(position),1.);
        vec4 e2=viewMatrix*vec4(strike(other),1.);
        vec2 d=normalize(e.xy-e2.xy*(e.z/e2.z));
        float px=-e.z/uPixelHeight;
        e.xy+=vec2(-d.y,d.x)*shape.x*max(.185*sqrt(shape.y),1.74*px)+d*px*.52;
        gl_Position=projectionMatrix*e;
        // Outward tangents reverse at the far end of a segment. Keep
        // the sign of the interpolated distance constant along each edge.
        vBolt=vec3(shape.z,shape.y,position.y);
        if(uFlash<=.0001)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      uniform float uFlash;
      varying vec3 vBolt;
      void main(){
        float f=abs(vBolt.x);
        float edge=max(.04,fwidth(vBolt.x)*.52);
        float beam=1.-smoothstep(.153-edge,.153+edge,f);
        float light=beam*10.8+exp(-f*4.5)*2.03;
        float cloud=1.-smoothstep(11.,24.,vBolt.z);
        gl_FragColor=vec4(vec3(.57,.8,1.)*light,uFlash*vBolt.y*cloud);
      }`,
  });
  m.forceSinglePass = true;
  const bolt = new T.Mesh(g, m);
  bolt.frustumCulled = false;
  bolt.renderOrder = 12;
  return bolt;
}
export function createWeather(common: string, uniforms: Uniforms) {
  const layers = [spindrift(common, uniforms), squall(common, uniforms), lightning(uniforms)];
  const group = new T.Group();
  group.add(...layers);
  return {
    group,
    dispose() {
      for (const layer of layers) {
        layer.geometry.dispose();
        layer.material.dispose();
      }
    },
  };
}
