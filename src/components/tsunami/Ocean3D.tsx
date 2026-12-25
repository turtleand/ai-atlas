import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import { getLightningEnvelope, LIGHTNING_PERIOD } from './scene-utils';
import { framing, headlineAzimuth } from './storm-camera';
import type { HeadlineState } from './thunderclap/headlines';
import type { ShipTier } from './storm-camera';
import { getWaveHeight } from './wave-field';
import { supportedSamples } from './sea/quality';
import { createSea, lightVector, MOON_BEARING, MOON_COLOR } from './sea/world';
import type { SeaMaps } from './sea/world';
import night from './sea/moon.webp';
import aft from './sea/leeward.webp';
import foam from './sea/foam.webp';

// Keep downloads scoped to one attempt. A failed image must not leave a
// rejected Suspense cache entry around for the next Retry scene action.
export function useSeaMaps(onFailure: () => void) {
  const [maps, setMaps] = useState<SeaMaps | null>(null);
  useEffect(() => {
    let active = true;
    let loaded = 0;
    const loader = new T.TextureLoader();
    const load = (url: string) =>
      loader.load(
        url,
        () => {
          if (active && ++loaded === 3) setMaps(images);
        },
        undefined,
        () => {
          if (active) onFailure();
        },
      );
    const images = { noise: load(foam), cloud: load(night), rear: load(aft) };
    images.rear.colorSpace = images.cloud.colorSpace = T.SRGBColorSpace;
    images.noise.wrapT = images.noise.wrapS = T.RepeatWrapping;
    images.noise.anisotropy = 4;
    return () => {
      active = false;
      for (const texture of Object.values(images)) texture.dispose();
    };
  }, [onFailure]);
  return maps;
}

type SeaProps = {
  maps: SeaMaps;
  tier: ShipTier;
  intensity: number;
  radius: number;
  time: T.IUniform<number>;
  load: T.IUniform<number>;
  reduced: boolean;
  still: boolean;
  strike: boolean;
  lowQuality: boolean;
  firstHeadlineCycle: number;
  onHeadline: (index: HeadlineState) => void;
  onReady: () => void;
  onFailure: () => void;
};

