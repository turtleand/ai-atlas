import * as THREE from 'three';
import { NavalBatch, spar, tube, hullSection, SLOOP, CRUISER, hullPoint } from './naval-geometry';
import type { Point } from './naval-geometry';
import type { NavalMaterials } from './naval-materials';

const { cos, sin, PI } = Math;
const mix = THREE.MathUtils.lerp;
const lerp = (a: Point, b: Point, v: number): Point => [
  mix(a[0], b[0], v),
  mix(a[1], b[1], v),
  mix(a[2], b[2], v),
];
type Tick = (time: number, intensity: number) => void;

// Wind is measured along the vessel's transverse axis. All rigging attachments
// meet the three fixed sail corners. Only the free leech and foot can flutter.
function createSail(
  root: THREE.Group,
  materials: NavalMaterials,
  cruiser: boolean,
  main: boolean,
  head: Point,
  tack: Point,
  clew: Point,
): Tick {
  const skin = cruiser ? materials.techCloth : materials.cloth;
  const panels = cruiser ? 8 : 6;
  const scale = cruiser ? 1.4 : 1;
  const zWidth = Math.abs(clew[2] - tack[2]);
  const uvs: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    offset: number[] = [],
    drop: number[] = [];
  const index = (u: number, v: number, relief: number, shade: number, hang = 0) => {
    uvs.push(u, v);
    offset.push(relief);
    drop.push(hang);
    colors.push(shade, shade, shade);
  };
  const patch = (cols: number, rows: number, fn: (u: number, v: number) => void) => {
    const base = offset.length;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        fn(i / cols, j / rows);
        if (i && j) {
          const c = base + j * (cols + 1) + i;
          indices.push(c - cols - 2, c - 1, c - cols - 1, c - cols - 1, c - 1, c);
        }
      }
  };
  // Cross-cut cloth, an extra fold of cloth at the foot, and broad corner patches.
  const cols = 16,
    rows = panels * 4;
  patch(cols, rows, (u, v) => {
    const reinforcing = v < 0.15 || (v > 0.84 && (u < 0.13 || u > 0.87));
    index(u, v, 0, (reinforcing ? 0.81 : 1) * (0.985 + 0.035 * sin(1.82 * Math.floor(v * panels))));
  });
  for (const side of [-1, 1]) {
    // Tape is registered on both faces, including each stitched seam line.
    for (let n = 1; n <= panels; n++) {
      const v = n / panels;
      patch(cols, 1, (u, j) => index(u, v - (1 - j) * (n === panels ? 0.018 : 0.007), side * 0.0014, 0.69));
    }
    for (const edge of [0, 1]) {
      patch(1, rows, (j, v) =>
        index(mix(edge, 1 - edge, (j * 0.012) / Math.max(0.15, v)), v, side * 0.0017, 0.66),
      );
    }
    // Reef cringles and their short loose ends, tied through both layers.
    const y = (panels - 1) / panels;
    for (let k = 1; k < 6; k++) {
      const x = k / 6;
      patch(8, 1, (a, r) =>
        index(
          x + (cos(a * 2 * PI) * (0.006 + 0.006 * r)) / zWidth,
          y + sin(a * 2 * PI) * (0.004 + 0.004 * r),
          side * 0.003,
          0.31,
        ),
      );
      patch(1, 3, (p, v) => index(x + (p - 0.5) * 0.0055, y, side * 0.0035, 0.33, v));
    }
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(offset.length * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, skin);
  mesh.name = cruiser ? 'tensioned-laminate-sail' : 'tensioned-canvas-sail';
  root.add(mesh);
  const phase = main ? 0.4 : 1.35;
  const draft = scale * (main ? 0.182 : 0.125);
  // Precompute the broadseam and corner tension field. The normals are derived
  // from the actual displaced vertices on every frame, including the reef ties.
  const field = offset.map((_, i) => {
    const u = uvs[2 * i],
      v = uvs[2 * i + 1];
    const [x, y, z] = lerp(head, lerp(tack, clew, u), v);
    const d = u * (1 - u) * 4 * v;
    const leech = u * v * (1 - v) * 4;
    const bias = sin(PI * v * 0.91);
    const load = d * (1.26 - 0.5 * u) * (0.36 + 0.96 * bias);
    const ray = (u - 0.5) * v;
    const pleat = (cos(35 * ray + 4 * v) * 0.005 + 0.003 * sin(v * panels * 2 * PI)) * scale * v * (0.3 + 0.7 * u);
    const scallop = (0.009 * leech - 0.009 * d) * scale;
    return { x, y: y + scallop, z: z - 0.021 * leech * scale, load, leech, pleat: pleat * (d + leech), d, u, v };
  });
  return (time, intensity) => {
    const wind = THREE.MathUtils.clamp(intensity, 0.5, 2);
    const gust = (0.84 + wind * 0.14) * (1 + 0.092 * sin(time * 1.37 + phase) + 0.034 * cos(time * 3.3));
    for (let i = 0; i < field.length; i++) {
      const { x, y, z, load, leech, pleat, d, u, v } = field[i];
      const wave = time * 4.8 + phase - u * 5.2 - v * 2.1;
      const pressure =
        gust * draft * (load + 0.39 * leech) + pleat + 0.006 * wind * sin(wave) * (leech + 0.35 * d);
      const tie = drop[i],
        side = Math.sign(offset[i]);
      position.setXYZ(
        i,
        x - pressure + offset[i] + tie * (side * 0.025 - 0.006 * wind * cos(wave)),
        y + 0.005 * wind * d * cos(wave) - tie * 0.069 * scale,
        z - tie * scale * (0.018 + 0.012 * wind + 0.01 * sin(wave + tie * 3)),
      );
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
}

// A timber double-cheek block with its pin, sheave, and eyes for each fall.
function blockAndTackle(batch: NavalBatch, materials: NavalMaterials, a: Point, b: Point, size: number) {
  for (const p of [a, b]) {
    const [x, y, z] = p;
    for (const s of [-1, 1])
      batch.add(
        materials.trim,
        new THREE.SphereGeometry(size, 8, 5).scale(0.33, 1.36, 0.96).translate(x + s * size * 0.58, y, z),
      );
    batch.add(materials.hardware, spar([x - size, y, z], [x + size, y, z], size * 0.31, size * 0.31, 6));
    batch.add(
      materials.rope,
      new THREE.TorusGeometry(size * 0.72, size * 0.18, 4, 10).rotateY(PI / 2).translate(x, y, z),
    );
  }
  for (const side of [-1, 1])
    batch.add(
      materials.rope,
      spar(
        [a[0], a[1], a[2] + size * 0.69 * side],
        [b[0], b[1], b[2] + size * 0.69 * side],
        size * 0.18,
        size * 0.18,
        5,
      ),
    );
}

export function addRig(
  root: THREE.Group,
  batch: NavalBatch,
  materials: NavalMaterials,
  cruiser: boolean,
  animations: Tick[],
) {
  const dim = cruiser ? CRUISER : SLOOP;
  const pole = cruiser ? materials.chrome : materials.trim;
  const scale = cruiser ? 1.42 : 1;
  const y = cruiser ? 3.15 : 2.08;
  const z = cruiser ? 0.23 : 0.12;
  const boom = cruiser ? 1.29 : 1.015;
  const stern = cruiser ? -1 : -0.97;
  const foot = cruiser ? hullSection(z, dim).sheer - 0.038 : 0.082;
  const top: Point = [0, y, z];
  const foretop: Point = cruiser ? [0, 2.5, 1.23] : top;
  const prow: Point = [0, cruiser ? 0.625 : 0.359, cruiser ? 2.08 : 1.3];
  const r = cruiser ? 0.047 : 0.031;
  batch.add(
    pole,
    spar([0, foot, z], top, r, r * 0.63, 12),
    spar([0, boom, z], [0, boom, stern], 0.019 * scale, 0.014 * scale, 8),
  );
  if (cruiser) {
    batch.add(pole, spar([0, hullSection(1.23, dim).sheer - 0.025, 1.23], foretop, 0.039, 0.025, 10));
    batch.add(materials.rope, spar(top, foretop, 0.006), spar(foretop, prow, 0.006));
    batch.add(materials.hardware, spar([0, 0.536, 1.23], [0, 0.584, 1.23], 0.066));
  } else batch.add(materials.rope, spar(top, prow, 0.005));
  // Stepped mast and bands, halyard sheave, gooseneck, mast partners.
  for (const [h, width] of [
    [foot + 0.025, 1.88],
    [foot + 0.065, 1.22],
    [boom - 0.024, 1.33],
    [boom + 0.017, 1.33],
    [y * 0.75, 1.04],
    [y - 0.021, 1.01],
  ]) {
    batch.add(materials.hardware, spar([0, h - 0.019 * scale, z], [0, h, z], width * r, width * r, 10));
  }
  batch.add(materials.hardware, spar([0, y - 0.009, z], [0, y + 0.019, z], r * 1.29, r * 1.17, 9));
  const head: Point = [0, y - 0.055 * scale, z - 0.024 * scale];
  const tack: Point = [0, boom + 0.026 * scale, z - 0.031 * scale];
  const clew: Point = [0, boom + 0.039 * scale, stern + 0.025];
  const jibHead = lerp(foretop, prow, cruiser ? 0.043 : 0.147);
  const jibTack = lerp(foretop, prow, 0.974);
  const jibClew: Point = cruiser ? [0, 0.96, 0.59] : [0, 0.72, 0.5];
  animations.push(
    createSail(root, materials, cruiser, true, head, tack, clew),
    createSail(root, materials, cruiser, false, jibHead, jibTack, jibClew),
  );
  batch.add(
    materials.rope,
    spar(head, top, 0.005 * scale),
    spar(tack, [0, boom, z], 0.0055 * scale),
    spar(clew, [0, boom, stern], 0.006 * scale),
    spar(top, [0, boom, stern], 0.0035 * scale),
  );
  // Main halyard and welded hoops along the luff.
  batch.add(materials.rope, spar([r, y - 0.018, z], [r * 1.43, foot + 0.1, z], 0.004 * scale));
  for (let i = 0; i <= 7; i++) {
    const p = lerp(head, tack, i / 7);
    batch.add(
      materials.hardware,
      new THREE.TorusGeometry(r * 1.13, 0.0028 * scale, 4, 10).rotateX(PI / 2).translate(0, p[1], z - 0.004),
    );
  }
  const traveler: Point = cruiser ? [0, hullSection(-0.89, dim).sheer + 0.035, -0.89] : [0, 0.266, -0.79];
  const upper: Point = [0, boom - 0.043 * scale, stern + 0.115];
  batch.add(
    materials.hardware,
    spar(upper, [0, boom, upper[2]], 0.006 * scale),
    spar([0, traveler[1] - 0.065 * scale, traveler[2]], traveler, 0.008 * scale),
  );
  blockAndTackle(batch, materials, traveler, upper, 0.022 * scale);
  batch.add(
    materials.rope,
    tube(
      [
        traveler,
        [0.053, traveler[1] + 0.012, traveler[2] + 0.01],
        [0.14 * scale, traveler[1] - 0.032, traveler[2] + 0.019],
      ],
      0.0041 * scale,
    ),
  );

  for (const s of [-1, 1]) {
    const spread: Point = [s * 0.226 * scale, y * 0.75, z];
    batch.add(pole, spar([0, y * 0.75, z], spread, 0.012 * scale, 0.009 * scale));
    const feet: Point[] = [];
    for (const station of cruiser ? [-0.58, 0.07] : [-0.36, 0.025]) {
      const f = hullPoint(station, s < 0 ? 0.015 : PI - 0.015, dim, -0.019);
      const lower: Point = [f[0], f[1] + 0.033 * scale, f[2]];
      const upper: Point = [f[0] * 0.967, f[1] + 0.139 * scale, f[2]];
      batch.add(
        materials.hardware,
        spar([f[0] * 0.97, f[1] - 0.109 * scale, f[2]], lower, 0.012 * scale, 0.008 * scale),
      );
      for (const p of [lower, upper]) {
        batch.add(
          materials.trim,
          spar(
            [p[0] - 0.01 * scale, p[1], p[2]],
            [p[0] + 0.01 * scale, p[1], p[2]],
            0.021 * scale,
            0.021 * scale,
            8,
          ),
        );
      }
      for (const a of [-0.011, 0, 0.011])
        batch.add(
          materials.rope,
          spar(
            [lower[0], lower[1], lower[2] + a * scale],
            [upper[0], upper[1], upper[2] + a * scale],
            0.0026 * scale,
            0.0026 * scale,
            4,
          ),
        );
      feet.push(upper);
    }
    batch.add(
      materials.rope,
      spar(feet[0], spread, 0.0044 * scale),
      spar(feet[1], spread, 0.0044 * scale),
      spar(spread, top, 0.0044 * scale),
    );
    // The weather side carries a short set of ratlines for servicing the spreader.
    if (s === 1 && cruiser) {
      for (let i = 1; i <= 7; i++)
        batch.add(
          materials.rope,
          spar(
            lerp(feet[0], spread, i * 0.084),
            lerp(feet[1], spread, i * 0.084),
            0.0024 * scale,
            0.0024 * scale,
            4,
          ),
        );
    }
    const belayZ = cruiser ? 0.355 : 0.185;
    const section = hullSection(belayZ, dim);
    const fairlead: Point = [s * (section.width - 0.047), section.sheer + 0.019, belayZ];
    batch.add(materials.hardware, spar([fairlead[0], section.sheer - 0.032, belayZ], fairlead, 0.012 * scale));
    batch.add(materials.rope, spar(jibClew, fairlead, 0.0045 * scale));
  }
}
