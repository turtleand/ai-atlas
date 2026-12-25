import * as THREE from 'three';

export const TAU = Math.PI * 2;
type Point = THREE.Vector3;
export const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const radial = (a: number, radius: number, z = 0) => vector(Math.cos(a) * radius, Math.sin(a) * radius, z);
export const yaw = (theta: number, radius: number, y: number) =>
  vector(Math.cos(theta) * radius, y, -Math.sin(theta) * radius);
export const rotate = (x: number, y: number, z: number) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));

export type Finish = { tint: THREE.Color; metallic: number; rough: number; lit: number };
type Face = [radius: number, depth: number, finish: Finish];
// The third channel selects untreated metal, a marked panel or a grooved shoulder.
type Detail = [u: number, v: number, surface: 0 | 1 | 3];
const blank: Detail = [0, 0, 0];

function finish(hex: string, metallic: number, rough: number, lit = 0): Finish {
  return { tint: new THREE.Color(hex), metallic, rough, lit };
}

/** Color is the base metal or coating before weather, PMREM and the principal lights. */
export function palette(tier: 4 | 5) {
  return {
    tier,
    steel: finish('#505e6d', 0.82, 0.33),
    alloy: finish('#b3c2c6', 0.84, 0.25),
    iron: finish('#242a35', 0.73, 0.39),
    brass: finish('#bb8950', 0.83, 0.3),
    aged: finish('#815936', 0.71, 0.39),
    edge: finish('#c9a570', 0.87, 0.21),
    ceramic: finish('#657784', 0.36, 0.35),
    rubber: finish('#191f23', 0.22, 0.58),
    dark: finish('#20272e', 0.4, 0.41),
    optic: finish('#102439', 0.48, 0.12),
    lamp: finish(tier === 4 ? '#76f5e5' : '#ffca7a', 0.15, 0.24, 2.2),
    beam: finish(tier === 4 ? '#7eded7' : '#ffbd65', 0.08, 0.24, 6),
    chamber: finish('#ba7234', 0.47, 0.19, 8),
    pin: finish(tier === 4 ? '#c3fff4' : '#fff0bc', 0.11, 0.19, 4),
    amber: finish('#ffab54', 0.17, 0.24, 1.85),
  };
}
export type Kit = ReturnType<typeof palette>;

/**
 * Build one instanced solid per moving part. Surface properties travel in vertex
 * attributes so a group of bearings, housings and lamps needs only one draw.
 */
export class Assembly {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly properties: number[] = [];
  private readonly details: number[] = [];

