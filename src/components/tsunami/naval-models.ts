import { brokenSpar, salvage, splitBoard } from './wreck-gear';
import { deckGear, wheelhouse, lamp } from './deck-gear';
import { addRig } from './running-rigging';
import * as THREE from 'three';
import {
  block,
  CRUISER,
  hullPoint,
  hullSection,
  hullSkin,
  NavalBatch,
  polygon,
  SLOOP,
  spar,
  surface,
  tube,
} from './naval-geometry';
import type { HullDimensions, Point } from './naval-geometry';
import { navalMaterials } from './naval-materials';
import type { NavalMaterials } from './naval-materials';
import { getNavalPose, getWaveHeight } from './wave-field';

export interface NavalModel {
  root: THREE.Group;
  update(time: number, intensity?: number): void;
  dispose(): void;
  flotation?: { deckSamples: Point[]; keelSamples: Point[] };
  floatDebris?: (ship: THREE.Group, time: number, intensity: number) => void;
}

type Animation = (time: number, intensity: number) => void;

function range(start: number, end: number, count: number) {
  return Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1));
}

function addFairHull(batch: NavalBatch, materials: NavalMaterials, dimensions: HullDimensions) {
  batch.add(materials.hull, hullSkin(dimensions));
  batch.add(materials.dark, hullSkin(dimensions, 0.032));
  const half = dimensions.length / 2;
  // A solid transom, stem, and gunwale cap close the construction at every edge.
  for (const z of [-half, half]) {
    const points = range(0, Math.PI, 15).map((angle) => hullPoint(z, angle, dimensions));
    batch.add(materials.wood, polygon(z < 0 ? points.reverse() : points));
  }
  for (const side of [-1, 1]) {
    const edge: Point[] = range(-half, half, 29).map((z) => {
      const section = hullSection(z, dimensions);
      return [side * section.width, section.sheer + 0.006, z];
    });
    batch.add(materials.trim, tube(edge, dimensions === SLOOP ? 0.024 : 0.037, 6));
    batch.add(
      materials.trim,
      surface(
        (u, v) => {
          const z = -half + u * dimensions.length;
          const section = hullSection(z, dimensions);
          return [side * Math.max(0, section.width - 0.037 * v), section.sheer, z];
        },
        28,
        1,
        side < 0,
      ),
    );
  }
}

function deckSurface(dimensions: HullDimensions, z0: number, z1: number, side = 0, innerWidth = 0) {
  return surface(
    (u, v) => {
      const z = z0 + (z1 - z0) * u;
      const { width, sheer } = hullSection(z, dimensions);
      const x =
        side === 0
          ? (v * 2 - 1) * Math.max(0, width - 0.022)
          : side * (innerWidth + v * Math.max(0, width - 0.022 - innerWidth));
      return [x, sheer - 0.022, z];
    },
    Math.max(3, Math.ceil((z1 - z0) * 10)),
    1,
    side >= 0,
  );
}

