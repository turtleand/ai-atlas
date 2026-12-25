import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCosmicModel } from './cosmic-models';
import { getWaveHeight } from './wave-field';

// One view of the model, including the particle draw. A repeated bearing
// sector has one buffer but submits its triangles once per instance.
const budgets = {
  4: { draws: 13, stored: 6_000, submitted: 31_000 },
  5: { draws: 20, stored: 9_000, submitted: 56_000 },
};

function motionState(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const values: number[] = [];
  root.traverse((object) => {
    values.push(...object.matrixWorld.elements);
    if (object instanceof THREE.InstancedMesh) values.push(...object.instanceMatrix.array);
    if (object instanceof THREE.Points) {
      values.push(
        ...object.geometry.getAttribute('position').array,
        ...object.geometry.getAttribute('color').array,
      );
    }
  });
  return values;
}

function gyros(root: THREE.Group) {
  return [1, 2, 3].map((index) => root.getObjectByName(`command gyro ${index}`)!);
}

/** Bind the shader uniforms as Three does when warming a cached ship.
 * The material callbacks use only the program, so no WebGL context is needed. */
function instrumentClock(root: THREE.Group) {
  const materials = new Set<THREE.MeshStandardMaterial>();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) {
      materials.add(object.material);
    }
  });
  const clocks = new Set<THREE.IUniform>();
  const roles = new Set<string>();
  for (const material of materials) {
    const program = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(program, {} as THREE.WebGLRenderer);
    clocks.add(program.uniforms.uInstrumentTime);
    roles.add(material.name);
  }
  expect(roles).toEqual(new Set(['instrument-hardware', 'shielded pressure lens']));
  expect(clocks.size).toBe(1);
  return [...clocks][0];
}

/** Visit the submitted triangles in world space, including every instanced copy. */
function forEachFace(group: THREE.Object3D, visit: (face: THREE.Triangle) => void) {
  const matrix = new THREE.Matrix4();
  const face = new THREE.Triangle();
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const {
      index,
      attributes: { position },
    } = object.geometry;
    const count = index?.count ?? position.count;
    const copies = object instanceof THREE.InstancedMesh ? object.count : 1;
    const vertex = (point: THREE.Vector3, i: number) =>
      point.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
    for (let copy = 0; copy < copies; copy++) {
      if (object instanceof THREE.InstancedMesh) {
        object.getMatrixAt(copy, matrix);
        matrix.premultiply(object.matrixWorld);
      } else matrix.copy(object.matrixWorld);
      for (let i = 0; i < count; i += 3) {
        vertex(face.a, i);
        vertex(face.b, i + 1);
        vertex(face.c, i + 2);
        visit(face);
      }
    }
  });
}

function radialExtent(group: THREE.Object3D, center: THREE.Vector3) {
  const closest = new THREE.Vector3();
  let inner = Infinity;
  let outer = 0;
  forEachFace(group, (face) => {
    inner = Math.min(inner, face.closestPointToPoint(center, closest).distanceTo(center));
    outer = Math.max(outer, face.a.distanceTo(center), face.b.distanceTo(center), face.c.distanceTo(center));
  });
  expect(inner).toBeLessThan(outer);
  return { inner, outer };
}

function highestContact(vertices: THREE.Vector3[], tier: 4 | 5, hover: number, calmRadius: number) {
  // Keep every edge of each end ring. A submerged center alone can hide a
  // visible gap between a tilted tube and the surface in a deep trough.
  const unique = new Map<string, THREE.Vector3>();
  for (const point of vertices) {
    const key = point
      .toArray()
      .map((value) => value.toFixed(5))
      .join(',');
    unique.set(key, point);
  }
  const points = Array.from(unique.values());
  const rate = tier === 4 ? 0.25 : 0.15;
  const amplitude = tier === 4 ? 0.08 : 0.04;
  let highest = -Infinity;
  for (const fraction of [0.975, 0.9875, 1]) {
    const scale = 1.8 * fraction;
    for (const intensity of [0.5, 1.25, 2]) {
      for (let time = 0; time <= 200 * Math.PI; time += 0.125) {
        const rootY = hover + Math.sin(time * rate) * amplitude;
        for (const point of points) {
          const water = getWaveHeight(point.x * scale, point.z * scale, time, intensity, calmRadius);
          highest = Math.max(highest, point.y * scale + rootY - water);
        }
      }
    }
  }
  return highest;
}

