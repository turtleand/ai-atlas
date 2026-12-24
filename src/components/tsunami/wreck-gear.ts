import { BufferGeometry, Float32BufferAttribute, TorusGeometry, Vector3, Quaternion } from 'three';
import { hullPoint, SLOOP, spar, tube, NavalBatch } from './naval-geometry';
import type { Point } from './naval-geometry';
import type { NavalMaterials } from './naval-materials';
import { cleat } from './deck-gear';

const { sin, cos, PI } = Math;

// Both the surviving cloth and the pole share this line. At the lower end
// the jagged spar bears on the last intact transverse beam.
export const brokenSpar = (t: number): Point => [-0.243 + 0.34 * t, 0.161 + 0.785 * t, 0.378 - 1.137 * t];

export function salvage(batch: NavalBatch, materials: NavalMaterials) {
  const rail = (z: number): Point => {
    const p = hullPoint(z, 0.13, { ...SLOOP, width: 1 });
    p[1] -= 0.06;
    return p;
  };
  // Hanging fragments still secured to the after rail.
  const base = rail(-0.438);
  cleat(batch, materials, [base[0], base[1] + 0.027, base[2]], 1.27);
  // The collapsed frame carries a short, split upright and a hanging chain.
  const [x, y, z] = rail(0.045);
  batch.add(materials.trim, spar([x, y - 0.021, z], [x - 0.04, y + 0.22, z - 0.077], 0.024, 0.019));
  for (let i = 0; i < 4; i++) {
    batch.add(
      materials.end,
      spar(
        [x - 0.04 + 0.011 * cos(i * 1.57), y + 0.214, z - 0.077 + 0.008 * sin(i * 1.57)],
        [x - 0.04 + 0.019 * cos(i * 1.57), y + 0.25 + 0.057 * sin(i * 1.8), z - 0.096 + 0.024 * sin(i * 1.57)],
        0.009,
        0.0009,
        4,
      ),
    );
  }
  batch.add(materials.hardware, spar([x - 0.04, y + 0.205, z - 0.077], [x - 0.12, y + 0.142, z - 0.077], 0.008));
  for (let i = 0; i < 7; i++) {
    batch.add(
      materials.hardware,
      new TorusGeometry(0.019, 0.004, 5, 12)
        .scale(1, 1.36, 1)
        .rotateY((i * PI) / 2)
        .rotateZ(0.66)
        .translate(x - 0.12 + 0.024 * i, y + 0.141 - 0.031 * i, z - 0.077),
    );
  }
  // Two shattered deck beams connect the hanging spars to the bent frames.
  for (const station of [-0.23, 0.204]) {
    const p = rail(station);
    const q: Point = [0.015, 0.092, station + 0.07];
    batch.add(materials.dark, spar(p, q, 0.045, 0.04, 4));
    batch.add(materials.trim, spar(q, [0.093, -0.22, station], 0.03, 0.023, 5));
    for (const u of [-0.29, -0.104]) {
      batch.add(
        materials.hardware,
        spar([u, 0.138, station + 0.027], [u, 0.189, station + 0.027], 0.008, 0.008, 6),
      );
    }
  }
  const direction = new Vector3(...brokenSpar(1)).sub(new Vector3(...brokenSpar(0))).normalize();
  const twist = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), direction);
  batch.add(materials.wood, spar(brokenSpar(0), brokenSpar(1), 0.052, 0.029, 10));
  // Several independent splinters instead of a flat cylinder cap.
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    const start = new Vector3(0.017 * cos(a), 0.017 * sin(a), 0)
      .applyQuaternion(twist)
      .add(new Vector3(...brokenSpar(0.99)));
    const tip = start.clone().addScaledVector(direction, 0.084 + 0.045 * cos(13.8 * i));
    tip.x += 0.01 * cos(a);
    tip.z += 0.011 * sin(a);
    batch.add(i % 3 ? materials.end : materials.wood, spar(start.toArray(), tip.toArray(), 0.012, 0.001, 4));
  }
  for (const t of [0.053, 0.11, 0.884, 0.934]) {
    const r = 0.059 - 0.023 * t;
    batch.add(materials.hardware, spar(brokenSpar(t), brokenSpar(t + 0.012), r, r, 10));
  }
  for (let i = 0; i < 9; i++) {
    const u = [0.178, 0.194, 0.312, 0.419, 0.434, 0.611, 0.698, 0.831, 0.85][i];
    batch.add(
      materials.rope,
      new TorusGeometry(0.055 - 0.023 * u, 0.0055, 4, 11).applyQuaternion(twist).translate(...brokenSpar(u)),
    );
  }
  // The abandoned line once held the boom down to the deck. One end still
  // clings to the wide band, the released part hangs between the ribs.
  batch.add(
    materials.rope,
    tube(
      [
        brokenSpar(0.115),
        [-0.054, 0.179, 0.203],
        [0.016, 0.048, 0.034],
        [0.082, -0.095, -0.114],
        [0.068, -0.158, -0.202],
        [-0.018, -0.153, -0.271],
      ],
      0.012,
      5,
    ),
  );
  for (const u of [0.18, 0.421, 0.698, 0.84]) {
    const p = brokenSpar(u);
    batch.add(
      materials.rope,
      tube(
        [
          [p[0] + 0.045, p[1] - 0.012, p[2]],
          [p[0] + 0.043, p[1] - 0.036, p[2] + 0.019],
          [p[0] + 0.058, p[1] - 0.073, p[2] + 0.016],
        ],
        0.0041,
        4,
      ),
    );
  }
  const anchor: Point = [base[0], base[1] + 0.057, base[2]];
  batch.add(
    materials.rope,
    tube([brokenSpar(0.93), [-0.044, 0.626, -0.643], [-0.215, 0.356, -0.537], anchor], 0.011),
  );
  batch.add(
    materials.rope,
    tube(
      [
        brokenSpar(0.048),
        [-0.336, 0.186, 0.265],
        rail(0.24),
        [x - 0.119, y - 0.088, 0.15],
        [x - 0.05, y - 0.191, 0.09],
      ],
      0.009,
    ),
  );
  // Pulley dangling under the broken boom. The hanging line is expressed in
  // the rolled quarter's basis so gravity stays vertical on level water.
  const end = brokenSpar(0.926);
  const line = (len: number): Point => [end[0] + 0.613 * len, end[1] - 0.79 * len, end[2]];
  batch.add(
    materials.rope,
    spar(end, line(0.35), 0.006),
    new TorusGeometry(0.036, 0.007, 5, 12).translate(...line(0.378)),
  );
  const [a, b, c] = line(0.38);
  batch.add(materials.trim, spar([a, b, c - 0.019], [a, b, c + 0.019], 0.031, 0.031, 9));
  batch.add(materials.hardware, spar([a, b, c - 0.023], [a, b, c + 0.023], 0.01));
  batch.add(
    materials.rope,
    tube(
      [
        line(0.411),
        [a + 0.062, b - 0.102, c + 0.027],
        [a + 0.172, b - 0.21, c + 0.073],
        [a + 0.16, b - 0.24, c + 0.083],
      ],
      0.006,
    ),
  );
}

