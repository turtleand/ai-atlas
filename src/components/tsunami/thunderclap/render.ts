import * as T from 'three';
import { createSeededRandom, getLightningEnvelope } from '../scene-utils';
import { displayFont, leadFont, makeLettering } from './lettering';
import { headlineFrame, type HeadlineState } from './headlines';
import vertexShader from './sparks.vert.glsl?raw';
import fragmentShader from './sparks.frag.glsl?raw';

export function createThunderclap(noise: T.Texture) {
  const type = makeLettering();
  const uniforms = {
    inkMap: { value: type.texture },
    stormGrain: { value: noise },
    printBox: { value: type.box },
    baselines: { value: type.baselines },
    canvasPixels: { value: new T.Vector2() },
    clockAge: { value: -1 },
    returnStroke: { value: 0 },
    printProjection: { value: new T.Matrix4() },
  };

  const random = createSeededRandom(326548);
  const geometry = new T.InstancedBufferGeometry();
  const seeds = new Float32Array(2980 * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute('spark', new T.InstancedBufferAttribute(seeds, 4));
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  material.forceSinglePass = true;
  const sparks = new T.Mesh(geometry, material);
  sparks.frustumCulled = false;
  sparks.renderOrder = 27;
  sparks.visible = false;

  // Downloads never gate the renderer. Repaint a fallback mask once local
  // faces arrive, even if the visitor paused on the first strike.
  let disposed = false;
  function loadFonts(invalidate: () => void) {
    if (!type.available || !document.fonts) return;
    Promise.allSettled([document.fonts.load(displayFont), document.fonts.load(leadFont)]).then(() => {
      if (disposed) return;
      type.refresh();
      invalidate();
    });
  }

  function update(gl: T.WebGLRenderer, camera: T.Camera, time: number, firstCycle: number): HeadlineState {
    if (!type.available) return 'transcript';
    const { index, age, readable } = headlineFrame(time, firstCycle);
    const { width, height } = gl.domElement;
    if (
      index < 0 ||
      age < -0.74 ||
      age > 3.55 ||
      !width ||
      !height ||
      !type.compose(width, height, gl.getPixelRatio(), index)
    ) {
      uniforms.clockAge.value = -1;
      sparks.visible = false;
      return -1;
    }
    uniforms.canvasPixels.value.set(width, height);
    uniforms.clockAge.value = age;
    uniforms.returnStroke.value = getLightningEnvelope(time);
    camera.updateMatrixWorld();
    uniforms.printProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    sparks.visible = age > -0.38 && age < 3.4;
    return readable ? index : -1;
  }

  return {
    sparks,
    uniforms,
    loadFonts,
    update,
    dispose() {
      disposed = true;
      geometry.dispose();
      material.dispose();
      type.texture.dispose();
    },
  };
}
