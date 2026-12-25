import * as THREE from 'three';
import { Assembly, TAU, vector, radial, rotate, yaw } from './cosmic-hardware';
import type { Finish, Kit } from './cosmic-hardware';

type Material = THREE.MeshStandardMaterial;
type Vector = THREE.Vector3;
const RAIL = 'machined gyro rail with service collars and inset channels';
const CAGE = 'five indexed cage rings with inset channels';

/** Bearings are machined in angular sectors. All panels have two faces and
 * all intermediate bearings clear the adjacent rotating sweeps. */
export function race(
  parent: THREE.Group,
  kit: Kit,
  hardware: Material,
  index: number,
  radius: number,
  transform?: THREE.Matrix4,
) {
  const { tier } = kit;
  const main = tier === 4 ? index !== 1 : index === 0 || index === 3;
  const brass = tier === 4 ? !main : main;
  const segmentCount = tier === 4 ? 10 : index === 0 ? 20 : 12;
  const angle = TAU / segmentCount;
  const segment = new Assembly();
  const width = (main ? 0.089 : 0.078) * (tier === 5 ? 1.08 : 1);
  const depth = 0.054;
  const body = brass ? kit.aged : kit.iron;
  const rim = brass ? kit.brass : kit.steel;
  const lip = brass ? kit.edge : kit.alloy;
  const skin = brass ? kit.brass : main ? kit.ceramic : kit.iron;
  const segmentSteps = Math.max(5, Math.ceil(84 / segmentCount));
  const start = -angle / 2,
    end = angle / 2;
  const inner = radius - width,
    outer = radius + width;
  const cut = 0.018;
  segment.turn(
    [
      [inner, -depth + cut, rim],
      [inner + cut, -depth, body],
      [outer - cut, -depth, rim],
      [outer, -depth + cut, body],
      [outer, depth - cut, rim],
      [outer - cut, depth, body],
      [inner + cut, depth, rim],
      [inner, depth - cut, body],
    ],
    start,
    end,
    segmentSteps,
  );
  const gap = 0.045 / radius;
  const light = tier === 4 && brass ? kit.amber : kit.lamp;
  for (const side of [-1, 1]) {
    const face = side * (depth + 0.0008);
    const rake = 0.024;
    const top = width - cut;
    const plateWidth = top * 0.68;
    const offset = 0.012;
    segment.panel(
      radius + offset,
      plateWidth,
      face,
      start + gap,
      end - gap,
      segmentSteps,
      0.008,
      skin,
      lip,
      1,
      rake,
    );
    const carrier = radius - top * 0.76;
    segment.panel(carrier, 0.01, face, start + gap, end - gap, segmentSteps, 0.002, kit.rubber, body);
    const slot = 0.74;
    const slotSteps = Math.max(2, Math.ceil(segmentSteps * slot));
    segment.panel(carrier, 0.0055, face + side * 0.002, start * slot, end * slot, slotSteps, 0.0017, light, rim);

    const clamp = rotate(0, 0, end);
    const foot = radial(end, radius, side * (depth + 0.007));
    segment.block(foot, width * 2 + 0.004, 0.07, 0.024, kit.iron, clamp);
    segment.stud(
      radial(end, radius, side * (depth + 0.014)),
      radial(end, radius, side * (depth + 0.03)),
      0.027,
      lip,
      6,
      0.023,
    );
    segment.block(radial(end, radius - 0.048, side * (depth + 0.022)), 0.017, 0.038, 0.01, light, clamp);
  }
  // Graphite fairing and three outer cooling fins.
  segment.block(radial(end, outer - 0.003, 0), 0.028, 0.052, depth * 2.5, kit.iron, rotate(0, 0, end));
  for (const t of [-0.048, 0, 0.048]) {
    segment.block(radial(t / radius, outer + 0.001, 0), 0.02, 0.028, 0.054, kit.steel, rotate(0, 0, t / radius));
  }
  const copies = Array.from({ length: segmentCount }, (_, j) => rotate(0, 0, j * angle));
  // Scaling the assembled race keeps the individual instance transforms
  // orthogonal. This matters for the inverse-transpose on the milled bevels.
  const rail = segment.mount(parent, tier === 4 ? RAIL : CAGE, hardware, copies);
  if (transform) transform.decompose(rail.position, rail.quaternion, rail.scale);

  // Opposed counterweights carry the actual slew drives. Axial thickness
  // allows different mechanical designs without fouling the next bearing.
  if (tier === 4 || index === 0) {
    const drive = new Assembly();
    const pivot = (z: number) => vector(radius, 0, z);
    const collarWidth = width * 1.8;
    const length = 0.322;
    drive.block(pivot(0), collarWidth, length, 0.157, kit.iron);
    for (const side of [-1, 1]) {
      const at = (z: number) => pivot(side * z);
      const pos = (x: number, y: number, z: number) => vector(radius + x, y, side * z);
      // A pair of faceted graphite heat sinks flank the running light.
      drive.block(at(0.089), 0.128, 0.267, 0.041, kit.steel);
      drive.block(at(0.115), 0.071, 0.236, 0.024, kit.dark);
      drive.block(at(0.128), 0.019, 0.19, 0.007, light);
      for (const sign of [-1, 1])
        for (const y of [-0.071, 0, 0.071]) {
          drive.block(pos(0.055 * sign, y, 0.118), 0.028, 0.031, 0.039, kit.alloy, rotate(0.22 * side, 0, 0));
        }
    }
    const n = tier === 4 ? 2 : 4;
    const stations = Array.from({ length: n }, (_, j) =>
      rotate(0, 0, end + Math.floor(segmentCount * 0.25) * index * angle + (j * TAU) / n),
    );
    const assembly = drive.mount(parent, 'opposed bearing drive and counterweight', hardware, stations);
    if (transform) transform.decompose(assembly.position, assembly.quaternion, assembly.scale);
  }
}

