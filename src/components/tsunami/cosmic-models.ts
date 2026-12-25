import * as THREE from 'three';
import { Assembly, TAU, palette, yaw } from './cosmic-hardware';
import { energyLens, machinery } from './cosmic-optics';
import {
  moorings,
  observationPod,
  podPose,
  pressureShell,
  race,
  spindle,
  tethers,
  trunnions,
  vanes,
} from './cosmic-mechanisms';

export interface CosmicModel {
  root: THREE.Group;
  update: (time: number, entryAge?: number) => void;
  dispose: () => void;
}

type Point = [number, number, number];
type Motion = (time: number, entryAge: number) => void;

function flowPoints(tier: 4 | 5) {
  const count = tier === 4 ? 42 : 68;
  const height = tier === 4 ? 3.9 : 6.5;
  const radius = tier === 4 ? 0.5 : 0.71;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    color: tier === 4 ? '#86c8c4' : '#fdd898',
    size: tier === 5 ? 0.046 : 0.04,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.name = 'sparse ascending data with smooth birth and fade';
  function update(time: number) {
    for (let i = 0; i < count; i++) {
      const phase = (i * 0.61803398875 + time * 0.084) % 1;
      let theta = i * 2.399963 + time * 0.06;
      let r = radius * (0.45 + (i % 7) / 12);
      if (tier === 5) {
        // The six concentrated paths converge toward the sky connection.
        theta = ((i % 6) / 6) * TAU + time * 0.18 + phase * 0.65;
        r *= 1.09 - phase * 0.76;
      }
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = phase * height - 1.0;
      positions[i * 3 + 2] = Math.sin(theta) * r;
      const envelope = Math.pow(Math.sin(phase * Math.PI), 2) * 0.8;
      colors.fill(envelope, i * 3, i * 3 + 3);
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }
  return { points, update };
}

/** Blend from the entry pose to each gyro's clock-driven orientation. */
function gyroMotion(rings: THREE.Group[]): Motion {
  const lockAngles: Point[] = [
    [0.38, 0, 0.28],
    [1.22, 0.6, -0.32],
    [0.78, -0.4, 0.16],
  ];
  const lockOrientations = lockAngles.map((angles) =>
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles)),
  );
  const targetOrientation = new THREE.Quaternion();
  const targetAngles = [new THREE.Euler(), new THREE.Euler(), new THREE.Euler()];
  return (time, entryAge) => {
    const releaseEnd = 1.25;
    const release = THREE.MathUtils.smoothstep(entryAge, 0.25, releaseEnd);
    const sinceRelease = Math.max(0, entryAge - releaseEnd);
    // For faster axes, aim for one fixed orientation through entry. Chasing a
    // live target can switch the shortest arc mid-turn when it passes 180°.
    const ramp = THREE.MathUtils.smoothstep(sinceRelease, 0, 0.42);
    const motionTime = Number.isFinite(entryAge)
      ? time + Math.max(0, releaseEnd - entryAge) - sinceRelease * (1 - ramp)
      : time;
    targetAngles[0].set(
      0.68 + 0.48 * Math.sin(motionTime * 0.53),
      motionTime * 0.46,
      0.32 + 0.19 * Math.sin(motionTime * 0.4),
    );
    targetAngles[1].set(
      1.12 + 0.36 * Math.sin(motionTime * 0.46 + 1.2),
      0.6 - motionTime * 0.37,
      -0.35 + 0.22 * Math.sin(motionTime * 0.5 + 1),
    );
    targetAngles[2].set(
      0.72 + 0.43 * Math.sin(motionTime * 0.4 + 2.7),
      -0.4 + motionTime * 0.25,
      0.16 - 0.26 * Math.sin(motionTime * 0.42 + 0.5),
    );
    rings.forEach((ring, i) => {
      targetOrientation.setFromEuler(targetAngles[i]);
      // Slerp chooses the shortest equivalent rotation even after the scene
      // clock accumulates many turns. Entry never resets any shared clock.
      ring.quaternion.copy(lockOrientations[i]).slerp(targetOrientation, release);
    });
  };
}

