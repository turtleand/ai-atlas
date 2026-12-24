import * as THREE from 'three';
import { NavalBatch, hullSection, hullPoint, tube, block, spar, SLOOP, CRUISER, polygon } from './naval-geometry';
import type { Point, HullDimensions } from './naval-geometry';
import type { NavalMaterials } from './naval-materials';

const { sin, cos, PI } = Math;
const steps = (segments: number, fn: (u: number) => Point) =>
  Array.from({ length: segments + 1 }, (_, i) => fn(i / segments));

/** A working cleat, with through-bolted base plate, horns and a fair lead. */
export function cleat(batch: NavalBatch, materials: NavalMaterials, [x, y, z]: Point, scale: number) {
  batch.add(materials.hardware, block(0.044 * scale, 0.018 * scale, 0.093 * scale, [x, y, z], 0.003));
  for (const sign of [-1, 1]) {
    const p: Point = [x, y + 0.035 * scale, z + sign * 0.019 * scale];
    batch.add(
      materials.hardware,
      spar([x, y, p[2]], p, 0.009 * scale),
      spar(
        [x, y + 0.033 * scale, z],
        [x, y + 0.043 * scale, z + sign * 0.072 * scale],
        0.011 * scale,
        0.006 * scale,
      ),
    );
    batch.add(
      materials.dark,
      spar(
        [x, y, z + sign * 0.036 * scale],
        [x, y + 0.012 * scale, z + sign * 0.036 * scale],
        0.005 * scale,
        0.005 * scale,
        6,
      ),
    );
  }
}

function winch(batch: NavalBatch, materials: NavalMaterials, [x, y, z]: Point, scale: number) {
  for (const [h, H, r, R] of [
    [-0.016, 0.012, 0.062, 0.062],
    [0.012, 0.029, 0.055, 0.037],
    [0.029, 0.084, 0.037, 0.038],
    [0.084, 0.096, 0.038, 0.055],
    [0.096, 0.109, 0.055, 0.055],
  ]) {
    batch.add(materials.hardware, spar([x, y + h * scale, z], [x, y + H * scale, z], r * scale, R * scale, 12));
  }
  batch.add(
    materials.dark,
    spar([x, y + 0.109 * scale, z], [x, y + 0.111 * scale, z], 0.018 * scale, 0.018 * scale, 8),
  );
  batch.add(
    materials.rope,
    tube(
      steps(44, (u) => [
        x + 0.044 * scale * cos(u * 6 * PI),
        y + (0.034 + 0.042 * u) * scale,
        z + 0.044 * scale * sin(u * 6 * PI),
      ]),
      0.0069 * scale,
    ),
  );
}

export function lamp(batch: NavalBatch, materials: NavalMaterials, [x, y, z]: Point, scale: number) {
  const drum = (a: number, d: number, r: number, R = r) =>
    spar([x, y + a * scale, z], [x, y + d * scale, z], r * scale, R * scale, 10);
  batch.add(
    materials.hardware,
    drum(-0.008, 0.016, 0.042),
    drum(0.016, 0.035, 0.029, 0.04),
    drum(0.106, 0.114, 0.047),
    drum(0.114, 0.144, 0.047, 0.019),
    drum(0.144, 0.151, 0.021),
  );
  batch.add(materials.lamp, drum(0.034, 0.107, 0.033));
  for (let i = 0; i < 6; i++) {
    const a = x + scale * 0.037 * cos((i * PI) / 3),
      d = z + scale * 0.037 * sin((i * PI) / 3);
    batch.add(
      materials.hardware,
      spar([a, y + 0.03 * scale, d], [a, y + 0.11 * scale, d], 0.0029 * scale, 0.0029 * scale, 4),
    );
  }
  batch.add(
    materials.hardware,
    new THREE.TorusGeometry(0.019 * scale, 0.003 * scale, 4, 10).translate(x, y + 0.158 * scale, z),
  );
}