/** The triangular pressure ports meet at a sealed edge, exposing the rotating
 * inner optic through chamfered openings. The six bevels terminate at studs. */
export function pressureShell(parent: THREE.Group, kit: Kit, hardware: Material, lens: Material) {
  const r = kit.tier === 4 ? 0.69 : 0.56,
    axial = kit.tier === 4 ? 1.08 : 1.6;
  const ico = new THREE.IcosahedronGeometry(r, 0),
    positions = ico.attributes.position;
  const frame = new Assembly();
  const transforms: THREE.Matrix4[] = [];
  const shutters: THREE.Matrix4[] = [];
  const label =
    kit.tier === 4
      ? 'segmented ceramic core and dark machined bevels'
      : 'open celestial petals around a nested luminous kernel';
  const out = kit.tier === 4 ? kit.steel : kit.brass;
  const trim = kit.tier === 4 ? kit.alloy : kit.edge;
  for (let f = 0; f < positions.count; f += 3) {
    const [v, u, w] = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(positions, f + j));
    const center = v
      .clone()
      .add(u)
      .add(w)
      .multiplyScalar(1 / 3);
    const normal = center.clone().normalize(),
      x = v.clone().sub(center).normalize(),
      y = normal.clone().cross(x);
    const transform = new THREE.Matrix4().makeBasis(x, y, normal).setPosition(center);
    transforms.push(transform);
    // Tetrahedrally separated pressure gauges leave a continuous sweep of
    // exposed ports on every side, independent of the face index order.
    if (normal.x * normal.y * normal.z > 0.18) shutters.push(transform);
  }
  const radius =
    vector(0, 0, 0)
      .fromBufferAttribute(positions, 0)
      .distanceTo(vector(0, 0, 0).fromBufferAttribute(positions, 1)) / Math.sqrt(3);
  ico.dispose();
  function corner(index: number, scale: number, depth: number, round: number) {
    const a = Math.floor(index / 2);
    const b = index % 2 ? a + 1 : a - 1;
    return radial((a * TAU) / 3, radius * scale, depth).lerp(radial((b * TAU) / 3, radius * scale, depth), round);
  }
  const windowScale = 0.56;
  const layers: [scale: number, depth: number, round: number, finish: Finish][] = [
    [1, -0.042, 0, kit.dark],
    [1, 0, 0, kit.iron],
    [0.91, 0.013, 0.018, trim],
    [0.87, 0.022, 0.046, kit.iron],
    [windowScale + 0.098, 0.022, 0.075, kit.dark],
    [windowScale + 0.054, 0.014, 0.076, out],
    [windowScale + 0.028, 0.016, 0.082, trim],
    [windowScale, 0.008, 0.08, kit.iron],
    [windowScale, -0.038, 0.079, kit.dark],
  ];
  // A portion of each outer triangle is left visible as a recessed weld.
  for (let k = 0; k < layers.length - 1; k++) {
    const [r0, d0, c0, m] = layers[k],
      [r1, d1, c1] = layers[k + 1];
    for (let j = 0; j < 6; j++) {
      const a = corner(j, r0, d0, c0),
        b = corner((j + 1) % 6, r0, d0, c0),
        c = corner((j + 1) % 6, r1, d1, c1),
        d = corner(j, r1, d1, c1);
      frame.tri(a, b, c, m);
      frame.tri(a, c, d, m);
    }
  }
  const shutter = new Assembly();
  for (let j = 0; j < 3; j++) {
    const a = (j * TAU) / 3;
    const cap = radius * 0.733;
    frame.stud(radial(a, cap, 0.003), radial(a, cap, 0.033), 0.021, trim, 6, 0.0175);
    frame.stud(radial(a, cap, 0.032), radial(a, cap, 0.034), 0.01, kit.rubber, 5);
    const point = radial(a + Math.PI / 3, radius * (windowScale + 0.15) * 0.5, 0.024);
    frame.block(point, 0.014, 0.076, 0.008, kit.iron, rotate(0, 0, a + Math.PI / 3));
    frame.block(point.add(vector(0, 0, 0.004)), 0.006, 0.043, 0.005, kit.lamp, rotate(0, 0, a + Math.PI / 3));
    const plate = radial(a, radius * 0.74, -0.018),
      edge = radial(a + TAU / 3, radius * 0.74, -0.018);
    shutter.tri(plate, edge, vector(0, 0, -0.018), kit.iron);
  }
  const sensorRadius = radius * 0.166;
  shutter.stud(vector(0, 0, -0.022), vector(0, 0, 0.012), sensorRadius, kit.brass, 10, sensorRadius * 0.81);
  shutter.stud(vector(0, 0, 0.011), vector(0, 0, 0.018), sensorRadius * 0.61, kit.optic, 10);
  shutter.stud(vector(0, 0, 0.017), vector(0, 0, 0.02), sensorRadius * 0.33, kit.pin, 8);
  frame.mount(parent, label, hardware, transforms).scale.y = axial;
  shutter.mount(parent, 'closed service port with pressure gauge', hardware, shutters).scale.y = axial;
  const kernel = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), lens);
  kernel.scale.setScalar(r * 0.732);
  kernel.scale.y *= axial;
  kernel.name = 'immersed pressure chamber';
  parent.add(kernel);
}

