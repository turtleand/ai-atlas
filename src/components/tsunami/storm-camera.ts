import * as THREE from 'three';
import type { OrbitControls } from 'three-stdlib';
import { getWaveHeight } from './wave-field';
import type { SceneCaptureOptions } from './scene-utils';

export type CameraView = 'ship' | 'detail' | 'deck';
export type ShipTier = 1 | 2 | 3 | 4 | 5;

// Full rotation envelopes in scene units, with headroom for the tallest mast
// or the signal assembly. Detail is composed around the actual moving waterline.
export const framing = {
  1: {
    width: 7.03,
    height: 6.18,
    bearing: 0.17,
    polar: 1.33,
    focus: 0.38,
    heave: 0.794,
    near: 2.8,
    detail: { yaw: 0.68, distance: 0.59, focus: 0.26, heave: 0.94 },
  },
  2: {
    width: 4.81,
    height: 5.95,
    bearing: 0.026,
    polar: 1.4,
    focus: 1.035,
    heave: 0.784,
    near: 2.12,
    detail: { yaw: -0.42, distance: 0.61, focus: 0.53, heave: 0.9 },
  },
  3: {
    width: 10.94,
    height: 11.06,
    bearing: 0.206,
    polar: 1.406,
    focus: 2.685,
    heave: 0.687,
    near: 4.42,
    detail: { yaw: 0.48, distance: 0.648, focus: 1.21, heave: 0.796 },
  },
  4: {
    width: 10.37,
    height: 10.6,
    bearing: 0.092,
    polar: 1.36,
    focus: 2.96,
    heave: 0,
    near: 5.38,
    detail: { yaw: -0.42, distance: 0.61, focus: 2.7, heave: 0 },
  },
  5: {
    width: 16.68,
    height: 17.65,
    bearing: 0.05,
    polar: 1.34,
    focus: 5.42,
    heave: 0,
    near: 8.4,
    detail: { yaw: 0.31, distance: 0.59, focus: 4.7, heave: 0 },
  },
};

export function fitCamera(
  tier: ShipTier,
  fov: number,
  aspect: number,
  view: CameraView,
  capture: SceneCaptureOptions,
) {
  const shot = framing[tier];
  const radius = Math.max(shot.height, shot.width / aspect) / (2 * Math.tan((fov * Math.PI) / 360));
  const offset = new THREE.Vector3().setFromSphericalCoords(radius, shot.polar, shot.bearing);
  const focus = new THREE.Vector3(0, shot.focus, 0);
  if (view === 'detail') {
    offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, shot.detail.yaw).multiplyScalar(shot.detail.distance);
    focus.y = shot.detail.focus;
  }
  if (view === 'deck') offset.setFromSphericalCoords(radius, 0.66, tier === 2 ? -0.42 : 0.77);
  if (capture.time !== undefined) {
    offset.multiplyScalar(1 / capture.zoom);
    if (capture.angle !== undefined) offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, capture.angle);
    if (capture.polar !== undefined) {
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.phi = capture.polar;
      offset.setFromSpherical(spherical);
    }
  }
  return { position: offset.add(focus), focus };
}

// Keep the original composition around Home. After an orbit, place the
// next bolt at the same angle relative to the new view. The sky measures
// azimuth from -Z, opposite to the camera's spherical offset.
export function headlineAzimuth(front: number, bearing: number, position: Pick<THREE.Vector3, 'x' | 'z'>) {
  const delta = bearing - Math.atan2(position.x, position.z);
  const drift = Math.atan2(Math.sin(delta), Math.cos(delta));
  return Math.abs(drift) < 0.08 ? front : front + drift;
}

// Follow the support plane without accumulating offsets in the user's orbit.
// Estimate incoming crests from crossSea in maritime.glsl with a margin for
// ripples. A smooth lift avoids a hard camera stop at the top of a wave.
export function followSea(
  camera: THREE.Camera,
  focus: THREE.Vector3,
  controls: OrbitControls,
  tier: ShipTier,
  view: CameraView,
  t: number,
  intensity: number,
  calmRadius: number,
) {
  const pos = controls.object.position;
  const shot = framing[tier];
  const heave = getWaveHeight(0, 0, t, intensity) * (view === 'detail' ? shot.detail.heave : shot.heave);
  camera.position.copy(pos);
  camera.position.y += heave;
  focus.copy(controls.target);
  focus.y += heave;
  const { x, z } = pos;
  const sea = getWaveHeight(x, z, t, intensity, calmRadius);
  const gale = THREE.MathUtils.clamp((intensity - 0.725) / 1.2, 0, 1);
  const p = (-x * 0.41 + z * 0.91) * 0.397 - t * 1.23;
  const q = (x * 0.5 + z * 0.866) * 0.564 - t * 1.47 + 1.39;
  const r = (-x * 0.85 + z * 0.526) * 0.761 - t * 1.7 + 0.76;
  const s = (-x * 0.16 + z * 0.987) * 0.312 - t * 1.09 + 2.5;
  const incoming =
    0.33 * (Math.sin(p) - 0.18 * Math.cos(2 * p)) + 0.173 * Math.sin(q) + 0.112 * Math.sin(r) + 0.27 * Math.sin(s);
  const crest =
    Math.max(0, incoming) * 1.22 * (0.41 + 1.15 * gale) * THREE.MathUtils.smoothstep(Math.hypot(x, z), 3.5, 14);
  const safety = 0.32 + gale * 0.34;
  camera.position.y += Math.log1p(Math.exp(6 * (sea + crest + safety - camera.position.y))) / 6;
  camera.lookAt(focus);
}

export function adjustOrbit(controls: OrbitControls, key: string) {
  const delta = controls.object.position.clone().sub(controls.target);
  const sphere = new THREE.Spherical().setFromVector3(delta);
  switch (key) {
    case 'ArrowRight':
      sphere.theta += 0.14;
      break;
    case 'ArrowLeft':
      sphere.theta -= 0.14;
      break;
    case 'ArrowUp':
      sphere.phi -= 0.09;
      break;
    case 'ArrowDown':
      sphere.phi += 0.09;
      break;
    case '+':
    case '=':
      sphere.radius *= 0.89;
      break;
    case '-':
      sphere.radius *= 1.12;
      break;
    default:
      return false;
  }
  controls.object.position.copy(delta.setFromSpherical(sphere).add(controls.target));
  controls.update();
  return true;
}
