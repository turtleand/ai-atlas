import * as THREE from 'three';

export type ShipPreparationRenderer = Pick<
  THREE.WebGLRenderer,
  | 'compile'
  | 'domElement'
  | 'render'
  | 'getRenderTarget'
  | 'setRenderTarget'
  | 'getActiveCubeFace'
  | 'getActiveMipmapLevel'
  | 'getViewport'
  | 'setViewport'
  | 'getScissor'
  | 'setScissor'
  | 'getScissorTest'
  | 'setScissorTest'
> & {
  info: Pick<THREE.WebGLRenderer['info'], 'render' | 'autoReset'>;
  shadowMap: Pick<THREE.WebGLRenderer['shadowMap'], 'needsUpdate' | 'autoUpdate'>;
};

// Scene color is linear HDR until the final lens pass. Use the same shader
// variant for preparation without ever drawing into the default framebuffer.
function preparationTarget() {
  return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
}

export function compileShipModel(
  renderer: ShipPreparationRenderer,
  root: THREE.Group,
  camera: THREE.Camera,
  scene: THREE.Scene,
) {
  const target = renderer.getRenderTarget();
  const face = renderer.getActiveCubeFace();
  const level = renderer.getActiveMipmapLevel();
  const scratch = preparationTarget();
  try {
    renderer.setRenderTarget(scratch);
    renderer.compile(root, camera, scene);
  } finally {
    renderer.setRenderTarget(target, face, level);
    scratch.dispose();
  }
}

export function warmShipModel(
  renderer: ShipPreparationRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  parent: THREE.Group,
  root: THREE.Group,
  activeRoot: THREE.Group | undefined,
) {
  const target = renderer.getRenderTarget();
  const cubeFace = renderer.getActiveCubeFace();
  const mipLevel = renderer.getActiveMipmapLevel();
  const viewport = renderer.getViewport(new THREE.Vector4());
  const scissor = renderer.getScissor(new THREE.Vector4());
  const scissorTest = renderer.getScissorTest();
  const activeVisible = activeRoot?.visible;
  const previousParent = root.parent;
  const previousIndex = previousParent?.children.indexOf(root) ?? -1;
  const culling: Array<[THREE.Object3D, boolean]> = [];
  const scratch = preparationTarget();
  const { autoUpdate, needsUpdate } = renderer.shadowMap;
  const { calls, triangles, points, lines } = renderer.info.render;
  const autoReset = renderer.info.autoReset;
  try {
    if (activeRoot) activeRoot.visible = false;
    root.traverse((object) => {
      culling.push([object, object.frustumCulled]);
      object.frustumCulled = false;
    });
    parent.add(root);
    // Do not replace the selected vessel's shadows. Its next reflection
    // samples the last completed shadow map before the main color pass.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    scratch.scissor.set(0, 0, 0, 0);
    scratch.scissorTest = true;
    renderer.setRenderTarget(scratch);
    renderer.info.autoReset = false;
    Object.assign(renderer.info.render, { calls: 0, triangles: 0, points: 0, lines: 0 });
    renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  } finally {
    root.removeFromParent();
    if (previousParent) {
      previousParent.add(root);
      previousParent.children.splice(previousParent.children.indexOf(root), 1);
      previousParent.children.splice(previousIndex, 0, root);
    }
    culling.forEach(([object, culled]) => {
      object.frustumCulled = culled;
    });
    if (activeRoot && activeVisible !== undefined) activeRoot.visible = activeVisible;
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.shadowMap.needsUpdate = needsUpdate;
    renderer.info.autoReset = autoReset;
    Object.assign(renderer.info.render, { calls, triangles, points, lines });
    // Keep Three's internal frame ID monotonic: geometry uploads are keyed by it.
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorTest);
    renderer.setRenderTarget(target, cubeFace, mipLevel);
    scratch.dispose();
  }
}