function hatch(batch: NavalBatch, materials: NavalMaterials, [x, y, z]: Point, scale: number) {
  batch.add(materials.dark, block(0.314 * scale, 0.054 * scale, 0.3 * scale, [x, y + 0.005 * scale, z], 0.008));
  batch.add(materials.trim, block(0.328 * scale, 0.032 * scale, 0.315 * scale, [x, y + 0.043 * scale, z], 0.009));
  for (let i = -2; i <= 2; i++) {
    batch.add(
      materials.hardware,
      block(0.047 * scale, 0.011 * scale, 0.269 * scale, [x + 0.05 * i * scale, y + 0.063 * scale, z], 0.002),
    );
  }
  for (const side of [-1, 1]) {
    const xx = x + side * 0.1 * scale;
    batch.add(
      materials.hardware,
      spar(
        [xx - 0.028 * scale, y + 0.063 * scale, z + 0.145 * scale],
        [xx + 0.028 * scale, y + 0.063 * scale, z + 0.145 * scale],
        0.009 * scale,
      ),
      block(0.019 * scale, 0.012 * scale, 0.054 * scale, [xx, y + 0.069 * scale, z + 0.12 * scale], 0.002),
    );
  }
  batch.add(
    materials.hardware,
    tube(
      [
        [x - 0.033 * scale, y + 0.058 * scale, z - 0.123 * scale],
        [x - 0.026 * scale, y + 0.085 * scale, z - 0.123 * scale],
        [x + 0.026 * scale, y + 0.085 * scale, z - 0.123 * scale],
        [x + 0.033 * scale, y + 0.058 * scale, z - 0.123 * scale],
      ],
      0.005 * scale,
    ),
  );
}

function hullTrim(batch: NavalBatch, materials: NavalMaterials, dimensions: HullDimensions, scale: number) {
  const half = dimensions.length / 2;
  for (const side of [-1, 1]) {
    const p = (z: number, a: number, inset = 0) => hullPoint(z, side < 0 ? a : PI - a, dimensions, inset);
    // Rubbing strake below the cap rail, with a raised central moulding.
    for (const [dy, shift, r] of [
      [0.127, -0.004, 0.017],
      [0.13, -0.019, 0.005],
      [0.183, -0.003, 0.004],
    ]) {
      batch.add(
        r === 0.005 ? materials.hardware : materials.trim,
        tube(
          steps(36, (u) => p((u - 0.5) * dimensions.length * 0.995, dy, shift * scale)),
          scale * r,
          6,
        ),
      );
    }
    for (let i = 0; i < 18; i++) {
      const z = half * (i / 9 - 0.956);
      batch.add(
        materials.hardware,
        spar(p(z, 0.12, -0.01 * scale), p(z, 0.12, -0.024 * scale), scale * 0.007, scale * 0.0065, 6),
      );
      if (dimensions === SLOOP)
        for (const angle of [0.238, 0.412, 0.579]) {
          batch.add(materials.hardware, spar(p(z, angle, 0.005), p(z, angle, -0.006), 0.005, 0.0047, 5));
        }
    }
    for (const z of [dimensions === SLOOP ? -1.248 : -0.82 * half, 0.665 * half]) {
      const section = hullSection(z, dimensions);
      cleat(batch, materials, [side * (section.width - 0.052 * scale), section.sheer - 0.021, z], scale * 0.83);
    }
  }
  batch.add(
    materials.trim,
    tube(
      steps(12, (u) => {
        const p = hullPoint(half, (u * PI) / 2, dimensions);
        return [0, p[1], p[2]];
      }),
      0.021 * scale,
      7,
    ),
  );
  batch.add(
    materials.hardware,
    tube(
      steps(12, (u) => {
        const p = hullPoint(half, (u * PI) / 2, dimensions);
        return [0, p[1], p[2] + 0.019 * scale];
      }),
      0.006 * scale,
      6,
    ),
  );
  const h = hullSection(-half, dimensions);
  batch.add(
    materials.trim,
    spar([-h.width, h.sheer + 0.005, -half], [h.width, h.sheer + 0.005, -half], 0.021 * scale),
  );
}

