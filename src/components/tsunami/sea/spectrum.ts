import * as T from 'three';
import { createSeededRandom } from '../scene-utils';

/** Coordinates are length units in the same sea as wave-field.ts.
 * Short gravity waves repeat at 32 units. Their normal and compression
 * maps are regenerated directly from the shared clock, including on scrub.
 * Large open-ocean swells are evaluated separately by the water mesh. */
const N = 256;
const period = 32;
const levels = Math.log2(N);

const plane = `
  void main() { gl_Position=vec4(position.xy,0.,1.); }
`;
const evolution = `
  uniform sampler2D source;
  uniform float t;
  const int N = ${N};
  const float dk = ${(2 * Math.PI) / period};
  vec2 rot(vec2 a,vec2 b){ return mat2(a.x,a.y,-a.y,a.x)*b; }
  void main(){
    ivec2 ij=ivec2(gl_FragCoord.xy);
    vec2 k=vec2((ij+N/2)%N-N/2)*dk;
    float l=max(length(k),.001);
    vec4 start=texelFetch(source,ij,0);
    float omega=sqrt(l*3.8);
    float theta=t*omega;
    vec2 cs=vec2(cos(theta),-sin(theta));
    vec2 a=rot(start.xy,cs);
    vec2 b=rot(start.zw,cs*vec2(1.,-1.));
    vec2 h=a+b;
    // Complex pair (height, vertical velocity) plus (X,Z) choppy displacement.
    // The positive gradient pinches the crest of each component.
    vec2 packedH=h+(a-b)*omega;
    vec2 packedD=rot(vec2(-h.y,h.x),k/l);
    gl_FragColor=vec4(packedH,packedD);
  }
`;
const butterfly = `
  uniform sampler2D source;
  uniform int span;
  uniform bool vertical;
  const int N=${N};
  void main(){
    ivec2 xy=ivec2(gl_FragCoord.xy);
    int dst=vertical?xy.y:xy.x;
    int a=(dst/span)*(span/2)+dst%(span/2);
    ivec2 A=vertical?ivec2(xy.x,a):ivec2(a,xy.y);
    ivec2 B=A+(vertical?ivec2(0,N/2):ivec2(N/2,0));
    vec4 even=texelFetch(source,A,0),odd=texelFetch(source,B,0);
    float angle=6.28318530718*float(dst%span)/float(span);
    gl_FragColor=even+cos(angle)*odd+sin(angle)*vec4(-odd.y,odd.x,-odd.w,odd.z);
  }
`;
const slopes = `
  uniform sampler2D source;
  const int N=${N};
  const float s=${((0.5 * N) / period).toFixed(3)};
  vec4 neighbour(ivec2 delta){
    return texelFetch(source,(ivec2(gl_FragCoord.xy)+delta+N)%N,0);
  }
  void main(){
    vec4 u=(neighbour(ivec2(1,0))-neighbour(ivec2(-1,0)))*s;
    vec4 v=(neighbour(ivec2(0,1))-neighbour(ivec2(0,-1)))*s;
    vec2 x=vec2(1.,0.)+u.zw*1.18, z=vec2(0.,1.)+v.zw*1.18;
    float J=x.x*z.y-x.y*z.x;
    vec2 gradient=vec2(z.y*u.x-x.y*v.x, x.x*v.x-z.x*u.x)/max(J,.39);
    gl_FragColor=vec4(gradient,1.-J,neighbour(ivec2(0)).y);
  }
`;

function seedField() {
  const rand = createSeededRandom(72838);
  const data = new Float32Array(N * N * 4);
  const wind = -0.87;
  const scale = 1.65;
  let variance = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = ((i < N / 2 ? i : i - N) * 2 * Math.PI) / period,
        z = ((j < N / 2 ? j : j - N) * 2 * Math.PI) / period;
      const k = Math.hypot(x, z);
      if (k < 0.65 || k > 21) continue;
      const alignment = (x * Math.sin(wind) + z * Math.cos(wind)) / k;
      const lobe = 0.065 + 0.93 * Math.pow(Math.max(alignment, 0), 4) + 0.09 * Math.pow(Math.min(alignment, 0), 2);
      const power = (lobe * Math.exp(-1.4 * (scale / k) ** 2 - (k / 16) ** 2)) / k ** 3.82;
      const phi = rand() * 2 * Math.PI;
      const amp = Math.sqrt(power * -Math.log(Math.max(1e-6, rand())));
      const idx = (j * N + i) * 4;
      data[idx] = amp * Math.cos(phi);
      data[idx + 1] = amp * Math.sin(phi);
      variance += amp * amp * 2;
    }
  }
  const rms = 0.082 / Math.sqrt(variance);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const id = (j * N + i) * 4;
      data[id] *= rms;
      data[id + 1] *= rms;
      const reverse = (((N - j) % N) * N + ((N - i) % N)) * 4;
      data[reverse + 2] = data[id];
      data[reverse + 3] = -data[id + 1];
    }
  const input = new T.DataTexture(data, N, N, T.RGBAFormat, T.FloatType);
  input.needsUpdate = true;
  return input;
}

export function createSpectrum() {
  const seed = seedField();
  const displacement = new T.WebGLRenderTarget(N, N, {
    type: T.HalfFloatType,
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
  });
  const scratch = displacement.clone();
  const normal = new T.WebGLRenderTarget(N, N, {
    type: T.HalfFloatType,
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    minFilter: T.LinearMipMapLinearFilter,
    generateMipmaps: true,
  });
  const screen = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    source: { value: seed as T.Texture },
    t: { value: 0 },
    span: { value: 0 },
    vertical: { value: false },
  };
  function pass(fragmentShader: string) {
    return new T.ShaderMaterial({
      uniforms,
      vertexShader: plane,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
  }
  const initial = pass(evolution),
    step = pass(butterfly),
    finish = pass(slopes);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), initial);
  quad.frustumCulled = false;
  screen.add(quad);
  let lastTime = -1;
  return {
    displacement: displacement.texture,
    normal: normal.texture,
    run(gl: T.WebGLRenderer, t: number) {
      if (lastTime === t) return;
      const old = gl.getRenderTarget();
      lastTime = t;
      uniforms.t.value = t;
      quad.material = initial;
      uniforms.source.value = seed;
      gl.setRenderTarget(displacement);
      gl.render(screen, camera);
      quad.material = step;
      let source = displacement,
        output = scratch;
      for (let axis = 0; axis < 2; axis++) {
        uniforms.vertical.value = axis === 1;
        for (let level = 1; level <= levels; level++) {
          uniforms.span.value = 1 << level;
          uniforms.source.value = source.texture;
          gl.setRenderTarget(output);
          gl.render(screen, camera);
          const swap = source;
          source = output;
          output = swap;
        }
      }
      quad.material = finish;
      uniforms.source.value = source.texture;
      gl.setRenderTarget(normal);
      gl.render(screen, camera);
      gl.setRenderTarget(old);
    },
    dispose() {
      for (const resource of [seed, displacement, scratch, normal, quad.geometry, initial, step, finish])
        resource.dispose();
    },
  };
}