function createSloop(root: THREE.Group, materials: NavalMaterials, animations: Animation[]) {
  const batch = new NavalBatch();
  addFairHull(batch, materials, SLOOP);
  batch.add(
    materials.deck,
    deckSurface(SLOOP, -1.35, -1.035),
    deckSurface(SLOOP, 0.22, 1.35),
    deckSurface(SLOOP, -1.035, 0.22, -1, 0.285),
    deckSurface(SLOOP, -1.035, 0.22, 1, 0.285),
  );
  // Recessed cockpit has a proper sole, coamings, end walls and two simple seats.
  batch.add(materials.dark, block(0.55, 0.045, 1.22, [0, 0.063, -0.405]));
  for (const side of [-1, 1]) {
    batch.add(
      materials.wood,
      surface(
        (u, v) => {
          const z = -1.035 + u * 1.255;
          return [side * 0.285, THREE.MathUtils.lerp(0.08, hullSection(z).sheer - 0.016, v), z];
        },
        14,
        1,
        side > 0,
      ),
    );
    batch.add(
      materials.trim,
      tube(
        range(-1.035, 0.22, 15).map((z) => [side * 0.285, hullSection(z).sheer - 0.009, z]),
        0.014,
        5,
      ),
    );
  }
  batch.add(
    materials.wood,
    block(0.57, 0.22, 0.035, [0, 0.185, -1.035]),
    block(0.57, 0.19, 0.035, [0, 0.172, 0.22]),
    block(0.565, 0.045, 0.145, [0, 0.225, -0.79]),
    block(0.565, 0.045, 0.14, [0, 0.225, -0.19]),
  );
  batch.add(materials.dark, block(0.055, 0.16, 1.1, [0, -0.32, -0.04]));
  batch.add(
    materials.wood,
    block(0.047, 0.34, 0.23, [0, -0.09, -1.41]),
    spar([0, 0.12, -1.41], [0, 0.38, -1.35], 0.021),
    spar([0, 0.36, -1.35], [0, 0.365, -0.86], 0.016, 0.012),
  );
  deckGear(batch, materials, SLOOP);
  addRig(root, batch, materials, false, animations);
  // Faceted glass, a dark cage and a peaked cap retain one small amber focus.
  const lantern: Point = [-0.23, 0.4, -1.1];
  const [lanternX, lanternY, lanternZ] = lantern;
  batch.add(
    materials.lamp,
    spar([lanternX, lanternY - 0.035, lanternZ], [lanternX, lanternY + 0.037, lanternZ], 0.031, 0.029, 6),
  );
  batch.add(
    materials.dark,
    spar([lanternX, lanternY - 0.054, lanternZ], [lanternX, lanternY - 0.033, lanternZ], 0.043, 0.039, 6),
    spar([lanternX, lanternY + 0.033, lanternZ], [lanternX, lanternY + 0.072, lanternZ], 0.043, 0.012, 6),
    tube(
      [
        [-0.243, 0.465, -1.1],
        [-0.242, 0.49, -1.1],
        [-0.218, 0.49, -1.1],
        [-0.217, 0.465, -1.1],
      ],
      0.004,
      4,
    ),
  );
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const x = lanternX + Math.cos(angle) * 0.032;
    const z = lanternZ + Math.sin(angle) * 0.032;
    batch.add(materials.dark, spar([x, lanternY - 0.036, z], [x, lanternY + 0.038, z], 0.0038, 0.0038, 4));
  }
  root.add(batch.build('continuous-sloop-construction'));
  const deckSamples: Point[] = [];
  for (const z of [-1.35, -1.05, -0.65, -0.2, 0.22, 0.65, 1.0, 1.3]) {
    const section = hullSection(z);
    deckSamples.push([-section.width, section.sheer, z], [section.width, section.sheer, z]);
  }
  deckSamples.push([0, hullSection(-1.3).sheer - 0.022, -1.3], [0, hullSection(1.3).sheer - 0.022, 1.3]);
  return {
    deckSamples,
    keelSamples: [
      [0, -0.4, -0.59],
      [0, -0.4, -0.04],
      [0, -0.4, 0.51],
    ] as Point[],
  };
}