  private vertex(v: Point, n: Point, m: Finish, uv: Detail) {
    this.positions.push(v.x, v.y, v.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(m.tint.r, m.tint.g, m.tint.b);
    this.properties.push(m.metallic, m.rough, m.lit);
    this.details.push(...uv);
  }

  tri(a: Point, b: Point, c: Point, mat: Finish) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-18) return;
    n.normalize();
    this.vertex(a, n, mat, blank);
    this.vertex(b, n, mat, blank);
    this.vertex(c, n, mat, blank);
  }

  quad(a: Point, b: Point, c: Point, d: Point, mat: Finish, normals?: Point[], uv?: Detail[]) {
    const corners = [a, b, c, d];
    // The two triangles can differ in slope on a chamfered shoulder.
    for (const [i, j] of [
      [1, 2],
      [2, 3],
    ]) {
      const faceNormal = normals?.[0] ?? corners[i].clone().sub(a).cross(corners[j].clone().sub(a)).normalize();
      for (const k of [0, i, j]) this.vertex(corners[k], normals?.[k] ?? faceNormal, mat, uv?.[k] ?? blank);
    }
  }

  /** A turned section, described in (radius, depth) CCW order, with turned normals. */
  turn(profile: Face[], a0: number, a1: number, steps: number, xf?: THREE.Matrix4) {
    const point = (t: number, r: number, z: number) => {
      const v = radial(t, r, z);
      return xf ? v.applyMatrix4(xf) : v;
    };
    const normal = (t: number, r: number, z: number) => {
      const n = radial(t, r, z).normalize();
      return xf ? n.transformDirection(xf) : n;
    };
    for (let i = 0; i < profile.length; i++) {
      const [r, z, m] = profile[i];
      const [R, Z] = profile[(i + 1) % profile.length];
      for (let j = 0; j < steps; j++) {
        const a = THREE.MathUtils.lerp(a0, a1, j / steps);
        const b = THREE.MathUtils.lerp(a0, a1, (j + 1) / steps);
        const na = normal(a, Z - z, r - R);
        const nb = normal(b, Z - z, r - R);
        const u = j / steps,
          v = (j + 1) / steps;
        const detail: Detail[] | undefined =
          !xf && r === R && Z > z
            ? [
                [u, -1, 3],
                [v, -1, 3],
                [v, 1, 3],
                [u, 1, 3],
              ]
            : undefined;
        this.quad(point(a, r, z), point(b, r, z), point(b, R, Z), point(a, R, Z), m, [na, nb, nb, na], detail);
      }
    }
  }

  /**
   * A beveled inspection panel on either face of a race. The two depth
   * surfaces close against the underlying dark band. UVs are local to
   * each manufactured panel for the countersinks and calibration marks.
   */
  panel(
    r: number,
    w: number,
    z: number,
    start: number,
    end: number,
    steps: number,
    chamfer: number,
    face: Finish,
    edge: Finish,
    code: 0 | 1 = 0,
    rake = 0,
  ) {
    const side = Math.sign(z);
    const surface = (u: number, v: number, cut: number, lift: number) => {
      const angle = THREE.MathUtils.lerp(start + cut / r, end - cut / r, u) + (v * rake) / r;
      return radial(angle, r + v * (w - cut), z + side * lift);
    };
    const put = (points: Point[], mat: Finish, uv?: Detail[]) => {
      const [a, b, c, d] = side > 0 ? points : points.reverse();
      this.quad(a, b, c, d, mat, undefined, side > 0 ? uv : uv?.reverse());
    };
    const top = (u: number, v: number) => surface(u, v, chamfer, chamfer * 0.66);
    const base = (u: number, v: number) => surface(u, v, 0, 0);
    for (let i = 0; i < steps; i++) {
      const u = i / steps,
        v = (i + 1) / steps;
      put([top(u, -1), top(u, 1), top(v, 1), top(v, -1)], face, [
        [u, -1, code],
        [u, 1, code],
        [v, 1, code],
        [v, -1, code],
      ]);
      for (const side of [-1, 1]) {
        const strip = [base(u, side), base(v, side), top(v, side), top(u, side)];
        put(side === 1 ? strip : strip.reverse(), edge);
      }
    }
    for (const u of [0, 1]) {
      const cap = [base(u, -1), base(u, 1), top(u, 1), top(u, -1)];
      put(u === 0 ? cap : cap.reverse(), edge);
    }
  }

  /** Contact faces buried in the casting need no end caps. */
  stud(a: Point, b: Point, r: number, mat: Finish, sides = 8, R = r) {
    this.axle(a, b, r, mat, sides, R, 'tip');
  }

  /** Radially symmetric components with independently sized front and rear faces. */
  axle(a: Point, b: Point, r: number, mat: Finish, sides = 8, R = r, capped: boolean | 'tip' = true) {
    const axis = b.clone().sub(a).normalize();
    const slope = (r - R) / b.distanceTo(a);
    const tangent = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.91 ? vector(0, 0, 1) : vector(0, 1, 0))
      .normalize();
    const bitangent = axis.clone().cross(tangent).normalize();
    const dir = (i: number) =>
      tangent
        .clone()
        .multiplyScalar(Math.cos((TAU * i) / sides))
        .addScaledVector(bitangent, Math.sin((TAU * i) / sides));
    const first = a.clone().addScaledVector(tangent, r);
    const last = b.clone().addScaledVector(tangent, R);
    for (let i = 0; i < sides; i++) {
      const x = dir(i),
        y = dir(i + 1);
      const A = a.clone().addScaledVector(x, r),
        B = a.clone().addScaledVector(y, r);
      const C = b.clone().addScaledVector(y, R),
        D = b.clone().addScaledVector(x, R);
      const nx = x.addScaledVector(axis, slope).normalize(),
        ny = y.addScaledVector(axis, slope).normalize();
      this.quad(A, B, C, D, mat, sides < 8 ? undefined : [nx, ny, ny, nx]);
      if (capped && i > 0 && i < sides - 1) {
        if (capped === true) this.tri(first, B, A, mat);
        this.tri(last, D, C, mat);
      }
    }
  }

  block(center: Point, w: number, h: number, d: number, mat: Finish, rot?: THREE.Matrix4) {
    const box: Point[] = [];
    for (let bit = 0; bit < 8; bit++) {
      const v = vector(bit & 1 ? w / 2 : -w / 2, bit & 2 ? h / 2 : -h / 2, bit & 4 ? d / 2 : -d / 2);
      if (rot) v.applyMatrix4(rot);
      box.push(v.add(center));
    }
    for (const [a, b, c, d1] of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 6, 7, 3],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
    ]) {
      this.quad(box[a], box[b], box[c], box[d1], mat);
    }
  }

  /** Extrude a CCW outline along local Z, with an optional chimney through it. */
  shell(outline: number[][], z: number, thickness: number, mat: Finish, chamfer: number, hole?: number[][]) {
    const route = (path: THREE.Path, points: number[][]) => {
      path.moveTo(points[0][0], points[0][1]);
      for (const [x, y] of points.slice(1)) path.lineTo(x, y);
      path.closePath();
    };
    const shape = new THREE.Shape();
    route(shape, outline);
    if (hole) {
      const path = new THREE.Path();
      route(path, hole);
      shape.holes.push(path);
    }
    const part = new THREE.ExtrudeGeometry(shape, {
      depth: thickness - 2 * chamfer,
      bevelEnabled: chamfer > 0,
      bevelThickness: chamfer,
      bevelSize: chamfer,
      bevelSegments: 1,
      steps: 1,
      curveSegments: 1,
    });
    const positions = part.getAttribute('position');
    const normals = part.getAttribute('normal');
    for (let i = 0; i < positions.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(positions, i);
      v.z += z - thickness / 2 + chamfer;
      this.vertex(v, new THREE.Vector3().fromBufferAttribute(normals, i), mat, blank);
    }
    part.dispose();
  }

  mount(parent: THREE.Group, name: string, material: THREE.MeshStandardMaterial, copies?: THREE.Matrix4[]) {
    const geometry = new THREE.BufferGeometry();
    for (const [attribute, data] of [
      ['position', this.positions],
      ['normal', this.normals],
      ['color', this.colors],
      ['machining', this.properties],
      ['panel', this.details],
    ] as const)
      geometry.setAttribute(attribute, new THREE.Float32BufferAttribute(data, 3));
    const mesh = copies
      ? new THREE.InstancedMesh(geometry, material, copies.length)
      : new THREE.Mesh(geometry, material);
    if (copies && mesh instanceof THREE.InstancedMesh) {
      copies.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.computeBoundingSphere();
    }
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}