/** Deck-like inspection ports and cable glands provide a common unit of scale
 * on the six scanning heads and the four three-node constellations. */
export function observationPod(kit: Kit) {
  const pod = new Assembly();
  const rim = kit.tier === 5 ? kit.brass : kit.steel;
  const outer = [
    [-0.032, -0.248],
    [0.032, -0.248],
    [0.126, -0.01],
    [0.089, 0.148],
    [0.022, 0.27],
    [-0.022, 0.27],
    [-0.089, 0.15],
    [-0.126, -0.01],
  ];
  const aperture = [
    [-0.047, -0.08],
    [0.047, -0.08],
    [0.052, 0.086],
    [0, 0.171],
    [-0.052, 0.086],
  ];
  pod.shell(outer, 0, 0.142, rim, 0.012, aperture);
  pod.axle(vector(0, -0.105, 0), vector(0, 0.16, 0), 0.025, kit.lamp, 7, 0.016, false);
  pod.stud(vector(0, -0.091, 0), vector(0, -0.026, 0), 0.043, kit.iron, 8, 0.032);
  for (const side of [-1, 1]) {
    const face = side * 0.073;
    pod.block(vector(0, -0.101, face), 0.185, 0.061, 0.046, kit.iron);
    pod.stud(
      vector(0, -0.104, face + side * 0.019),
      vector(0, -0.104, face + side * 0.031),
      0.037,
      kit.iron,
      8,
      0.03,
    );
    pod.stud(vector(0, -0.104, face + side * 0.031), vector(0, -0.104, face + side * 0.036), 0.022, kit.optic, 8);
    pod.block(vector(0, 0.188, face), 0.069, 0.018, 0.01, kit.lamp);
    pod.block(vector(0.089 * side, 0.015, 0), 0.098, 0.099, 0.168, kit.iron);
    pod.block(vector(0.12 * side, 0.019, 0), 0.046, 0.047, 0.096, kit.iron);
    pod.block(vector(0.143 * side, 0.019, 0), 0.009, 0.013, 0.04, kit.pin);
    for (const face of [-1, 1]) {
      pod.block(vector(0.087 * side, 0.024, 0.085 * face), 0.076, 0.019, 0.006, kit.iron);
      pod.block(vector(0.087 * side, 0.021, 0.089 * face), 0.047, 0.005, 0.004, kit.alloy);
      pod.stud(
        vector(0.089 * side, -0.012, 0.083 * face),
        vector(0.089 * side, -0.012, 0.089 * face),
        0.009,
        kit.dark,
        5,
      );
    }
    // Folded lateral radiation panels, small copper edge contacts.
    const fin = rotate(0, 0, side * 0.23);
    const finCenter = vector(0.119 * side, 0.127, 0);
    pod.block(finCenter, 0.059, 0.22, 0.114, kit.iron, fin);
    for (const strip of [-0.063, 0, 0.063]) {
      const at = vector(0.029 * side, strip, 0)
        .applyMatrix4(fin)
        .add(finCenter);
      pod.block(at, 0.016, 0.021, 0.117, kit.steel, fin);
    }
    pod.block(vector(0.084 * side, 0.201, 0), 0.046, 0.071, 0.096, kit.brass, fin);
    pod.block(vector(0.081 * side, 0.224, 0), 0.048, 0.018, 0.107, kit.lamp, fin);
    pod.stud(vector(0.084 * side, 0.223, 0), vector(0.074 * side, 0.345, 0), 0.009, kit.alloy, 5, 0.003);
  }
  return pod;
}