function createWreck(root: THREE.Group, materials: NavalMaterials, animations: Animation[]) {
  const batch = new NavalBatch();
  const exposedAssembly = new THREE.Group();
  exposedAssembly.name = 'capsized-broken-hull-quarter';
  exposedAssembly.position.y = 0.15;
  exposedAssembly.rotation.z = -0.66;
  root.add(exposedAssembly);
  // A recognisable broken hull quarter, with an irregular fracture rim and thickness.
  const wreckPoint = (u: number, v: number, inset = 0): Point => {
    const angle = 0.13 + v * 2.22;
    const fracturedStart = -0.77 + Math.sin(v * 39) * 0.062 + Math.sin(v * 17) * 0.04;
    const splinter = 0.065 * Math.sin(v * 61.3) + 0.052 * Math.sin(v * 151.7) - 0.102 * Math.sin(v * 21.5);
    const z = THREE.MathUtils.lerp(fracturedStart, 0.917, u) + splinter * Math.pow(u, 4);
    const p = hullPoint(z, angle, { ...SLOOP, width: 1.0 }, inset);
    p[1] -= 0.08;
    return p;
  };
  batch.add(
    materials.wreck,
    surface((u, v) => wreckPoint(u, v), 24, 88),
  );
  batch.add(
    materials.dark,
    surface((u, v) => wreckPoint(u, v, 0.055), 24, 88, true),
  );
  // Close every exposed fracture, preserving the thickness of the planking.
  for (const end of [0, 1]) {
    batch.add(
      materials.end,
      surface((u, v) => wreckPoint(end, v, 0.055 * u), 1, 88, end === 0),
    );
    batch.add(
      materials.trim,
      surface((u, v) => wreckPoint(u, end, 0.055 * v), 24, 1, end === 0),
    );
    for (let i = 0; i < 19; i++) {
      const v = (i + 0.5) / 19;
      const a = wreckPoint(end, v, 0.013),
        p = wreckPoint(end, v, 0.024);
      p[2] += (end === 0 ? -1 : 1) * (0.07 + 0.061 * Math.sin(i * 2.45));
      p[0] += 0.023 * Math.sin(i * 1.77);
      p[1] += 0.027 * Math.cos(i * 1.44);
      batch.add(i % 4 === 0 ? materials.wood : materials.end, spar(a, p, 0.011 + 0.006 * Math.cos(i), 0.0007, 4));
    }
  }
  // Follow the hull curvature to make the surviving outside planks read at distance.
  for (const [index, strake] of [0.15, 0.31, 0.49, 0.68, 0.85].entries()) {
    // Along the torn edge the outer skin has pulled lengthwise, revealing
    // short wedge-shaped faces where individual planks split.
    const split = [0.115, 0.075, 0.16, 0.098, 0.065][index];
    batch.add(
      materials.end,
      surface(
        (u, v) =>
          wreckPoint(
            0.003 + u * split * (0.34 + 0.66 * (1 - v)),
            strake + (v - 0.5) * (0.058 - u * 0.038),
            -0.004,
          ),
        6,
        3,
      ),
    );
  }
  // Broad surviving inner planks give the quarter a continuous timber mass.
  // The darker backing remains visible between them and at the fracture.
  for (const [index, angle] of [0.22, 0.64, 1.06, 1.48].entries()) {
    batch.add(
      materials.wood,
      surface(
        (u, v) => {
          const profile = angle + v * 0.38;
          const start = -0.71 + Math.sin(v * 17 + index * 3) * 0.03;
          const p = hullPoint(
            THREE.MathUtils.lerp(start, 0.91 - index * 0.025, u),
            profile,
            { ...SLOOP, width: 1.0 },
            0.061,
          );
          p[1] -= 0.08;
          return p;
        },
        16,
        2,
        true,
      ),
    );
  }
  // Broken frame lengths vary with the fracture instead of repeating a cage.
  for (const [z, endAngle] of [
    [-0.56, 2.05],
    [-0.16, 2.38],
    [0.28, 2.17],
    [0.67, 1.92],
  ]) {
    const points = range(0.23, endAngle, 11).map((angle) => {
      const p = hullPoint(z, angle, { ...SLOOP, width: 1.0 }, 0.075);
      p[1] -= 0.055;
      return p;
    });
    batch.add(materials.trim, tube(points, 0.039, 6));
    const end = new THREE.Vector3(...points[points.length - 1]);
    const previous = new THREE.Vector3(...points[points.length - 2]);
    const cut = end.clone().addScaledVector(end.clone().sub(previous).normalize(), 0.022).toArray();
    batch.add(materials.end, spar(end.toArray(), cut, 0.04, 0.029, 5));
  }
  batch.add(
    materials.trim,
    tube(
      range(-0.71, 0.91, 17).map((z) => {
        const p = hullPoint(z, 0.13, { ...SLOOP, width: 1.0 });
        p[1] -= 0.06;
        return p;
      }),
      0.033,
      5,
    ),
  );
  splitBoard(batch, materials, materials.wood, [-0.26, 0.15, -0.11], 1.07, 0.18, 0.045, 17);
  splitBoard(batch, materials, materials.wood, [-0.08, 0.145, 0.1], 0.8, 0.16, 0.045, 29);
  splitBoard(batch, materials, materials.dark, [0, -0.2, -0.1], 2.05, 0.17, 0.1, 2);
  salvage(batch, materials);
  // One caged emergency lamp remains clipped to the broken boom. Its
  // suspension cancels the roll of the wreck and trails the changing heel.
  const hanger = new NavalBatch();
  const anchor = new THREE.Vector3(...brokenSpar(0.215))
    .applyEuler(exposedAssembly.rotation)
    .add(exposedAssembly.position);
  const bracket = anchor.clone().add(new THREE.Vector3(0.095, 0.04, 0.185));
  hanger.add(materials.hardware, spar([-0.095, -0.04, -0.185], [0, 0, 0], 0.0085));
  const bent = hanger.build('bent-lamp-davit');
  bent.position.copy(bracket);
  root.add(bent);
  const beacon = new NavalBatch();
  beacon.add(materials.rope, spar([0, 0, 0], [0, -0.102, 0], 0.005));
  lamp(beacon, materials, [0, -0.269, 0], 1.02);
  const lampRig = beacon.build('suspended-wreck-light');
  lampRig.position.copy(bracket);
  root.add(lampRig);
  const lampAngles = new THREE.Euler();
  animations.push((time, intensity) => {
    const pose = getNavalPose(1, time - 0.21, intensity);
    lampRig.quaternion.setFromEuler(lampAngles.set(pose.x, 0, pose.z, 'YXZ')).invert();
    lampRig.rotateZ(0.061 * Math.sin(time * 3.19));
    lampRig.rotateX(0.052 * Math.sin(time * 2.91 + 0.62));
  });
  batch.add(
    materials.rope,
    tube(
      [
        [-0.2, 0.04, 0.42],
        [-0.42, -0.04, 0.17],
        [-0.65, 0.06, -0.31],
      ],
      0.011,
      5,
    ),
  );
  // Gravity is expressed in the rolled quarter's local coordinates. Local -Y
  // alone would make this remnant lie flat after the broken hull's roll.
  const gravity: Point = [Math.sin(0.66), -Math.cos(0.66), 0];
  const across: Point = [-Math.cos(0.66), -Math.sin(0.66), 0];
  const clothPoint = (u: number, v: number, time: number): Point => {
    const pole = brokenSpar(0.178 + u * 0.672);
    const span = Math.pow(Math.sin(u * Math.PI), 0.85);
    const tear =
      0.034 * Math.sin(117 * u) +
      0.018 * Math.sin(271 * u) -
      0.23 * Math.pow(Math.max(0, Math.cos(21 * u + 1.1)), 32);
    const edge = 0.074 + span * (0.39 + tear) + Math.sin(u * 23) * 0.026;
    const fold =
      (Math.sin(u * Math.PI * 2.4 + v * 0.6) + 0.36 * Math.sin(u * Math.PI * 7.3 + v * 2.2)) *
      Math.sin(v * Math.PI * 0.5) *
      span;
    const reach = edge * v + Math.sin(v * Math.PI) * Math.sin(u * Math.PI * 2 + 0.7) * 0.055;
    const sag = Math.pow(v, 0.86) * (0.07 + span * (0.414 + tear)) + Math.sin(v * Math.PI) * 0.03;
    const wind = Math.sin(time * 1.65 + u * 3.2) * 0.026 * v * span;
    return [
      pole[0] + across[0] * reach + gravity[0] * sag,
      pole[1] + across[1] * reach + gravity[1] * sag + wind,
      pole[2] + fold * 0.105,
    ];
  };
  const cloth = surface((u, v) => clothPoint(u, v, 0), 88, 13);
  const tornCanvas = materials.torn;
  const clothMesh = new THREE.Mesh(cloth, tornCanvas);
  clothMesh.name = 'tethered-torn-canvas';
  exposedAssembly.add(clothMesh);
  const seamMaterial = tornCanvas.clone();
  seamMaterial.name = 'torn-canvas-panel-reinforcement';
  seamMaterial.color.multiplyScalar(0.77);
  const seamPoint = (u: number, v: number, time: number): Point => {
    const p = clothPoint(u, 0.39 + (v - 0.5) * 0.018, time);
    p[1] += 0.0015;
    return p;
  };
  const seam = surface((u, v) => seamPoint(u, v, 0), 88, 1);
  const seamMesh = new THREE.Mesh(seam, seamMaterial);
  seamMesh.name = 'surviving-sail-panel-seam';
  exposedAssembly.add(seamMesh);
  batch.add(tornCanvas, spar(clothPoint(0, 0, 0), clothPoint(1, 0, 0), 0.0035, 0.003, 5));
  const positions = cloth.getAttribute('position') as THREE.BufferAttribute;
  const uv = cloth.getAttribute('uv') as THREE.BufferAttribute;
  const seamPositions = seam.getAttribute('position') as THREE.BufferAttribute;
  const seamUv = seam.getAttribute('uv') as THREE.BufferAttribute;
  animations.push((time) => {
    for (let i = 0; i < positions.count; i++) {
      positions.setXYZ(i, ...clothPoint(uv.getX(i), uv.getY(i), time));
    }
    positions.needsUpdate = true;
    cloth.computeVertexNormals();
    for (let i = 0; i < seamPositions.count; i++)
      seamPositions.setXYZ(i, ...seamPoint(seamUv.getX(i), seamUv.getY(i), time));
    seamPositions.needsUpdate = true;
    seam.computeVertexNormals();
  });
  exposedAssembly.add(batch.build('broken-hull-and-exposed-frames'));
  const debris: Array<{ position: Point; length: number; width: number; angle: number }> = [
    { position: [0.72, 0.035, -0.23], length: 1.22, width: 0.23, angle: -0.62 },
    { position: [-0.68, -0.035, -0.88], length: 0.69, width: 0.14, angle: 0.59 },
    { position: [0.7, -0.1, 0.73], length: 0.5, width: 0.17, angle: -0.95 },
  ];
  const looseTimbers = debris.map((fragment, index) => {
    const fragmentBatch = new NavalBatch();
    splitBoard(
      fragmentBatch,
      materials,
      index === 0 ? materials.wood : materials.trim,
      [0, 0, 0],
      fragment.length,
      fragment.width,
      0.062,
      index + 9,
    );
    if (index === 0) {
      // Part of a torn-out hinge and the last two fastening studs.
      fragmentBatch.add(
        materials.hardware,
        block(0.137, 0.009, 0.049, [0.018, 0.031, 0.195], 0.002),
        spar([0.083, 0.041, 0.167], [0.083, 0.041, 0.215], 0.009, 0.009, 6),
      );
      for (const x of [-0.026, 0.05])
        fragmentBatch.add(materials.dark, spar([x, 0.035, 0.197], [x, 0.04, 0.197], 0.007, 0.007, 6));
    }
    const group = fragmentBatch.build(`lagging-wreck-fragment-${index}`);
    root.add(group);
    animations.push((time) => {
      group.position.set(
        fragment.position[0] + Math.sin(time * 0.27 + index * 2) * 0.035,
        fragment.position[1] + Math.sin(time * (0.72 - index * 0.09) + index * 1.8) * 0.045,
        fragment.position[2],
      );
      group.rotation.set(
        Math.sin(time * 0.44 + index) * 0.07,
        fragment.angle + Math.sin(time * 0.19 + index) * 0.03,
        Math.sin(time * 0.58 + index * 2.1) * 0.09,
      );
    });
    return group;
  });

  const point = new THREE.Vector3();
  const up = new THREE.Vector3();
  const origin = new THREE.Vector3(),
    forward = new THREE.Vector3(),
    cross = new THREE.Vector3();
  const normal = new THREE.Vector3(),
    basis = new THREE.Matrix4(),
    inverse = new THREE.Quaternion();
  return (ship: THREE.Group, time: number, intensity: number) => {
    const scale = ship.scale.y;
    up.set(0, 1, 0).applyQuaternion(ship.quaternion);
    inverse.copy(ship.quaternion).invert();
    looseTimbers.forEach((timber, index) => {
      // Keep the splinters on their local swells even when the main wreck lags.
      point.copy(timber.position).setY(0).multiplyScalar(scale).applyQuaternion(ship.quaternion);
      // Local vertical is tilted. Three projections recover the water intercept
      // without throwing away the parent hull's lag and roll.
      const trim = -0.021 - index * 0.003 + 0.007 * Math.sin(1.18 * time + index);
      let lift = 0;
      for (let i = 0; i < 3; i++) {
        origin.copy(point).addScaledVector(up, lift);
        const water = getWaveHeight(origin.x, origin.z, time, intensity);
        lift = (water + trim - ship.position.y - point.y) / up.y;
      }
      timber.position.y = lift / scale;
      const yaw = ship.rotation.y + debris[index].angle + Math.sin(time * 0.19 + index) * 0.03;
      forward.set(Math.sin(yaw), 0, Math.cos(yaw));
      cross.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const slope = (axis: THREE.Vector3, r: number) => {
        const dx = axis.x * r,
          dz = axis.z * r;
        return (
          (getWaveHeight(origin.x + dx, origin.z + dz, time, intensity) -
            getWaveHeight(origin.x - dx, origin.z - dz, time, intensity)) /
          (2 * r)
        );
      };
      const f = debris[index];
      forward.y = slope(forward, f.length * scale * 0.39);
      cross.y = slope(cross, f.width * scale * 0.36) + Math.sin(time * 0.89 + index * 2.1) * 0.032;
      forward.normalize();
      normal.crossVectors(forward, cross).normalize();
      cross.crossVectors(normal, forward);
      timber.quaternion.setFromRotationMatrix(basis.makeBasis(cross, normal, forward)).premultiply(inverse);
    });
  };
}

