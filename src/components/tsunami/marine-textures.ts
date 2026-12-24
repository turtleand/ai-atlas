import * as THREE from 'three';

// Cached CPU tiles, distinct GPU resources for each disposable vessel. Every
// pattern repeats seamlessly. Colour never carries a baked-in light direction.
const size = 256;
const count = size * size;
const tau = Math.PI * 2;
const tile = (x: number, y: number) => ((y & 255) << 8) | (x & 255);
const byte = (n: number) => Math.min(255, Math.max(0, n + 0.5)) | 0;
type Surface = { albedo: Uint8Array; normal: Uint8Array };

function seedStream() {
  let s = 0x2fd3e91;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Band-limited, periodic noise. Aspect ratio controls the direction of wear. */
function noise(rng: () => number, nx: number, ny: number) {
  const lattice = Float32Array.from({ length: nx * ny }, () => rng() * 2 - 1);
  const out = new Float32Array(count);
  for (let y = 0; y < size; ++y) {
    const v = (y * ny) / size;
    const j = Math.floor(v);
    const lo = j * nx;
    const hi = ((j + 1) % ny) * nx;
    const fy = (v - j) ** 2 * (3 - 2 * (v - j));
    for (let x = 0; x < size; ++x) {
      const u = (x * nx) / size;
      const i = Math.floor(u);
      const ii = (i + 1) % nx;
      const fx = (u - i) ** 2 * (3 - 2 * (u - i));
      const a = lattice[lo + i] + (lattice[lo + ii] - lattice[lo + i]) * fx;
      const b = lattice[hi + i] + (lattice[hi + ii] - lattice[hi + i]) * fx;
      out[y * size + x] = a + (b - a) * fy;
    }
  }
  return out;
}

function relief(height: Float32Array, albedo: Uint8Array): Surface {
  const normal = new Uint8Array(count * 4);
  for (let j = 0; j < count; j++) {
    const x = j % size,
      y = j >>> 8;
    const u = height[tile(x - 1, y)] - height[tile(x + 1, y)];
    const v = height[tile(x, y - 1)] - height[tile(x, y + 1)];
    const scale = 127 / Math.sqrt(1 + u * u + v * v);
    normal[4 * j] = byte(128 + u * scale);
    normal[4 * j + 1] = byte(128 + v * scale);
    normal[4 * j + 2] = byte(128 + scale);
    normal[4 * j + 3] = 255;
  }
  return { albedo, normal };
}

function bake() {
  const rng = seedStream();
  const swell = noise(rng, 5, 7);
  const patches = noise(rng, 11, 9);
  const n1 = noise(rng, 19, 18);
  const n2 = noise(rng, 41, 41);
  const n3 = noise(rng, 86, 105);
  const long = noise(rng, 4, 33);
  const split = noise(rng, 14, 196);
  const band = noise(rng, 6, 74);
  const end = noise(rng, 52, 8);
  const scratches = new Uint8Array(count);
  const drops = new Uint8Array(count);
  for (let i = 0; i < 1380; i++) {
    const x = rng() * size,
      y = rng() * size;
    const slope = (rng() - 0.5) * (i % 3 ? 0.12 : 1.8);
    const length = 1 + 52 * rng() ** 3;
    for (let u = 0; u < length; u++) {
      const id = tile(Math.floor(x + u), Math.floor(y + u * slope));
      scratches[id] = Math.max(scratches[id], byte(200 * Math.sin((Math.PI * u) / length) * (0.4 + 0.6 * rng())));
    }
  }
  // Contact angles vary: pinpricks, standing droplets and the occasional run.
  for (let i = 0; i < 730; i++) {
    const x = Math.floor(rng() * size),
      y = Math.floor(rng() * size);
    const r = 0.62 + 3.1 * rng() ** 5;
    const h = r * (1 + 1.2 * rng() ** 7);
    for (let j = -Math.floor(h); j <= h; j++) {
      for (let k = -Math.floor(r); k <= r; k++) {
        const id = tile(x + k, y + j);
        const b = Math.max(0, 1 - (k * k) / (r * r) - (j * j) / (h * h));
        drops[id] = Math.max(drops[id], byte(Math.sqrt(b) * Math.min(245, r * 74)));
      }
    }
  }
  const sea = new Uint8Array(4 * count);
  const timber = new Uint8Array(4 * count),
    oak = new Float32Array(count);
  const sail = new Uint8Array(4 * count),
    yarn = new Float32Array(count);
  const alloy = new Uint8Array(4 * count),
    polish = new Float32Array(count);
  for (let j = 0; j < count; j++) {
    const x = j % size,
      y = j >>> 8,
      i = 4 * j;
    const u = x / size,
      v = y / size;
    const fine = rng() * 2 - 1;
    const seaSalt = 0.33 * swell[j] + 0.24 * patches[j] + 0.19 * n1[j] + 0.15 * n2[j] + 0.13 * n3[j] + 0.12 * fine;
    sea[i] = byte(128 + 208 * seaSalt);
    sea[i + 1] = byte(192 + 35 * n1[j] + 17 * n2[j] + 13 * fine);
    sea[i + 2] = scratches[j];
    sea[i + 3] = drops[j];

    // Quarter-sawn timber. The medullary rays bend with the earlywood bands.
    const w =
      v * 25 +
      0.33 * Math.sin(tau * (u + 0.37 * Math.sin(3 * tau * v))) +
      0.85 * swell[j] +
      0.36 * patches[j] +
      0.12 * long[j];
    const early = Math.sin(tau * w);
    const late = Math.max(0, early) ** 7;
    const cracks = Math.max(0, -split[j] - 0.43) * Math.max(0, 0.47 - band[j]);
    const stripe =
      14 * long[j] + 12 * band[j] + 17 * split[j] + 5 * early - 9 * late - 40 * cracks + 11 * seaSalt + 5 * fine;
    timber[i] = byte(219 + stripe);
    timber[i + 1] = byte(216 + stripe * 1.06 - 4 * patches[j]);
    timber[i + 2] = byte(210 + stripe * 1.14 - 9 * patches[j]);
    timber[i + 3] = 255;
    oak[j] = 0.19 * long[j] + 0.12 * band[j] - 0.095 * late + 0.09 * split[j] - 0.24 * cracks + 0.033 * fine;

    // Interlaced threads with a small twist and variations in yarn thickness.
    const warp = Math.cos(Math.PI * (x * 0.25 + 0.15 * end[j]));
    const weft = Math.cos(Math.PI * (y * 0.25 + 0.2 * band[j]));
    const loop = warp * weft;
    const fiber = 10 * loop + 4 * (warp * warp + weft * weft) + 5 * fine + 6 * (end[j] + band[j]) + 10 * seaSalt;
    sail[i] = byte(233 + fiber);
    sail[i + 1] = byte(232 + fiber);
    sail[i + 2] = byte(229 + fiber * 1.07);
    sail[i + 3] = 255;
    yarn[j] = 0.2 * loop + 0.06 * (warp * warp + weft * weft) + 0.042 * fine + 0.05 * band[j];

    const scar = scratches[j] / 255;
    const metal = 225 + 11 * split[j] + 18 * seaSalt - 30 * scar + 5 * fine;
    alloy[i] = byte(metal - 5 * swell[j]);
    alloy[i + 1] = byte(metal);
    alloy[i + 2] = byte(metal + 3 * swell[j]);
    alloy[i + 3] = 255;
    polish[j] = 0.046 * split[j] + 0.015 * fine - 0.085 * scar + 0.075 * seaSalt;
  }
  return { sea, oak: relief(oak, timber), yarn: relief(yarn, sail), metal: relief(polish, alloy) };
}

let pixels: ReturnType<typeof bake> | undefined;

export function marineTextures() {
  const data = (pixels ??= bake());
  function texture(name: string, texels: Uint8Array, color = false) {
    const tile = new THREE.DataTexture(texels, size, size, THREE.RGBAFormat);
    tile.name = name;
    tile.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.magFilter = THREE.LinearFilter;
    tile.minFilter = THREE.LinearMipmapLinearFilter;
    tile.generateMipmaps = true;
    tile.anisotropy = 4;
    tile.needsUpdate = true;
    return tile;
  }
  const roughnessMap = texture('salt, roughness, scratches and droplets', data.sea);
  function layer(name: string, fields: Surface) {
    return {
      map: texture(name + ' albedo', fields.albedo, true),
      normalMap: texture(name + ' normal', fields.normal),
      roughnessMap,
    };
  }
  return {
    timber: layer('quarter-sawn oak', data.oak),
    cloth: layer('crosswoven flax', data.yarn),
    alloy: layer('rolled alloy', data.metal),
  };
}