export function podPose(position: Vector, angle: number, scale: number) {
  const m = rotate(0.1, angle, -0.18).scale(vector(scale, scale, scale));
  return m.setPosition(position);
}

/** A continuous split bearing supporting the spindle at each pole. */
export function spindle(core: THREE.Group, kit: Kit, metal: Material) {
  const bearing = new Assembly();
  for (const side of [-1, 1]) {
    // The three axes do not share a pivot with the inner optic. Leave
    // a small positive radial clearance under the lower bearing.
    const base = side < 0 ? -0.535 : 0.635;
    const v = (n: number) => vector(0, base + side * n, 0);
    bearing.axle(v(-0.045), v(0.068), 0.169, kit.iron, 14, 0.221);
    bearing.axle(v(0.067), v(0.105), 0.23, kit.steel, 16, 0.206);
    bearing.axle(v(0.104), v(0.128), 0.18, kit.lamp, 16, 0.182, false);
    bearing.axle(v(0.127), v(0.188), 0.202, kit.brass, 16, 0.136);
    bearing.stud(v(0.187), v(0.205), 0.122, kit.dark, 14);
  }
  bearing.mount(core, 'twin thrust bearings', metal);
}

/** A fixed trunnion at each meridian transfers loads from the equatorial deck
 * to the inner framework. Counter-rotation happens outside this envelope. */