function cruiserCabin(batch: NavalBatch, materials: NavalMaterials) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.47, 0.55);
  shape.lineTo(0.47, 0.55);
  shape.lineTo(0.37, 0.99);
  shape.quadraticCurveTo(0.35, 1.09, 0.27, 1.1);
  shape.lineTo(-0.27, 1.1);
  shape.quadraticCurveTo(-0.35, 1.09, -0.37, 0.99);
  shape.closePath();
  const cabin = new THREE.ExtrudeGeometry(shape, {
    depth: 0.79,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 3,
  });
  cabin.translate(0, 0, -1.91);
  batch.add(materials.frame, cabin, block(0.928, 0.147, 0.84, [0, 0.526, -1.507], 0.015));
  // A framed timber kick panel keeps the upgraded wheelhouse connected to its hull.
  batch.add(materials.wood, block(0.66, 0.18, 0.04, [0, 0.745, -1.082], 0.008));
  for (const y of [0.714, 0.77])
    batch.add(materials.dark, spar([-0.3, y, -1.059], [0.3, y, -1.059], 0.0025, 0.0025, 4));
  batch.add(
    materials.glass,
    polygon([
      [0.355, 0.86, -1.087],
      [0.26, 1.055, -1.087],
      [-0.26, 1.055, -1.087],
      [-0.355, 0.86, -1.087],
    ]),
  );
  batch.add(
    materials.chrome,
    spar([0, 0.85, -1.071], [0, 1.075, -1.075], 0.012, 0.012, 5),
    spar([-0.355, 0.86, -1.072], [-0.26, 1.055, -1.076], 0.011, 0.011, 4),
    spar([0.355, 0.86, -1.072], [0.26, 1.055, -1.076], 0.011, 0.011, 4),
    spar([-0.355, 0.851, -1.073], [0.355, 0.851, -1.073], 0.014, 0.014, 4),
  );
  batch.add(materials.frame, block(0.7, 0.04, 0.85, [0, 1.12, -1.51], 0.015));
  batch.add(materials.chrome, spar([-0.34, 1.133, -1.075], [0.34, 1.133, -1.075], 0.012, 0.012, 4));
}