describe('cosmic scene construction and motion contracts', () => {
  for (const tier of [4, 5] as const) {
    it(`keeps T${tier} geometry finite and within its storage and rendering budgets`, () => {
      const model = createCosmicModel(tier);
      try {
        const buffers = new Set<THREE.BufferGeometry>();
        let draws = 0;
        let stored = 0;
        let submitted = 0;
        model.root.traverse((object) => {
          if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
          // Every submitted mesh uses a single material without extra group passes.
          expect(Array.isArray(object.material)).toBe(false);
          draws++;
          for (const attribute of Object.values(object.geometry.attributes) as THREE.BufferAttribute[]) {
            expect(attribute.array.every(Number.isFinite)).toBe(true);
          }
          if (object instanceof THREE.Points) return;
          const hardware = object.material.name === 'instrument-hardware';
          expect(object.castShadow).toBe(hardware);
          expect(object.receiveShadow).toBe(hardware);
          const geometry = object.geometry;
          const triangles = (geometry.index?.count ?? geometry.attributes.position.count) / 3;
          if (!buffers.has(geometry)) stored += triangles;
          buffers.add(geometry);
          if (object instanceof THREE.InstancedMesh) {
            expect(object.instanceMatrix.array.every(Number.isFinite)).toBe(true);
            expect(object.count).toBeGreaterThan(0);
            submitted += triangles * object.count;
          } else submitted += triangles;
        });
        expect(draws).toBeLessThanOrEqual(budgets[tier].draws);
        expect(stored).toBeLessThanOrEqual(budgets[tier].stored);
        expect(submitted).toBeLessThanOrEqual(budgets[tier].submitted);
      } finally {
        model.dispose();
      }
    });

    it(`reconstructs T${tier} motion from the clock independent of previous updates`, () => {
      const model = createCosmicModel(tier);
      const fresh = createCosmicModel(tier);
      try {
        const clock = instrumentClock(model.root);
        const otherClock = instrumentClock(fresh.root);
        const initial = motionState(model.root);
        model.update(1234.5, 0.65);
        expect(clock.value).toBe(1234.5);
        expect(otherClock.value).toBe(0);
        const first = motionState(model.root);
        expect(first).not.toEqual(initial);
        expect(first.every(Number.isFinite)).toBe(true);
        model.update(9000, 0.1);
        model.update(Number.NaN, Infinity);
        expect(clock.value).toBe(0);
        expect(motionState(model.root)).toEqual(initial);
        model.update(1234.5, 0.65);
        expect(motionState(model.root)).toEqual(first);
        fresh.update(1234.5, 0.65);
        expect(motionState(fresh.root)).toEqual(first);
        expect(model.root.position.toArray()).toEqual([0, 0, 0]);
        expect(model.root.scale.toArray()).toEqual([1, 1, 1]);
      } finally {
        model.dispose();
        fresh.dispose();
      }
    });

    it(`releases every T${tier} geometry, shared material and instance buffer exactly once`, () => {
      const model = createCosmicModel(tier);
      type Resource = { addEventListener(type: 'dispose', listener: () => void): void };
      const resources = new Set<Resource>();
      model.root.traverse((object) => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
        if (object instanceof THREE.InstancedMesh) resources.add(object);
        resources.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material])
          resources.add(material);
      });
      const releases = new Map<Resource, number>();
      expect([...resources].some((resource) => resource instanceof THREE.InstancedMesh)).toBe(true);
      for (const resource of resources) {
        releases.set(resource, 0);
        resource.addEventListener('dispose', () => releases.set(resource, releases.get(resource)! + 1));
      }
      model.dispose();
      model.dispose();
      expect([...releases.values()].every((count) => count === 1)).toBe(true);
    });
  }

  it('leaves clearance between the T4 pressure shell, three independent gyros and six satellites', () => {
    const model = createCosmicModel(4);
    try {
      const core = model.root.getObjectByName('immersed pressure chamber')!.parent!;
      const satellites = model.root.getObjectByName('six ordered ceramic satellites')!;
      const rings = gyros(model.root);
      const center = rings[0].position;
      for (const ring of rings) expect(ring.position).toEqual(center);
      // Each part turns around the same center or vertical axis. Separation of
      // the spherical sweeps guarantees clearance even during the entry lock.
      model.update(4.25);
      model.root.updateMatrixWorld(true);
      expect(core.rotation.y).toBeCloseTo(4.25 * 0.28);
      expect(satellites.parent!.rotation.y).toBeCloseTo(-4.25 * 0.23);
      let previous = radialExtent(core, center);
      for (const part of [...rings, satellites]) {
        const next = radialExtent(part, center);
        expect(next.inner - previous.outer, part.name).toBeGreaterThan(0.01);
        previous = next;
      }
    } finally {
      model.dispose();
    }
  });

  it('locks on every T4 entry regardless of scene age and releases along the shortest rotation', () => {
    const model = createCosmicModel(4);
    try {
      const rings = gyros(model.root);
      model.update(2000, 0);
      const locked = rings.map((ring) => ring.quaternion.clone());
      model.update(20000, 0.2);
      rings.forEach((ring, i) => expect(ring.quaternion.angleTo(locked[i])).toBeLessThan(1e-7));
      for (const entryTime of [0, 100, 2000, 20000]) {
        model.update(entryTime + 1.25);
        const targets = rings.map((ring) => ring.quaternion.clone());
        model.update(entryTime + 0.75, 0.75);
        rings.forEach((ring, i) => {
          const wholeArc = locked[i].angleTo(targets[i]);
          expect(wholeArc).toBeLessThanOrEqual(Math.PI);
          expect(locked[i].angleTo(ring.quaternion)).toBeCloseTo(wholeArc / 2, 6);
          expect(ring.quaternion.angleTo(targets[i])).toBeCloseTo(wholeArc / 2, 6);
        });
        model.update(entryTime + 1.25, 1.25);
        rings.forEach((ring, i) => expect(ring.quaternion.angleTo(targets[i])).toBeLessThan(1e-7));
      }
    } finally {
      model.dispose();
    }
  });

  it('does not restart the T5 system when an entry age is supplied', () => {
    const model = createCosmicModel(5);
    try {
      model.update(9876);
      const ordinary = motionState(model.root);
      model.update(9876, 0);
      expect(motionState(model.root)).toEqual(ordinary);
      model.update(9876, 0.6);
      expect(motionState(model.root)).toEqual(ordinary);
    } finally {
      model.dispose();
    }
  });

  it('keeps all three T4 gyros moving after a deterministic entry lock', () => {
    const model = createCosmicModel(4);
    try {
      const rings = gyros(model.root);
      model.update(4.25, 0);
      const locked = rings.map((ring) => ring.quaternion.clone());
      model.update(7300, 0.15);
      rings.forEach((ring, i) => expect(ring.quaternion.angleTo(locked[i])).toBeLessThan(1e-7));
      model.update(4.25);
      const start = rings.map((ring) => ring.quaternion.clone());
      const state = motionState(model.root);
      model.update(5.45);
      rings.forEach((ring, i) => expect(ring.quaternion.angleTo(start[i])).toBeGreaterThan(0.1));
      model.update(7);
      model.update(4.25);
      expect(motionState(model.root)).toEqual(state);
      // Late entries may approach the antipode of the locked orientation.
      for (const entryTime of [20, 105, 731, 4201, 12799]) {
        model.update(entryTime, 0);
        const previous = rings.map((ring) => ring.quaternion.clone());
        for (let frame = 1; frame <= 120; frame++) {
          const age = frame / 60;
          model.update(entryTime + age, age);
          rings.forEach((ring, i) => {
            expect(ring.quaternion.angleTo(previous[i])).toBeLessThan(0.1);
            previous[i].copy(ring.quaternion);
          });
        }
      }
    } finally {
      model.dispose();
    }
  });

  it('counter-rotates the T5 constellation and cage without moving the water attachments', () => {
    const model = createCosmicModel(5);
    try {
      const cage = model.root.getObjectByName('five indexed cage rings with inset channels')!.parent!;
      const constellation = model.root.getObjectByName('four connected three-node constellations')!.parent!;
      const anchors = model.root.getObjectByName('six ocean pillars and an ascending sky connection')!;
      model.update(4.25);
      const initial = motionState(model.root);
      const core = model.root.getObjectByName('immersed pressure chamber')!.parent!;
      expect(core.rotation.y).toBeCloseTo(4.25 * 0.16);
      const anchored = anchors.matrixWorld.elements.slice();
      const cageYaw = cage.rotation.y;
      const constellationYaw = constellation.rotation.y;
      model.update(6.8, 0);
      const next = motionState(model.root);
      expect(anchors.matrixWorld.elements).toEqual(anchored);
      expect(cage.rotation.y).toBeGreaterThan(cageYaw + 0.3);
      expect(constellation.rotation.y).toBeLessThan(constellationYaw - 0.2);
      expect(next).not.toEqual(initial);
      model.update(4.25);
      expect(motionState(model.root)).toEqual(initial);
      // The constellation contracts when sin(time * 0.47) reaches its minimum.
      // Its innermost face must still clear the rotating trunnion housings.
      model.update((1.5 * Math.PI) / 0.47);
      model.root.updateMatrixWorld(true);
      const outside = radialExtent(cage, cage.position).outer;
      const inside = radialExtent(constellation, cage.position).inner;
      expect(inside - outside).toBeGreaterThan(0.01);
    } finally {
      model.dispose();
    }
  });

  it('keeps T4 tendrils and T5 pillars aligned to spray and submerged through hover, entry and a full water cycle', () => {
    for (const [tier, hover, name] of [
      [4, 2, 'three focused command tendrils'],
      [5, 3.5, 'six ocean pillars and an ascending sky connection'],
    ] as const) {
      const model = createCosmicModel(tier);
      try {
        const vertices: THREE.Vector3[] = [];
        const support = model.root.getObjectByName(name)!;
        model.update(4.25);
        model.root.updateMatrixWorld(true);
        // Intersect the actual tapered triangles with the mean water plane.
        // The spray locations are set in world space in spray.vert.glsl.
        const crossings: THREE.Vector3[] = [];
        const waterline = -hover / 1.8;
        forEachFace(support, (face) => {
          const corners = [face.a, face.b, face.c];
          for (let j = 0; j < 3; j++) {
            const a = corners[j];
            const b = corners[(j + 1) % 3];
            vertices.push(a.clone());
            if ((a.y - waterline) * (b.y - waterline) >= 0) continue;
            const crossing = a.clone().lerp(b, (waterline - a.y) / (b.y - a.y));
            crossings.push(crossing.setY(0).multiplyScalar(1.8));
          }
        });
        const count = tier === 4 ? 3 : 6;
        const radius = tier === 4 ? 1.124 : 2.556;
        for (let i = 0; i < count; i++) {
          const angle = (i * Math.PI * 2) / count + (tier === 4 ? 0.379 : 0);
          const site = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(radius);
          const edges = crossings.filter((point) => point.distanceTo(site) < 0.1);
          expect(edges.length).toBeGreaterThan(0);
          const center = edges
            .reduce((sum, point) => sum.add(point), new THREE.Vector3())
            .divideScalar(edges.length);
          expect(center.distanceTo(site)).toBeLessThan(0.005);
        }
        const lowest = Math.min(...vertices.map((point) => point.y));
        const contactVertices = vertices.filter((point) => point.y < lowest + 0.025);
        // Cluster real mesh end rings rather than validating independent metadata.
        const clusters: THREE.Vector3[][] = [];
        for (const point of contactVertices) {
          const cluster = clusters.find((group) => group[0].distanceTo(point) < 0.15);
          if (cluster) cluster.push(point);
          else clusters.push([point]);
        }
        expect(clusters.length).toBe(count);
        for (const cluster of clusters) {
          const center = cluster
            .reduce((sum, point) => sum.add(point), new THREE.Vector3())
            .divideScalar(cluster.length);
          expect(Math.hypot(center.x, center.z)).toBeGreaterThan(tier === 4 ? 0.65 : 1.35);
        }
        // Keep the tighter historical T5 calm zone alongside the live one.
        const radii = tier === 4 ? [5] : [11, 7];
        for (const calmRadius of radii) {
          const clearance = highestContact(contactVertices, tier, hover, calmRadius);
          expect(clearance, `T${tier} endpoint relative to water, calm radius ${calmRadius}`).toBeLessThan(-0.01);
        }
      } finally {
        model.dispose();
      }
    }
  });
});