export function trunnions(parent: THREE.Group, kit: Kit, material: Material) {
  const housing = new Assembly();
  housing.axle(vector(2.45, 0, 0), vector(2.685, 0, 0), 0.094, kit.aged, 10, 0.073);
  housing.axle(vector(2.497, 0, 0), vector(2.535, 0, 0), 0.128, kit.steel, 10);
  housing.axle(vector(2.613, 0, 0), vector(2.663, 0, 0), 0.124, kit.brass, 10, 0.148);
  housing.block(vector(2.737, 0, 0), 0.218, 0.202, 0.223, kit.iron);
  housing.stud(vector(2.841, 0, 0), vector(2.886, 0, 0), 0.098, kit.alloy, 8, 0.076);
  housing.stud(vector(2.883, 0, 0), vector(2.894, 0, 0), 0.046, kit.amber, 8);
  for (const side of [-1, 1]) {
    housing.axle(vector(2.47, 0.223 * side, 0), vector(2.701, 0.072 * side, 0), 0.028, kit.steel, 6);
    housing.axle(vector(2.47, 0, 0.11 * side), vector(2.68, 0, 0.095 * side), 0.021, kit.alloy, 6);
  }
  const stations = Array.from({ length: 4 }, (_, i) => rotate(0, 0.3 + (i * TAU) / 4, 0));
  housing.mount(parent, 'equatorial trunnion housings', material, stations);

  // At both intersections the oblique meridian passes through a flanged
  // saddle. Keep the two thin anchor shafts within the fixed cage envelope.
  const joints = new Assembly();
  for (const [radius, height] of [
    [1.45, 1.77],
    [1.72, -1.62],
  ]) {
    const side = Math.sign(height);
    const at = (x: number, y: number, z: number) => vector(radius + x, height + side * y, z);
    joints.block(at(0, 0, 0), 0.218, 0.17, 0.194, kit.iron);
    joints.stud(at(0.09, 0, 0), at(0.154, 0, 0), 0.079, kit.steel, 10, 0.067);
    joints.stud(at(0.153, 0, 0), at(0.169, 0, 0), 0.047, kit.brass, 8, 0.041);
    joints.stud(at(0.168, 0, 0), at(0.174, 0, 0), 0.022, kit.lamp, 8);
    for (const z of [-1, 1]) {
      joints.block(at(0, 0, 0.09 * z), 0.183, 0.135, 0.059, kit.brass);
      joints.stud(at(0, 0, 0.11 * z), at(0, 0, 0.136 * z), 0.042, kit.steel, 6);
      joints.axle(at(0.144, -0.106, 0), at(-0.009, 0, 0.205 * z), 0.019, kit.alloy, 5);
    }
  }
  joints.mount(parent, 'meridian saddles and pin retainers', material, stations);
}

/** The axial crown is held by six paired yokes. The aperture lets the pressure
 * vessel show through, with a separate bronze oil line along each inner edge. */