function createRadar(root: THREE.Group, materials: NavalMaterials, animations: Animation[]) {
  const radar = new NavalBatch();
  radar.add(
    materials.chrome,
    spar([0, -0.016, 0], [0, 0.021, 0], 0.082, 0.061, 12),
    spar([0, 0, 0], [0, 0.25, 0], 0.04, 0.028, 7),
    spar([0, 0.25, -0.066], [0, 0.25, 0], 0.046, 0.084, 10),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    radar.add(
      materials.frame,
      tube(
        range(0.036, 0.244, 6).map((r) => [r * Math.cos(a), 0.25 + r * Math.sin(a), r * r * 1.35 - 0.014]),
        0.006,
        4,
      ),
    );
  }
  // Shallow parabolic scanner with a solid rim and a visible feed arm.
  radar.add(
    materials.chrome,
    surface(
      (u, v) => {
        const angle = u * Math.PI * 2;
        const radius = v * 0.245;
        return [Math.cos(angle) * radius, 0.25 + Math.sin(angle) * radius, radius * radius * 1.35];
      },
      20,
      4,
    ),
  );
  radar.add(
    materials.chrome,
    surface(
      (u, v) => {
        const angle = u * Math.PI * 2;
        const radius = v * 0.245;
        return [Math.cos(angle) * radius, 0.25 + Math.sin(angle) * radius, radius * radius * 1.35 - 0.012];
      },
      20,
      4,
      true,
    ),
  );
  radar.add(
    materials.chrome,
    tube(
      range(0, Math.PI * 2, 25).map((angle) => [Math.cos(angle) * 0.245, 0.25 + Math.sin(angle) * 0.245, 0.081]),
      0.014,
      5,
    ),
    spar([0, 0.008, 0.08], [0, 0.25, 0.24], 0.008, 0.006, 5),
    spar([0.212, 0.37, 0.08], [0, 0.25, 0.24], 0.006, 0.004, 5),
    spar([-0.212, 0.37, 0.08], [0, 0.25, 0.24], 0.006, 0.004, 5),
  );
  radar.add(materials.energy, block(0.065, 0.035, 0.035, [0, 0.25, 0.245], 0.004));
  const group = radar.build('mechanical-radar-scan');
  group.position.set(0, 1.15, -1.5);
  root.add(group);
  animations.push((time) => {
    group.rotation.y = time * 0.7;
  });
}