export function deckGear(batch: NavalBatch, materials: NavalMaterials, dimensions: HullDimensions) {
  const isLarge = dimensions === CRUISER;
  const scale = isLarge ? 1.44 : 1;
  const deck = (z: number) => hullSection(z, dimensions).sheer - 0.022;
  hullTrim(batch, materials, dimensions, scale);
  const hz = isLarge ? 0.728 : 0.456;
  hatch(batch, materials, [0, deck(hz), hz], scale);
  const z0 = isLarge ? 1.614 : 0.878;
  winch(batch, materials, [0, deck(z0), z0], scale);
  const x = -0.153 * scale,
    z = z0 - 0.052 * scale;
  const rope = steps(88, (u) => {
    const r = (0.029 + 0.059 * u) * scale;
    const a = u * 8 * PI;
    const station = z + sin(a) * r * 1.62;
    return [x + r * cos(a), deck(station) + 0.007 * scale + 0.0017 * sin(3 * a), station];
  });
  rope.push(
    [x + 0.095 * scale, deck(z) + 0.01 * scale, z + 0.058 * scale],
    [-0.015 * scale, deck(z0) + 0.028 * scale, z0 + 0.041 * scale],
    [0, deck(z0) + 0.041 * scale, z0 + 0.045 * scale],
  );
  batch.add(materials.rope, tube(rope, 0.007 * scale));
  for (const side of [-1, 1]) {
    const z = isLarge ? -0.408 : -0.119;
    const x = side * (hullSection(z, dimensions).width - (isLarge ? 0.156 : 0.065));
    winch(batch, materials, [x, deck(z), z], scale * 0.78);
    const guide = isLarge ? 0.355 : 0.185;
    batch.add(
      materials.rope,
      tube(
        [
          [x, deck(z) + 0.044 * scale, z + 0.034 * scale],
          [x + side * 0.029 * scale, deck(z) + 0.023 * scale, z + 0.086 * scale],
          [side * (hullSection(guide, dimensions).width - 0.047), deck(guide) + 0.039, guide],
        ],
        0.0045 * scale,
      ),
    );
    const start = isLarge ? 1.65 : 0.313;
    const end = isLarge ? 2.07 : 1.226;
    const rail = (u: number, h: number): Point => {
      const z = start + (end - start) * u;
      const p = hullSection(z, dimensions);
      return [side * (p.width - 0.01), p.sheer + h * scale, z];
    };
    for (const u of [0, 0.5, 1]) batch.add(materials.hardware, spar(rail(u, 0), rail(u, 0.135), 0.008 * scale));
    batch.add(
      materials.hardware,
      tube(
        steps(12, (u) => rail(u, 0.135)),
        0.008 * scale,
      ),
    );
    batch.add(
      materials.rope,
      tube(
        steps(12, (u) => rail(u, 0.075 - 0.012 * Math.abs(sin(2 * PI * u)))),
        0.003 * scale,
      ),
    );
  }
  if (!isLarge) {
    const floor = 0.086;
    for (let k = -3; k <= 3; k++)
      batch.add(materials.trim, block(0.067, 0.013, 1.19, [k * 0.073, floor, -0.409], 0.003));
    for (const zz of [-0.79, -0.19])
      for (const side of [-1, 1]) {
        batch.add(materials.trim, spar([0.191 * side, floor, zz], [0.191 * side, 0.205, zz], 0.018));
        batch.add(materials.hardware, spar([0.191 * side, 0.245, zz], [0.191 * side, 0.251, zz], 0.008));
      }
    // Mount the lantern on a tapered foot that meets the afterdeck.
    batch.add(materials.hardware, spar([-0.23, deck(-1.1), -1.1], [-0.23, 0.353, -1.1], 0.055, 0.042, 9));
    for (const y of [0.11, 0.246]) batch.add(materials.hardware, spar([0, y, -1.398], [0, y, -1.294], 0.013));
    lamp(batch, materials, [0, 2.096, 0.12], 0.72);
  } else lamp(batch, materials, [0, 3.165, 0.23], 0.9);
}