export function vanes(core: THREE.Group, kit: Kit, material: Material) {
  const yoke = new Assembly();
  const outer = [
    [0.29, -0.06],
    [0.51, -0.024],
    [0.76, 0.21],
    [0.74, 0.66],
    [0.502, 1.13],
    [0.345, 1.625],
    [0.262, 1.625],
    [0.379, 0.568],
  ];
  const hole = [
    [0.403, 0.155],
    [0.529, 0.159],
    [0.631, 0.302],
    [0.636, 0.535],
    [0.57, 0.711],
    [0.434, 1.003],
    [0.442, 0.515],
  ];
  yoke.shell(outer, 0, 0.136, kit.iron, 0.014, hole);
  yoke.axle(vector(0.502, 0.086, -0.092), vector(0.502, 0.086, 0.092), 0.094, kit.brass, 10);
  yoke.axle(vector(0.502, 0.086, -0.097), vector(0.502, 0.086, 0.097), 0.051, kit.steel, 8);
  yoke.axle(vector(0.407, 0.456, 0), vector(0.28, 1.487, 0), 0.014, kit.lamp, 6);
  yoke.axle(vector(0.591, 0.247, 0), vector(0.466, 0.855, 0), 0.024, kit.aged, 7, 0.018);
  yoke.block(vector(0.318, 1.523, 0), 0.147, 0.104, 0.17, kit.brass);
  yoke.block(vector(0.318, 1.566, 0), 0.151, 0.025, 0.175, kit.edge);
  yoke.block(vector(0.318, 1.612, 0), 0.09, 0.035, 0.102, kit.lamp);
  for (const side of [-1, 1]) {
    const tilt = rotate(0, 0, 0.445);
    yoke.block(vector(0.592, 0.921, 0.071 * side), 0.079, 0.31, 0.019, kit.steel, tilt);
    yoke.block(vector(0.591, 0.91, 0.081 * side), 0.024, 0.239, 0.005, kit.brass, tilt);
    yoke.block(vector(0.692, 0.411, 0.071 * side), 0.05, 0.251, 0.018, kit.lamp);
  }
  const upper = Array.from({ length: 6 }, (_, i) => rotate(0, (i * TAU) / 6, 0));
  yoke.mount(core, 'six upper pressure yokes', material, upper);

  const lower = new Assembly();
  const shortened = outer.map(([x, y]) => [x, -0.75 * y]).reverse();
  const aperture = hole.map(([x, y]) => [x, -0.75 * y]).reverse();
  lower.shell(shortened, 0, 0.113, kit.brass, 0.013, aperture);
  lower.axle(vector(0.504, -0.061, -0.081), vector(0.504, -0.061, 0.081), 0.076, kit.iron, 10);
  lower.axle(vector(0.504, -0.061, -0.083), vector(0.504, -0.061, 0.083), 0.034, kit.edge, 8);
  lower.block(vector(0.327, -1.143, 0), 0.132, 0.098, 0.139, kit.iron);
  lower.block(vector(0.327, -1.16, 0), 0.137, 0.021, 0.147, kit.lamp);
  lower.mount(
    core,
    'six lower pressure yokes',
    material,
    upper.map((m) => m.clone().multiply(rotate(0, TAU / 12, 0))),
  );

  const shaft = new Assembly();
  const at = (y: number) => vector(0, y, 0);
  shaft.axle(at(0.546), at(0.817), 0.318, kit.aged, 16, 0.292, false);
  shaft.axle(at(0.808), at(0.852), 0.311, kit.edge, 20, 0.294);
  shaft.axle(at(0.852), at(1.477), 0.261, kit.chamber, 24, 0.221, false);
  for (const level of [0.944, 1.24, 1.288]) {
    const r = 0.264 - 0.056 * (level - 0.86);
    shaft.axle(at(level), at(level + 0.023), r + 0.009, kit.iron, 20, r + 0.019, false);
  }
  shaft.axle(at(1.47), at(1.623), 0.301, kit.brass, 20, 0.341);
  shaft.axle(at(1.628), at(1.65), 0.332, kit.iron, 16, 0.308);
  for (let i = 0; i < 6; i++) {
    const t = (i * TAU) / 6;
    shaft.axle(yaw(t, 0.28, 0.834), yaw(t, 0.252, 1.47), 0.018, kit.steel, 5, 0.011);
    shaft.axle(yaw(t, 0.338, 0.751), yaw(t, 0.379, 0.997), 0.014, kit.brass, 6, 0.011);
  }
  shaft.mount(core, 'contained riser and collector bands', material);
}

/** Support columns have real underwater endpoints. These fixed six locations
 * are used by the reflected light and wake shaders in the ocean. */