function createDrones(root: THREE.Group, materials: NavalMaterials, animations: Animation[]) {
  const batch = new NavalBatch();
  // Each drone has a flattened fuselage, four short arms and enclosed rotor hoops.
  const body = block(0.116, 0.065, 0.27, [0, 0, 0], 0.014);
  batch.add(materials.frame, body);
  for (const x of [-0.136, 0.136]) {
    batch.add(
      materials.frame,
      tube(
        [
          [x * 0.25, -0.023, -0.064],
          [x * 0.39, -0.067, -0.069],
          [x * 0.39, -0.067, 0.055],
          [x * 0.25, -0.023, 0.06],
        ],
        0.005,
        4,
      ),
    );
    for (const z of [-0.092, 0.092]) {
      batch.add(materials.chrome, spar([0, 0, 0], [x, 0, z], 0.012, 0.009, 5));
      batch.add(materials.frame, spar([x, -0.012, z], [x, 0.034, z], 0.016, 0.011, 8));
      for (const dz of [-0.07, 0.07]) batch.add(materials.chrome, spar([x, 0, z], [x, 0.009, z + dz], 0.004));
      const hoop = new THREE.TorusGeometry(0.071, 0.007, 4, 14);
      hoop.rotateX(Math.PI / 2);
      hoop.translate(x, 0.009, z);
      batch.add(materials.chrome, hoop);
    }
  }
  batch.add(materials.energy, block(0.065, 0.016, 0.018, [0, -0.009, 0.141], 0.003));
  batch.add(
    materials.frame,
    block(0.065, 0.028, 0.12, [0, 0.031, -0.018], 0.005),
    new THREE.SphereGeometry(0.029, 8, 5).translate(0, -0.032, 0.092),
  );
  batch.add(materials.energy, spar([0, -0.035, 0.106], [0, -0.035, 0.122], 0.009));
  const template = batch.build('navigation-drone');
  // Four rotors in a single moving buffer shared across the three drones.
  const rotors = new NavalBatch();
  for (const x of [-0.136, 0.136])
    for (const z of [-0.092, 0.092]) {
      rotors.add(materials.frame, new THREE.BoxGeometry(0.122, 0.003, 0.01).translate(x, 0.027, z));
    }
  const rotorMesh = rotors.build('counter-rotating blade pairs').children[0] as THREE.Mesh;
  template.add(rotorMesh);
  const bladePositions = rotorMesh.geometry.getAttribute('position');
  const bladeNormals = rotorMesh.geometry.getAttribute('normal');
  const rest = bladePositions.clone(),
    axes = bladeNormals.clone();
  animations.push((time) => {
    for (let blade = 0; blade < 4; blade++) {
      const x = blade < 2 ? -0.136 : 0.136,
        z = blade % 2 ? 0.092 : -0.092;
      const angle = time * 107 * Math.sign(x * z) + blade * 1.9;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      for (let i = (blade * rest.count) / 4; i < ((blade + 1) * rest.count) / 4; i++) {
        const dx = rest.getX(i) - x,
          dz = rest.getZ(i) - z;
        bladePositions.setXYZ(i, x + c * dx + s * dz, rest.getY(i), z - s * dx + c * dz);
        bladeNormals.setXYZ(
          i,
          c * axes.getX(i) + s * axes.getZ(i),
          axes.getY(i),
          -s * axes.getX(i) + c * axes.getZ(i),
        );
      }
    }
    bladePositions.needsUpdate = bladeNormals.needsUpdate = true;
  });
  for (let index = 0; index < 3; index++) {
    const drone = template.clone();
    drone.name = `survey-drone-${index + 1}`;
    root.add(drone);
    const leveled = new THREE.Quaternion(),
      heading = new THREE.Quaternion();
    const euler = new THREE.Euler(),
      up = new THREE.Vector3(0, 1, 0);
    animations.push((time, intensity) => {
      // An airborne craft banks into its turn. Compensate for the parent
      // ship's roll and pitch, following just the slower part of its heave.
      const pose = getNavalPose(3, time, intensity);
      leveled
        .setFromEuler(euler.set(pose.x, pose.y, pose.z, 'YXZ'))
        .invert()
        .multiply(heading.setFromAxisAngle(up, pose.y));
      const angle = time * 0.193 + (index * Math.PI * 2) / 3 - 0.58;
      const lagged = getWaveHeight(0, 0, time - 0.41, intensity);
      const drift = Math.sin(time * 0.69 + index * 1.87) * 0.11;
      const height = 2.084 + index * 0.37 + drift + (0.63 * lagged - 0.91 * (pose.height - 0.18)) / 1.8;
      drone.position
        .set(Math.cos(angle) * (1.799 + index * 0.087), height, Math.sin(angle) * 2.18)
        .applyQuaternion(leveled);
      drone.rotation.set(0.053 + 0.021 * Math.sin(angle * 1.4), -angle, -0.037 * Math.cos(angle), 'YXZ');
      drone.quaternion.premultiply(leveled);
    });
  }
}