export function createCosmicModel(tier: 4 | 5): CosmicModel {
  const root = new THREE.Group();
  root.name = tier === 4 ? 'AI Flagship: mechanical gyroscope' : 'The Singularity: celestial architecture';
  const clock = { value: 0 };
  const kit = palette(tier);
  const hull = machinery(tier, clock);
  const lens = energyLens(tier, clock);
  const core = new THREE.Group();
  core.position.y = tier === 4 ? 0.68 : 0.55;
  pressureShell(core, kit, hull, lens);
  root.add(core);
  const pods = observationPod(kit);
  const podMatrices: THREE.Matrix4[] = [];
  const movements: Motion[] = [];

  if (tier === 4) {
    spindle(core, kit, hull);
    movements.push((time) => {
      core.rotation.y = time * 0.28;
    });
    const rates = [1.14, -0.94, 0.86];
    const rings = [1.02, 1.33, 1.66].map((radius, i) => {
      const bearing = new THREE.Group();
      bearing.position.y = 0.78;
      bearing.scale.y = 0.93;
      bearing.name = `command gyro ${i + 1}`;
      race(bearing, kit, machinery(tier, clock, rates[i], i * 2.1), i, radius);
      root.add(bearing);
      return bearing;
    });
    movements.push(gyroMotion(rings));

    const satellites = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const theta = (i * TAU) / 6;
      podMatrices.push(podPose(yaw(-theta, 2.02, 0.85 + Math.sin(theta * 2) * 0.32), theta, 0.92));
    }
    pods.mount(satellites, 'six ordered ceramic satellites', hull, podMatrices);
    root.add(satellites);
    movements.push((time) => {
      satellites.rotation.y = -time * 0.23;
    });
    tethers(root, kit, machinery(tier, clock, -2.4));
  } else {
    vanes(core, kit, hull);
    movements.push((time) => {
      core.rotation.y = time * 0.16;
    });
    const cage = new THREE.Group();
    cage.position.y = 0.65;
    const ringDefinitions: { radius: number; scale: Point; rotation: Point; y: number }[] = [
      { radius: 2.75, scale: [1, 1, 1], rotation: [Math.PI / 2, 0, 0], y: 0 },
      { radius: 2.48, scale: [1, 0.89, 1], rotation: [0, 0.3, 0], y: 0 },
      { radius: 2.48, scale: [1, 0.89, 1], rotation: [0, Math.PI / 2 + 0.3, 0], y: 0 },
      { radius: 1.45, scale: [1, 1, 1], rotation: [Math.PI / 2, 0, 0], y: 1.77 },
      { radius: 1.72, scale: [1, 1, 1], rotation: [Math.PI / 2, 0, 0], y: -1.62 },
    ];
    ringDefinitions.forEach(({ radius, scale, rotation, y }, index) => {
      const transform = new THREE.Matrix4().compose(
        new THREE.Vector3(0, y, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
      );
      race(cage, kit, hull, index, radius, transform);
    });
    trunnions(cage, kit, hull);
    root.add(cage);
    movements.push((time) => {
      cage.rotation.y = time * 0.13;
    });
    const constellation = new THREE.Group();
    constellation.position.y = 0.65;
    const links = new Assembly();
    const centers: THREE.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i * TAU) / 12;
      const lead = i % 3 === 0;
      const position = yaw(-angle, lead ? 3.47 : 3.15, Math.sin(angle * 2 + 0.4) * 0.66);
      centers.push(position);
      podMatrices.push(podPose(position, angle, lead ? 1.05 : 0.68));
    }
    for (let i = 0; i < centers.length - 1; i++) {
      if (i % 3 !== 2) links.axle(centers[i], centers[i + 1], 0.012, kit.steel, 5, 0.008, false);
    }
    pods.mount(constellation, 'four connected three-node constellations', hull, podMatrices);
    links.mount(constellation, 'constellation links', hull);
    root.add(constellation);
    movements.push((time) => {
      constellation.rotation.y = -time * 0.09;
      const orbit = 0.97 + 0.025 * Math.sin(time * 0.47);
      constellation.scale.set(orbit, 1, orbit);
    });

    moorings(root, kit, machinery(tier, clock, 1.8));
  }

  const data = flowPoints(tier);
  root.add(data.points);
  movements.push(data.update);

  function update(time: number, entryAge = Infinity) {
    const safeTime = Math.max(0, Number.isFinite(time) ? time : 0);
    const safeEntryAge = Number.isFinite(entryAge) ? Math.max(0, entryAge) : Infinity;
    clock.value = safeTime;
    movements.forEach((move) => move(safeTime, safeEntryAge));
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    // Instanced meshes have their own GPU buffers. Geometry and material
    // ownership can overlap across subassemblies, so release each once.
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    root.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        geometries.add(object.geometry);
        for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
  }
  update(0);
  return { root, update, dispose };
}