export function moorings(root: THREE.Group, kit: Kit, material: Material) {
  const pillar = new Assembly();
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const v = (y: number, r = 1.42) => yaw(a, r, y);
    pillar.axle(v(-2.465), v(0.025), 0.018, kit.beam, 8, 0.033);
    pillar.axle(v(-0.79), v(-0.027), 0.036, kit.aged, 7, 0.061, false);
    pillar.axle(v(-0.053), v(0.134), 0.145, kit.brass, 8, 0.092);
    pillar.axle(v(0.128), v(0.173), 0.084, kit.iron, 8);
    pillar.axle(v(0.158), v(0.55, 0.821), 0.041, kit.brass, 6, 0.022);
    pillar.axle(v(0.275, 1.24), v(0.422, 1.016), 0.044, kit.steel, 7, 0.039, false);
    pillar.axle(v(0.401, 1.049), v(0.423, 1.015), 0.046, kit.edge, 7, 0.042, false);
    pillar.axle(v(-0.22), v(-0.16), 0.072, kit.steel, 8);
    pillar.axle(v(-0.832), v(-0.783), 0.062, kit.brass, 8, 0.044);
  }
  // The fixed shore of the lower swivel receives all six braces. The
  // central yokes can turn freely inside it, clear of the outer meridians.
  const horizontal = rotate(-Math.PI / 2, 0, 0);
  pillar.turn(
    [
      [0.771, 0.502, kit.iron],
      [0.854, 0.502, kit.brass],
      [0.854, 0.541, kit.lamp],
      [0.854, 0.556, kit.steel],
      [0.854, 0.592, kit.edge],
      [0.83, 0.613, kit.aged],
      [0.771, 0.613, kit.iron],
    ],
    0,
    TAU,
    40,
    horizontal,
  );
  pillar.axle(vector(0, 1.07, 0), vector(0, 2.74, 0), 0.061, kit.lamp, 10, 0.043);
  pillar.axle(vector(0, 2.69, 0), vector(0, 5.7, 0), 0.044, kit.lamp, 8, 0.005);
  pillar.mount(root, 'six ocean pillars and an ascending sky connection', material);

  const chimney = new Assembly();
  const v = (n: number) => vector(0, n, 0);
  chimney.axle(v(2.16), v(2.41), 0.316, kit.aged, 16, 0.289);
  chimney.axle(v(2.41), v(2.46), 0.308, kit.brass, 16, 0.318);
  chimney.axle(v(2.46), v(2.515), 0.299, kit.lamp, 16, 0.273, false);
  chimney.axle(v(2.51), v(2.874), 0.285, kit.iron, 16, 0.153);
  chimney.axle(v(2.852), v(2.984), 0.196, kit.brass, 12, 0.176);
  chimney.axle(v(2.98), v(3.08), 0.118, kit.steel, 12, 0.084);
  chimney.axle(v(3.08), v(3.174), 0.07, kit.amber, 8, 0.051);
  chimney.mount(root, 'axial signal tower', material);
  const support = new Assembly();
  support.axle(vector(0.312, 2.34, 0), vector(0.127, 2.952, 0), 0.035, kit.alloy, 6, 0.017);
  support.axle(vector(0.126, 2.958, 0), vector(0.048, 3.493, 0), 0.011, kit.aged, 5, 0.007);
  support.mount(
    root,
    'aerial stays',
    material,
    Array.from({ length: 6 }, (_, i) => rotate(0, (i * TAU) / 6, 0)),
  );
}

export function tethers(root: THREE.Group, kit: Kit, material: Material) {
  const tether = new Assembly();
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + 0.3;
    const curve = new THREE.CatmullRomCurve3([
      yaw(-a, 0.23, 0.25),
      yaw(-a - 0.25, 0.45, -0.42),
      yaw(-a, 0.72, -1.49),
    ]);
    const samples = curve.getPoints(14);
    for (let j = 0; j < samples.length - 1; j++) {
      const r0 = THREE.MathUtils.lerp(0.028, 0.012, j / 14),
        r1 = THREE.MathUtils.lerp(0.028, 0.012, (j + 1) / 14);
      tether.axle(samples[j], samples[j + 1], r0, kit.beam, 8, r1, false);
    }
    tether.axle(samples[0], samples[1], 0.057, kit.steel, 8, 0.046);
    tether.axle(samples[1], curve.getPoint(0.11), 0.044, kit.brass, 8, 0.032);
  }
  tether.mount(root, 'three focused command tendrils', material);
}