function createCruiser(root: THREE.Group, materials: NavalMaterials, animations: Animation[]) {
  const batch = new NavalBatch();
  addFairHull(batch, materials, CRUISER);
  batch.add(materials.deck, deckSurface(CRUISER, -2.2, 2.2));
  // Separate structural plates conform to the fair hull and leave its timber lineage exposed.
  for (const side of [-1, 1]) {
    for (const [z0, z1] of [
      [-1.96, -1.13],
      [-1.08, -0.21],
      [-0.16, 0.73],
      [0.78, 1.59],
    ]) {
      const platePoint = (u: number, v: number, inset = -0.018) => {
        const angle = side < 0 ? 0.27 + v * 0.54 : Math.PI - 0.27 - v * 0.54;
        const corner = 0.035 * Math.pow(Math.abs(v * 2 - 1), 5);
        return hullPoint(THREE.MathUtils.lerp(z0 + corner, z1 - corner, u), angle, CRUISER, inset);
      };
      const plate = surface(platePoint, 10, 6, side > 0);
      for (const edge of [0, 1]) {
        batch.add(
          materials.frame,
          surface((u, v) => platePoint(u, edge, -0.018 + v * 0.026), 10, 1, (edge === 0) === side > 0),
          surface((u, v) => platePoint(edge, v, -0.018 + u * 0.026), 1, 6, (edge === 0) === side > 0),
        );
      }
      for (const u of [0.09, 0.91])
        for (const v of [0.095, 0.9]) {
          batch.add(materials.hardware, spar(platePoint(u, v, -0.017), platePoint(u, v, -0.026), 0.014, 0.011, 6));
        }
      const uv = plate.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 2);
      batch.add(materials.chrome, plate);
      const line = range(z0 + 0.035, z1 - 0.035, 6).map((z) =>
        hullPoint(z, side < 0 ? 0.36 : Math.PI - 0.36, CRUISER, -0.022),
      );
      batch.add(materials.energy, tube(line, 0.006, 4));
    }
    const rail: Point[] = range(-1.8, 1.65, 24).map((z) => {
      const section = hullSection(z, CRUISER);
      return [side * (section.width - 0.025), section.sheer + 0.18, z];
    });
    batch.add(materials.chrome, tube(rail, 0.013, 5));
    batch.add(
      materials.hardware,
      tube(
        rail.map(([x, y, z]) => [x, y - 0.088, z]),
        0.004,
        5,
      ),
    );
    for (const z of [-1.8, -0.94, 0, 0.83, 1.65]) {
      const section = hullSection(z, CRUISER);
      batch.add(
        materials.frame,
        spar(
          [side * (section.width - 0.025), section.sheer, z],
          [side * (section.width - 0.025), section.sheer + 0.18, z],
          0.012,
          0.01,
          5,
        ),
      );
    }
  }
  cruiserCabin(batch, materials);
  deckGear(batch, materials, CRUISER);
  wheelhouse(batch, materials);
  addRig(root, batch, materials, true, animations);
  // Small embedded navigation nodes, with their light separated from structural metal.
  for (const side of [-1, 1]) {
    const p: Point = [side * 0.49, hullSection(1.18, CRUISER).sheer + 0.017, 1.18];
    batch.add(materials.frame, block(0.1, 0.085, 0.13, p, 0.01));
    batch.add(materials.lamp, block(0.065, 0.028, 0.08, [p[0], p[1] + 0.044, p[2]], 0.005));
  }
  root.add(batch.build('adaptive-cruiser-construction'));
  createRadar(root, materials, animations);
  createDrones(root, materials, animations);
}