export function Ocean3D({
  maps,
  tier,
  intensity,
  radius,
  time,
  load,
  reduced,
  still,
  strike,
  lowQuality,
  firstHeadlineCycle,
  onHeadline,
  onReady,
  onFailure,
}: SeaProps) {
  const { scene, gl, size, invalidate } = useThree();
  const sea = useRef<ReturnType<typeof createSea> | null>(null);
  const currentHeadline = useRef<HeadlineState>(-1);
  const bolt = useRef<number | null>(null);
  const flash = useRef<T.DirectionalLight>(null);
  const key = useRef<T.DirectionalLight>(null);
  const portrait = 1 - T.MathUtils.smoothstep(size.width / size.height, 0.64, 1.14);
  const bearing = framing[tier].bearing;
  // Keep the moon in the composition on a tall phone. Rotate sky, shadows
  // and the environment map around the same axis.
  const orientation = portrait * (-0.205 - bearing - MOON_BEARING);
  const keyDir = lightVector(MOON_BEARING + orientation).multiplyScalar(19);

  useLayoutEffect(() => {
    const samples = lowQuality ? 0 : supportedSamples(gl.getContext() as WebGL2RenderingContext);
    const world = createSea(maps, samples);
    world.headline.loadFonts(invalidate);
    scene.add(world.group);
    sea.current = world;
    return () => {
      sea.current = null;
      world.dispose();
    };
  }, [maps, gl, scene, lowQuality, invalidate]);

  useLayoutEffect(() => {
    const world = sea.current;
    if (!world) return;
    const env = world.environment(gl, orientation);
    const previous = scene.environment;
    const brightness = scene.environmentIntensity;
    scene.environment = env.texture;
    scene.environmentIntensity = 0.78;
    return () => {
      scene.environment = previous;
      scene.environmentIntensity = brightness;
      env.dispose();
    };
  }, [gl, scene, maps, orientation, lowQuality]);

  useLayoutEffect(() => {
    // The reflection uses the last shadow map. Request a second frame after
    // a still pose changes, then let the GPU idle until the next interaction.
    if (still) invalidate(2);
  }, [invalidate, still, tier, intensity, strike, orientation, time, firstHeadlineCycle]);

  useFrame(({ camera }) => {
    const world = sea.current;
    if (!world) return;
    const u = world.uniforms;
    const t = time.value;
    const submerged =
      getWaveHeight(camera.position.x, camera.position.z, t, intensity, radius) - camera.position.y;
    u.uUnder.value = T.MathUtils.smoothstep(submerged, -0.16, 0.025);
    u.uLine.value = getWaveHeight(0, 0, t, intensity, radius);
    u.uTime.value = t;
    u.uTier.value = tier;
    u.uStormIntensity.value = intensity;
    u.uSeaLoad.value = load.value;
    u.uGale.value = T.MathUtils.clamp((intensity - 0.725) / 1.2, 0, 1);
    u.uCalmRadius.value = radius;
    u.uPixelHeight.value = gl.domElement.height;
    const pulse = strike ? 0.94 : reduced ? 0 : getLightningEnvelope(t) * (0.38 + 0.62 * u.uGale.value);
    u.uFlash.value = pulse;
    const front = T.MathUtils.lerp(0.345 - bearing * 0.51, 0.206 - bearing, portrait);
    // Choose a site once per live headline and keep it fixed in the world
    // through the flash, even while orbiting. Other weather keeps its path.
    const cycle = Math.floor(t / LIGHTNING_PERIOD);
    if (!pulse || strike || cycle < firstHeadlineCycle) bolt.current = null;
    else bolt.current ??= headlineAzimuth(front, bearing, camera.position);
    const site = bolt.current ?? [front, -1.75, 2.64][cycle % 3];
    lightVector(site, 0.16, u.uFlashDirection.value);
    if (flash.current) {
      flash.current.position.copy(u.uFlashDirection.value).multiplyScalar(25);
      flash.current.intensity = pulse * 1.92;
    }
    // Only transitions need a React render. The mask, sparks and reflected
    // light stay on the existing render loop, driven by this same clock.
    const line = world.headline.update(gl, camera, t, firstHeadlineCycle);
    if (line !== currentHeadline.current) {
      currentHeadline.current = line;
      onHeadline(line);
    }
    if (key.current) key.current.intensity = 2.07 * (1.05 - u.uGale.value * 0.14);
  }, -0.4);

  useDisplayPass(sea, onReady, onFailure);

  const shadowSize = lowQuality ? 1024 : 2048;
  return (
    <>
      <ambientLight layers-mask={5} intensity={0.055} />
      <hemisphereLight layers-mask={5} args={[0x7086b5, 0x112327, 0.59]} />
      <directionalLight
        layers-mask={5}
        ref={key}
        position={keyDir}
        color={MOON_COLOR}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.00008}
        shadow-normalBias={0.009}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={12}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={42}
        shadow-radius={2.4}
      />
      <directionalLight
        layers-mask={5}
        position={[8, 10, 5]}
        color={0x879bb9}
        intensity={1.13 * [0, 2.4, 1.69, 1.22, 1, 1][tier]}
      />
      <directionalLight layers-mask={5} ref={flash} color="#c5dfff" intensity={0} />
    </>
  );
}

type DisplayPass = Pick<ReturnType<typeof createSea>, 'render'>;

export function useDisplayPass(
  sea: React.RefObject<DisplayPass | null>,
  onReady: () => void,
  onFailure: () => void,
) {
  const first = useRef(true);
  const failed = useRef(false);
  // Priority 1 takes over display rendering after the ship has moved. Only the
  // last pass writes to the canvas. Shadow, mirror and warm-up passes must
  // never hide the loading state or start the headlines.
  useFrame(({ camera, gl, scene }) => {
    if (failed.current || !sea.current) return;
    try {
      sea.current.render(gl, scene, camera);
      if (first.current && !gl.getRenderTarget() && !gl.getScissorTest() && !gl.getContext().isContextLost()) {
        first.current = false;
        onReady();
      }
    } catch (error) {
      failed.current = true;
      if (import.meta.env.DEV) console.error('Storm rendering failed', error);
      onFailure();
    }
  }, 1);
}
