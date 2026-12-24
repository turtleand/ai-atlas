import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getNavalPose, getWaveHeight } from './wave-field';
import { createNavalModel } from './naval-models';

// Count each visible mesh, including all three copies of shared drone geometry.
// Limits are per active vessel, excluding the optional shadow pass.
const budgets = {
  1: { meshes: 26, triangles: 21500 },
  2: { meshes: 10, triangles: 22000 },
  3: { meshes: 30, triangles: 34000 },
};

function modelState(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const state: number[][] = [];
  root.traverse((object) => {
    state.push(object.matrixWorld.elements.slice());
    if (object instanceof THREE.Mesh) {
      const geometry: THREE.BufferGeometry = object.geometry;
      for (const name of ['position', 'normal']) state.push(Array.from(geometry.getAttribute(name).array));
    }
  });
  return state;
}

function expectSameState(model: THREE.Group, expected: number[][]) {
  const actual = modelState(model);
  expect(actual).toHaveLength(expected.length);
  actual.forEach((values, i) => {
    expect(values).toHaveLength(expected[i].length);
    expect(
      values.every((v, j) => v === expected[i][j]),
      `model buffer ${i}`,
    ).toBe(true);
  });
}

describe('authored naval model contracts', () => {
  for (const tier of [1, 2, 3] as const) {
    it(`keeps T${tier} geometry finite, bounded and reproducible after arbitrary motion history`, () => {
      const model = createNavalModel(tier);
      let draws = 0;
      let triangles = 0;
      model.root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        draws++;
        const geometry: THREE.BufferGeometry = object.geometry;
        const position = geometry.getAttribute('position');
        triangles += (geometry.index?.count ?? position.count) / 3;
        for (const attribute of ['position', 'normal', 'uv']) {
          expect(geometry.getAttribute(attribute).array.every(Number.isFinite)).toBe(true);
        }
      });
      expect(draws, `T${tier} draw calls`).toBeLessThanOrEqual(budgets[tier].meshes);
      expect(triangles, `T${tier} triangles`).toBeLessThanOrEqual(budgets[tier].triangles);
      model.update(6.75);
      const first = modelState(model.root);
      model.update(800, 1.925);
      model.update(0);
      model.update(6.75);
      expectSameState(model.root, first);
      const fresh = createNavalModel(tier);
      fresh.update(6.75);
      expectSameState(fresh.root, first);
      expect(model.root.position.toArray()).toEqual([0, 0, 0]);
      expect(model.root.rotation.toArray().slice(0, 3)).toEqual([0, 0, 0]);
      fresh.dispose();
      model.dispose();
    });
  }

  it('keeps loose wreck timbers partly submerged while the emergency lamp swings from a fixed pivot', () => {
    const model = createNavalModel(1);
    const parent = new THREE.Group();
    parent.scale.setScalar(2.016);
    parent.add(model.root);
    const lamp = model.root.getObjectByName('suspended-wreck-light')!;
    const pivot = lamp.position.clone();
    const rest = lamp.quaternion.clone();
    const fragments = model.root.children.filter((child) => child.name.startsWith('lagging-wreck-fragment-'));
    expect(fragments).toHaveLength(3);
    const center = new THREE.Vector3();
    for (const intensity of [0.725, 1.925]) {
      for (const time of [1.94, 4.25, 9.1, 20]) {
        const pose = getNavalPose(1, time, intensity);
        parent.position.y = pose.height;
        parent.rotation.set(pose.x, pose.y, pose.z, 'YXZ');
        model.update(time, intensity);
        model.floatDebris!(parent, time, intensity);
        expect(lamp.position.toArray()).toEqual(pivot.toArray());
        for (const fragment of fragments) {
          fragment.getWorldPosition(center);
          const depth = getWaveHeight(center.x, center.z, time, intensity) - center.y;
          expect(depth).toBeGreaterThan(0);
          expect(depth).toBeLessThan(0.04);
        }
      }
    }
    expect(lamp.quaternion.angleTo(rest)).toBeGreaterThan(0.01);
    model.dispose();
  });

  for (const tier of [2, 3] as const) {
    it(`billows T${tier} sails under stronger wind while all three corners stay tied`, () => {
      const model = createNavalModel(tier);
      const sails = model.root.children.filter(
        (mesh): mesh is THREE.Mesh => mesh instanceof THREE.Mesh && mesh.name.startsWith('tensioned-'),
      );
      expect(sails).toHaveLength(2);
      for (const sail of sails) {
        const geometry: THREE.BufferGeometry = sail.geometry;
        const uv = geometry.getAttribute('uv');
        const position = geometry.getAttribute('position');
        model.update(4.25, 0.725);
        const calm = position.array.slice();
        model.update(4.25, 1.925);
        const corners = new Set<string>();
        let movement = 0;
        for (let i = 0; i < position.count; i++) {
          const u = uv.getX(i),
            v = uv.getY(i);
          const delta = Math.abs(position.getX(i) - calm[i * 3]);
          movement = Math.max(movement, delta);
          if (v === 0 || (v === 1 && (u === 0 || u === 1))) {
            corners.add(v === 0 ? 'head' : u === 0 ? 'tack' : 'clew');
            expect(delta).toBe(0);
            expect(position.getY(i)).toBe(calm[i * 3 + 1]);
            expect(position.getZ(i)).toBe(calm[i * 3 + 2]);
          }
        }
        expect(corners.size).toBe(3);
        expect(movement).toBeGreaterThan(0.01);
      }
      model.dispose();
    });
  }

  it('exports actual sloop gunwale/deck and keel locations for world-space flotation', () => {
    const model = createNavalModel(2);
    const samples = model.flotation;
    expect(samples).toBeDefined();
    expect(samples!.deckSamples.length).toBeGreaterThanOrEqual(16);
    expect(Math.min(...samples!.deckSamples.map((p) => p[2]))).toBe(-1.35);
    expect(Math.max(...samples!.deckSamples.map((p) => p[2]))).toBe(1.3);
    expect(samples!.deckSamples.every((p) => p[1] >= 0.25 && p[1] <= 0.37)).toBe(true);
    expect(samples!.keelSamples.every((p) => p[1] === -0.4)).toBe(true);
    const vertices: number[][] = [];
    model.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const position = object.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++)
        vertices.push([position.getX(i), position.getY(i), position.getZ(i)]);
    });
    // Flotation metadata must correspond to the actual authored hull, not a separate box proxy.
    for (const sample of samples!.deckSamples.filter((p) => p[2] === -1.35)) {
      const nearest = Math.min(
        ...vertices.map((vertex) => Math.hypot(...vertex.map((component, i) => component - sample[i]))),
      );
      expect(nearest).toBeLessThan(0.005);
    }
    model.dispose();
  });

  it('keeps the three cruiser drones spatially separated through a full survey cycle', () => {
    const model = createNavalModel(3);
    const drones = [1, 2, 3].map((index) => model.root.getObjectByName(`survey-drone-${index}`)!);
    for (let time = 0; time <= (2 * Math.PI) / 0.193; time += 0.125) {
      model.update(time);
      for (let i = 0; i < drones.length; i++) {
        for (let j = i + 1; j < drones.length; j++) {
          expect(drones[i].position.distanceTo(drones[j].position)).toBeGreaterThan(1.5);
        }
      }
    }
    model.dispose();
  });

  it('releases shared surface maps once when a naval model is replaced', () => {
    for (const tier of [1, 2, 3] as const) {
      const model = createNavalModel(tier);
      const usedMaterials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      const geometries = new Set<THREE.BufferGeometry>();
      model.root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials as THREE.MeshStandardMaterial[]) {
          usedMaterials.add(material);
          if (material.map) textures.add(material.map);
          if (material.normalMap) {
            expect(material.normalMap.colorSpace).toBe(THREE.NoColorSpace);
            textures.add(material.normalMap);
          }
          if (material.roughnessMap) {
            expect(material.roughnessMap.colorSpace).toBe(THREE.NoColorSpace);
            textures.add(material.roughnessMap);
          }
        }
      });
      expect(textures.size).toBe(7);
      const disposalCounts = new Map(
        [...textures, ...usedMaterials, ...geometries].map((resource) => [resource, 0]),
      );
      for (const resource of disposalCounts.keys()) {
        resource.addEventListener('dispose', () =>
          disposalCounts.set(resource, disposalCounts.get(resource)! + 1),
        );
      }
      model.dispose();
      expect([...disposalCounts.values()].every((count) => count === 1)).toBe(true);
    }
  });
});