/** Model-local units only. The scene owns heading, flotation, weather and water contact. */
export function createNavalModel(tier: 1 | 2 | 3): NavalModel {
  const root = new THREE.Group();
  root.name = ['wreckage-hero', 'unprotected-sloop-hero', 'hybrid-cruiser-hero'][tier - 1];
  const weather = { time: { value: 0 }, intensity: { value: 1 } };
  const materials = navalMaterials(tier, weather);
  const animations: Animation[] = [];
  let flotation: NavalModel['flotation'];
  const floatDebris = tier === 1 ? createWreck(root, materials, animations) : undefined;
  if (tier === 2) flotation = createSloop(root, materials, animations);
  if (tier === 3) createCruiser(root, materials, animations);
  const update = (time: number, intensity = 1) => {
    weather.time.value = time;
    weather.intensity.value = intensity;
    for (const animate of animations) animate(time, intensity);
  };
  update(0);
  return {
    root,
    update,
    flotation,
    floatDebris,
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>();
      const ownedMaterials = new Set<THREE.Material>(Object.values(materials));
      const textures = new Set<THREE.Texture>();
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) =>
          ownedMaterials.add(material),
        );
      });
      ownedMaterials.forEach((material) => {
        const standard = material as THREE.MeshStandardMaterial;
        for (const texture of [standard.map, standard.normalMap, standard.roughnessMap]) {
          if (texture) textures.add(texture);
        }
        material.dispose();
      });
      geometries.forEach((geometry) => geometry.dispose());
      textures.forEach((texture) => texture.dispose());
    },
  };
}