export function wheelhouse(batch: NavalBatch, materials: NavalMaterials) {
  // Glazing follows the actual wheelhouse rake and stands outboard of the bevel.
  for (const side of [-1, 1]) {
    const p = (y: number, z: number): Point => [side * (0.47 - (y - 0.55) * 0.227 + 0.032), y, z];
    for (const z of [-1.84, -1.61, -1.38]) {
      const points = [p(0.861, z), p(1.039, z), p(1.039, z + 0.19), p(0.861, z + 0.19)];
      batch.add(materials.glass, polygon(side < 0 ? points.reverse() : points));
      for (const zz of [z, z + 0.19])
        batch.add(materials.hardware, spar(p(0.852, zz), p(1.045, zz), 0.009, 0.009, 5));
    }
    for (const y of [0.847, 1.044]) batch.add(materials.chrome, spar(p(y, -1.85), p(y, -1.19), 0.013, 0.012, 6));
    const rear = side * 0.263;
    batch.add(
      materials.hardware,
      tube(
        [
          [rear, 1.128, -1.89],
          [rear, 1.19, -1.84],
          [rear, 1.19, -1.17],
          [rear, 1.128, -1.13],
        ],
        0.009,
      ),
    );
    const stem: Point = [rear, 1.14, -1.88];
    batch.add(
      materials.hardware,
      spar(stem, [rear, 1.214, -1.88], 0.031, 0.016),
      spar([rear, 1.213, -1.88], [rear + side * 0.037, 1.48, -1.915], 0.006, 0.003),
    );
    lamp(batch, materials, [side * 0.299, 1.132, -1.133], 0.78);
    // Wiring conduit and handrails running down to the stern access hatch.
    batch.add(
      materials.hardware,
      tube(
        [
          [0.34 * side, 1.026, -1.929],
          [0.34 * side, 1.026, -1.961],
          [0.34 * side, 0.69, -1.961],
          [0.34 * side, 0.69, -1.92],
        ],
        0.009,
      ),
    );
    for (let i = 0; i < 4; i++) {
      const y = 0.65 + 0.037 * i;
      batch.add(materials.dark, block(0.101, 0.021, 0.019, [side * 0.247, y, -1.936], 0.002));
    }
  }
  batch.add(materials.trim, block(0.326, 0.47, 0.035, [0, 0.812, -1.949], 0.01));
  batch.add(materials.glass, spar([0, 0.916, -1.966], [0, 0.916, -1.975], 0.076, 0.076, 20));
  batch.add(
    materials.hardware,
    new THREE.TorusGeometry(0.082, 0.012, 6, 24).translate(0, 0.916, -1.978),
    spar([0.106, 0.766, -1.954], [0.106, 0.766, -2.002], 0.015),
    spar([0.106, 0.766, -1.996], [0.037, 0.766, -1.996], 0.01),
  );
  for (const y of [0.684, 0.982])
    batch.add(materials.hardware, block(0.106, 0.022, 0.016, [-0.145, y, -1.969], 0.004));
  // Paired pivoting wiper arms sit just proud of the front panes.
  for (const side of [-1, 1]) {
    batch.add(materials.hardware, spar([0.118 * side, 0.856, -1.092], [0.118 * side, 0.856, -1.051], 0.012));
    batch.add(
      materials.frame,
      spar([0.118 * side, 0.856, -1.052], [0.179 * side, 0.981, -1.052], 0.0045),
      spar([0.152 * side, 0.904, -1.061], [0.203 * side, 1.033, -1.061], 0.007, 0.005),
    );
  }
  // Working cork buoy attached to the after guardrail with four bindings and
  // a slack grab line. The case is waxed canvas, without decorative signwriting.
  const z = -1.609,
    y = 0.705;
  const X = hullSection(z, CRUISER).width + 0.061;
  const hoop = (r: number, t: number, a: number, arc: number) =>
    new THREE.TorusGeometry(r, t, 8, 32, arc)
      .rotateZ(a)
      .rotateY(PI / 2)
      .translate(X, y, z);
  batch.add(materials.end, hoop(0.093, 0.026, 0, 2 * PI));
  for (let i = 0; i < 4; i++) {
    const angle = (i * PI) / 2 + 0.61;
    batch.add(materials.rope, hoop(0.093, 0.027, angle, 0.36));
    const lead = steps(10, (u) => {
      const r = 0.117 + 0.014 * sin(PI * u),
        a = angle + 0.18 + (u * PI) / 2;
      return [X + 0.01, y + r * sin(a) - 0.007 * sin(PI * u), z - r * cos(a)];
    });
    batch.add(materials.rope, tube(lead, 0.0037, 4));
  }
  for (const side of [-1, 1]) {
    const zz = z + side * 0.066,
      rail = hullSection(zz, CRUISER);
    batch.add(
      materials.hardware,
      tube(
        [
          [rail.width - 0.025, rail.sheer + 0.18, zz],
          [X - 0.034, y + 0.079, zz],
          [X - 0.033, y + 0.052, zz],
          [X, y + 0.05, zz],
        ],
        0.006,
      ),
    );
  }
}