// Each end opens into uneven lengths of long grain. The top layer peels back
// at a different rate than the bottom, exposing angled, pale tear faces.
export function splitBoard(
  batch: NavalBatch,
  materials: NavalMaterials,
  body: typeof materials.wood,
  origin: Point,
  length: number,
  width: number,
  depth: number,
  seed: number,
) {
  const [x, y, z] = origin;
  const count = 17;
  const rand = (i: number) => 0.5 + 0.5 * sin(seed * 17.11 + i * 3.05 + cos(i * 0.577) * 7);
  const sections = Array.from({ length: count + 1 }, (_, i) => {
    const a = i / count - 0.5;
    const lean = sin(seed + 0.1) * a;
    return {
      x: x + a * width,
      tail: z - length * 0.5 + width * (lean * 0.37 + 0.53 * rand(i) + 0.2 * rand(i + 80) - 0.16),
      tip: z + length * 0.5 - width * (lean * 0.24 + 0.61 * rand(i + 34) + 0.31 * rand(i + 78) - 0.2),
      split: width * (rand(i + 82) - 0.52) * 0.45,
    };
  });
  // Avoid reusing the side UVs on the split end grain.
  const ring = (i: number, t: number, f: number): Point => {
    const row = sections[i];
    const tilt = (f - 0.5) * row.split;
    const h = sin(PI * t);
    const edge = Math.abs(i / count - 0.5);
    const taper = 0.74 + 0.28 * h + (0.14 * rand(i) - 0.07) * (1 - h);
    const chip = edge > 0.49 ? (rand(t * 24 + f * 6 + seed) - 0.5) * width * 0.082 : 0;
    return [
      row.x + chip,
      y + (f - 0.5) * depth * taper + (rand(i) * 0.003 - 0.0015) + 0.007 * sin(2.32 * t + seed),
      (1 - t) * row.tail + t * row.tip + tilt * (1 - h),
    ];
  };
  const skin = (p: Point[], flip: boolean, cut: boolean) => {
    const pos: number[] = [],
      uv: number[] = [];
    for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      const [X, Y, Z] = p[i];
      pos.push(X, Y, Z);
      uv.push(cut ? (X - x) / width : (Z - z) / length, cut ? (Y - y) / depth : (X - x) / width + (Y - y) * 1.2);
    }
    return { pos, uv };
  };
  const bodyPos: number[] = [],
    bodyUv: number[] = [],
    cutPos: number[] = [],
    cutUv: number[] = [];
  const face = (points: Point[], flip: boolean, cut = false) => {
    const { pos, uv } = skin(points, flip, cut);
    (cut ? cutPos : bodyPos).push(...pos);
    (cut ? cutUv : bodyUv).push(...uv);
  };
  const steps = [0, 0.026, 0.119, 0.3, 0.55, 0.73, 0.895, 0.973, 1];
  for (const side of [0, 1]) {
    for (let i = 0; i < count; i++) {
      face([ring(i, side, 0), ring(i + 1, side, 0), ring(i + 1, side, 1), ring(i, side, 1)], side === 0, true);
      for (let j = 1; j < steps.length; j++) {
        const u = steps[j - 1],
          v = steps[j];
        const peel = (j === 1 || j === steps.length - 1) && rand(seed + j + i) > 0.48;
        face([ring(i, u, side), ring(i, v, side), ring(i + 1, v, side), ring(i + 1, u, side)], side === 0, peel);
        if (i === 0) {
          const k = side * count;
          face([ring(k, u, 0), ring(k, u, 1), ring(k, v, 1), ring(k, v, 0)], side === 0);
        }
      }
    }
  }
  for (const [material, coords, uv] of [
    [body, bodyPos, bodyUv],
    [materials.end, cutPos, cutUv],
  ] as const) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(coords, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    batch.add(material, g);
  }
  // Bent nail, deep longitudinal split and raised wood fibres.
  const nail: Point = [x + 0.227 * width, y + depth * 0.45, z - length * 0.17];
  const head: Point = [nail[0] - 0.013, nail[1] + 0.032, nail[2] - 0.018];
  batch.add(
    materials.hardware,
    tube([[nail[0], y, nail[2]], nail, [nail[0], nail[1] + 0.017, nail[2]], head], 0.0035, 5),
    spar(head, [head[0] - 0.003, head[1] + 0.003, head[2] - 0.004], 0.008, 0.008, 6),
  );
  for (let i = 1; i < 16; i += 3) {
    const start = ring(i, 0.95, 1),
      tip = ring(i, 1, 1);
    tip[2] += width * rand(i + 41) * 0.47;
    tip[1] += rand(i + 2) * 0.037;
    start[1] -= 0.006;
    batch.add(materials.end, spar(start, tip, 0.005, 0.0007, 4));
  }
  const a = ring(6, 0.08, 1),
    b = ring(6, 0.4, 1);
  batch.add(materials.dark, spar(a, b, 0.0035, 0.0005, 4));
}
