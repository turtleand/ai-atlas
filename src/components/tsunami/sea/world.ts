import * as T from 'three';
import { waveHeightGLSL } from '../wave-field';
import { makeLens, makeMirror } from './optics';
import { createSpectrum } from './spectrum';
import { createWeather } from './weather';
import { createThunderclap } from '../thunderclap/render';
import dome from './sky.glsl?raw';
import physics from './maritime.glsl?raw';
import seaVertex from './surface.vert.glsl?raw';
import seaFragment from './surface.frag.glsl?raw';

const skyVertex = `
  varying vec3 vDirection;
  void main(){
    vDirection=position;
    vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=clip.xyww;
  }`;

const skyFragment = `
  varying vec3 vDirection;
  void main(){
    vec3 d=normalize(vDirection);
    vec3 sky=radiance(d,0.);
    if(d.y<0.)sky=mix(sky,uFog*.19,smoothstep(0.,.18,-d.y));
    gl_FragColor=vec4(mix(sky,vec3(.002,.022,.03),uUnder),1.);
  }`;

const sky = '#define cloudSample texture2D\n' + dome;
const swell = '\nuniform float uStormIntensity; uniform float uCalmRadius;\n' + waveHeightGLSL + physics;
// Fragment samples bias the implicit mip. Vertices must use an explicit level.
const vertex = '#define cloudSample textureLod\n' + dome + swell;

export const MOON_BEARING = -0.45;
export const MOON_COLOR = 0xa7d3ff;
export const STILL_TIME = 4.25;

export function lightVector(azimuth: number, elevation = 0.171, out = new T.Vector3()) {
  return out.set(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    -Math.cos(azimuth) * Math.cos(elevation),
  );
}

// Place most vertices around the ship. The outer rows stretch beyond the horizon.
function makeGrid() {
  const grid = new T.PlaneGeometry(2, 2, 376, 376).rotateX(-Math.PI / 2);
  const pos = grid.getAttribute('position');
  const span = (x: number) => Math.sign(x) * (Math.abs(x) * 7.5 + 32 * x * x + 55 * x ** 6 + 340 * x ** 22);
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, span(pos.getX(i)), 0, span(pos.getZ(i)));
  return grid;
}

export type SeaMaps = { cloud: T.Texture; noise: T.Texture; rear: T.Texture };

export function createSea({ cloud, noise, rear }: SeaMaps, samples: number) {
  const headline = createThunderclap(noise);
  const lens = makeLens(samples, headline.uniforms);
  const fft = createSpectrum();
  const uniforms = {
    uCloud: { value: cloud },
    uNoise: { value: noise },
    uAft: { value: rear },
    uOrientation: { value: 0 },
    uDisplacement: { value: fft.displacement },
    uSlopes: { value: fft.normal },
    uSource: { value: lightVector(MOON_BEARING) },
    uSourceColor: { value: new T.Color(MOON_COLOR).multiplyScalar(0.67) },
    uFog: { value: new T.Color(0x253c55) },
    uTime: { value: STILL_TIME },
    uFlash: { value: 0 },
    uFlashDirection: { value: lightVector(0.24, 0.165) },
    uUnder: { value: 0 },
    uCalmRadius: { value: 0 },
    uTier: { value: 3 },
    uStormIntensity: { value: 1 },
    uGale: { value: 0.55 },
    uSeaLoad: { value: 0 },
    uMirrorProjection: { value: new T.Matrix4() },
    uMirror: { value: null as T.Texture | null },
    uLine: { value: 0 },
    uWind: { value: 1 },
    uPixelHeight: { value: 900 },
  };
  const mirror = makeMirror(uniforms);
  const domeMesh = new T.Mesh(
    new T.SphereGeometry(1, 36, 18),
    new T.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: sky + skyFragment,
      side: T.BackSide,
      uniforms,
      depthWrite: false,
    }),
  );
  domeMesh.frustumCulled = false;
  domeMesh.renderOrder = 9;
  const weather = createWeather(vertex, uniforms);
  const water = new T.Mesh(
    makeGrid(),
    new T.ShaderMaterial({
      vertexShader: vertex + seaVertex,
      fragmentShader: sky + swell + seaFragment,
      uniforms: { ...uniforms, ...headline.uniforms },
      side: T.DoubleSide,
    }),
  );
  water.frustumCulled = false;
  const group = new T.Group();
  group.add(domeMesh, water, weather.group, headline.sparks);

  // Integrate the sky at a fixed exposure. A resize during a lightning flash
  // must not bake the flash into the vessel's reflection map.
  function environment(gl: T.WebGLRenderer, orientation: number) {
    const ibl = new T.Scene();
    uniforms.uOrientation.value = orientation;
    lightVector(MOON_BEARING + orientation, 0.171, uniforms.uSource.value);
    const material = new T.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: sky + skyFragment,
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        ...uniforms,
        uTime: { value: STILL_TIME },
        uGale: { value: 0.55 },
        uFlash: { value: 0 },
        uUnder: { value: 0 },
      },
    });
    const background = new T.Mesh(domeMesh.geometry, material);
    background.frustumCulled = false;
    ibl.add(background);
    const generator = new T.PMREMGenerator(gl);
    try {
      return generator.fromScene(ibl, 0.012, 0.1, 5, { size: 128 });
    } finally {
      generator.dispose();
      material.dispose();
    }
  }

  return {
    group,
    headline,
    uniforms,
    environment,
    render(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
      fft.run(gl, uniforms.uTime.value);
      mirror.render(gl, scene, camera, uniforms.uLine.value);
      lens.render(gl, scene, camera);
    },
    dispose() {
      group.removeFromParent();
      domeMesh.geometry.dispose();
      domeMesh.material.dispose();
      water.geometry.dispose();
      water.material.dispose();
      headline.dispose();
      weather.dispose();
      fft.dispose();
      mirror.dispose();
      lens.dispose();
    },
  };
}
