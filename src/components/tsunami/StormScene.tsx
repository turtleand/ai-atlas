import { useMemo, useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { TOUCH } from 'three';
import { Ocean3D, useSeaMaps } from './Ocean3D';
import { Ship3D } from './Ship3D';
import { LightningHeadlines } from './LightningHeadlines';
import { firstFrame, type HeadlineState } from './thunderclap/headlines';
import { clearSceneParameter, useSceneCaptureOptions, usePageVisible, useReducedMotion } from './scene-utils';
import { getWaveHeight } from './wave-field';

import type { OrbitControls as Controls } from 'three-stdlib';
import { adjustOrbit, fitCamera, followSea, framing } from './storm-camera';
import type { CameraView, ShipTier } from './storm-camera';
import { pixelRatio } from './sea/quality';
import { STILL_TIME } from './sea/world';
import { SceneControls } from './SceneControls';
import { PEAK_DAY, TSUNAMI_EVENTS } from '../../data/tsunami-data';

type Shot = { view: CameraView };

function CameraController({
  tier,
  controlsRef,
  intensity,
  calmRadius,
  time,
  shot,
}: {
  tier: ShipTier;
  controlsRef: React.RefObject<Controls | null>;
  intensity: number;
  calmRadius: number;
  time: THREE.IUniform<number>;
  shot: Shot;
}) {
  const { camera, size, invalidate } = useThree();
  const capture = useSceneCaptureOptions();
  const focus = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!controls || !size.width || !size.height) return;
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const fit = fitCamera(tier, fov, size.width / size.height, shot.view, capture);
    // Flush pointer inertia before setting an exact new view.
    const { enableDamping, autoRotate } = controls;
    controls.enableDamping = controls.autoRotate = false;
    controls.update();
    controls.target.copy(fit.focus);
    controls.object.position.copy(fit.position);
    controls.update();
    controls.enableDamping = enableDamping;
    controls.autoRotate = autoRotate;
    invalidate(2);
  }, [tier, shot, size.width, size.height, camera, controlsRef, capture, invalidate]);

  // OrbitControls updates the requested camera at -1. Apply heave only to the
  // optical camera, before weather, boat, reflected and main passes read it.
  useFrame(() => {
    const controls = controlsRef.current;
    if (controls) followSea(camera, focus, controls, tier, shot.view, time.value, intensity, calmRadius);
  }, -0.8);
  return null;
}

function SceneTime({
  timeUniform,
  seaLoad,
  captureTime,
  paused,
  calmRadius,
  stormIntensity,
}: {
  timeUniform: THREE.IUniform<number>;
  seaLoad: THREE.IUniform<number>;
  captureTime?: number;
  paused: boolean;
  calmRadius: number;
  stormIntensity: number;
}) {
  useFrame((_state, delta) => {
    if (captureTime !== undefined) timeUniform.value = captureTime;
    else if (!paused) timeUniform.value += Math.min(delta, 0.05);
    if (calmRadius === 0) {
      seaLoad.value = 0;
      return;
    }
    // Sample the incoming swell outside the calm eye before it is attenuated.
    const time = timeUniform.value;
    const primary = getWaveHeight(calmRadius * 0.28, -calmRadius, time, stormIntensity);
    const secondary = getWaveHeight(-calmRadius * 0.91, -calmRadius * 0.61, time, stormIntensity);
    seaLoad.value = THREE.MathUtils.smoothstep(primary * 0.68 + secondary * 0.32, -0.4, 1.65);
  }, -2);
  return null;
}

function SceneTelemetry({
  tier,
  controlsRef,
  wavePercent,
  quality,
  reducedMotion,
}: {
  tier: number;
  wavePercent: number;
  quality: string;
  reducedMotion: boolean;
  controlsRef: React.RefObject<Controls | null>;
}) {
  const sample = useRef({ elapsed: 0, frames: 0 });
  const history = useRef<number[]>([]);
  const lastTier = useRef(tier);
  type Resources = { calls: number; triangles: number; geometries: number; textures: number; programs: number };
  type Entry = {
    id: number;
    tier: number;
    entryDeltaMs: number;
    startedAt: number;
    samples: number[];
    resources: { first: Resources; last: Resources; peak: Resources } | null;
  };
  const entries = useRef<Entry[]>([]);
  const activeEntry = useRef<Entry | null>(null);
  const pendingRender = useRef<Entry | null>(null);
  const nextEntryId = useRef(1);
  const lastCallbackTime = useRef<number | null>(null);

  useFrame(({ gl, camera }, initialDelta) => {
    if (!import.meta.env.DEV) return;
    // Measure callback cadence independently of consumers of Three's clock.
    // getElapsedTime() also resets Clock.oldTime and can shorten R3F's delta.
    const callbackTime = performance.now();
    const delta =
      lastCallbackTime.current === null ? initialDelta : (callbackTime - lastCallbackTime.current) / 1000;
    lastCallbackTime.current = callbackTime;
    // Count every pass, including selective model shadows.
    const rendered = { ...gl.info.render };
    gl.info.reset();

    const resources: Resources = {
      calls: rendered.calls,
      triangles: rendered.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs: gl.info.programs?.length ?? 0,
    };
    // useFrame runs before rendering. Attribute the incoming delta and pass
    // counts to the entry rendered after the previous callback, so the first
    // shader-compilation stall is retained on the next frame of its own tier.
    const completedRender = pendingRender.current;
    let entryCompleted = false;
    if (completedRender && completedRender.samples.length < 120) {
      completedRender.samples.push(delta * 1000);
      if (!completedRender.resources) {
        completedRender.resources = { first: { ...resources }, last: { ...resources }, peak: { ...resources } };
      } else {
        completedRender.resources.last = { ...resources };
        for (const key of Object.keys(resources) as Array<keyof Resources>) {
          completedRender.resources.peak[key] = Math.max(completedRender.resources.peak[key], resources[key]);
        }
      }
      entryCompleted = completedRender.samples.length === 120;
    }

    const enteredTier = activeEntry.current === null || lastTier.current !== tier;
    if (enteredTier) {
      history.current = [];
      sample.current = { elapsed: 0, frames: 0 };
      lastTier.current = tier;
      activeEntry.current = {
        id: nextEntryId.current++,
        tier,
        entryDeltaMs: delta * 1000,
        startedAt: performance.now(),
        samples: [],
        resources: null,
      };
      entries.current.push(activeEntry.current);
      if (entries.current.length > 12) entries.current.shift();
    }
    pendingRender.current = activeEntry.current;
    history.current.push(delta * 1000);
    if (history.current.length > 480) history.current.shift();
    sample.current.elapsed += delta;
    sample.current.frames += 1;
    if (sample.current.elapsed < 0.5 && !enteredTier && !entryCompleted) return;

    const frameMs = (sample.current.elapsed / sample.current.frames) * 1000;
    const target = controlsRef.current?.target as THREE.Vector3 | undefined;
    const metrics = {
      tier,
      sampledAt: new Date().toISOString(),
      sampleClock: 'performance.now callback intervals',
      userAgent: navigator.userAgent,
      quality,
      wavePercent,
      stormIntensity: 0.5 + wavePercent * 0.015,
      reducedMotion,
      entryAgeMs: performance.now() - (activeEntry.current?.startedAt ?? performance.now()),
      viewport: [window.innerWidth, window.innerHeight],
      rect: (() => {
        const r = document.querySelector('.storm-canvas-container')?.getBoundingClientRect();
        return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
      })(),
      samples: history.current.slice(),
      entries: entries.current,
      renderedTier: completedRender?.tier ?? null,
      dpr: gl.getPixelRatio(),
      renderer: (() => {
        const context = gl.getContext();
        const ext = context.getExtension('WEBGL_debug_renderer_info');
        return ext ? context.getParameter(ext.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER);
      })(),
      fps: 1000 / frameMs,
      frameMs,
      calls: rendered.calls,
      triangles: rendered.triangles,
      points: rendered.points,
      lines: rendered.lines,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs: gl.info.programs?.length ?? 0,
      camera: camera.position.toArray(),
      target: target?.toArray() ?? null,
    };

    const container = document.querySelector<HTMLElement>('.storm-canvas-container');
    if (container) {
      container.dataset.sceneMetrics = JSON.stringify(metrics);
      container.dataset.captureReady = history.current.length >= 60 ? String(tier) : '';
    }
    sample.current = { elapsed: 0, frames: 0 };
  });

  return null;
}

// The final canvas receives a full-screen quad. Sample the HDR scene once
// with MSAA in the lens pass, rather than allocating a second multisample buffer.
const contextOptions: WebGLContextAttributes = {
  alpha: true,
  antialias: false,
  powerPreference: 'high-performance',
};

export interface StormSceneProps {
  score: number;
  wavePercent: number;
  daysSinceStart: number;
  tier: number;
  previewTier: number | null;
  onPreview: (tier: number | null) => void;
  onDayChange: (day: number) => void;
  ready: boolean;
  onReady: () => void;
  onFailure: () => void;
}

export function StormScene(props: StormSceneProps) {
  const { wavePercent, daysSinceStart, ready, onReady, onFailure } = props;
  const tier = props.tier as ShipTier;
  const isMobile = useMemo(() => 'ontouchstart' in window || navigator.maxTouchPoints > 0, []);
  const controlsRef = useRef<Controls>(null);
  const sceneContainerRef = useRef<HTMLDivElement>(null);
  const orbit = useMemo(() => new THREE.PerspectiveCamera(isMobile ? 60 : 55, 1, 0.1, 1000), [isMobile]);
  const [maxSize, setMaxSize] = useState(4096);
  const [dpr, setDpr] = useState(1);

  const watchCanvas = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      // Obtain the same context Fiber will use, before its async setup. All
      // signed displacement and lighting targets need a renderable half float.
      try {
        const gl = canvas.getContext('webgl2', contextOptions);
        if (
          !gl ||
          (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
        ) {
          onFailure();
          return;
        }
        setMaxSize(Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)));
      } catch {
        onFailure();
        return;
      }
      canvas.addEventListener('webglcontextlost', onFailure);
      return () => canvas.removeEventListener('webglcontextlost', onFailure);
    },
    [onFailure],
  );

  useLayoutEffect(() => {
    const container = sceneContainerRef.current;
    if (!container || !window.ResizeObserver) return;
    const measure = () => {
      const { width, height } = container.getBoundingClientRect();
      setDpr(pixelRatio(width, height, maxSize, window.devicePixelRatio));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [maxSize]);

  const maps = useSeaMaps(onFailure);
  const reducedMotion = useReducedMotion();
  const visible = usePageVisible();
  const capture = useSceneCaptureOptions();
  const [paused, setPaused] = useState(() => new URLSearchParams(location.search).has('still'));
  const [playReduced, setPlayReduced] = useState(false);
  const [cinema, setCinema] = useState(() => new URLSearchParams(location.search).has('cinema'));
  const [tools, setTools] = useState(cinema);
  const [shot, setShot] = useState<Shot>({ view: 'ship' });
  const [strike, setStrike] = useState(false);
  const event =
    tools && daysSinceStart > 0 ? TSUNAMI_EVENTS.find((stop) => stop.day === daysSinceStart) : undefined;
  const sceneWavePercent = capture.wavePercent ?? wavePercent;
  const stormIntensity = 0.5 + sceneWavePercent * 0.015;
  const calmRadius = tier === 5 ? 11 : tier === 4 ? 5 : 0;
  // Each explicit seek gets a fresh clock. Pausing keeps the existing clock,
  // including any ship entry that is only partway through its animation.
  const [start, setStart] = useState(() => ({ time: paused || reducedMotion ? STILL_TIME : firstFrame }));
  const [headline, setHeadline] = useState<HeadlineState>(-1);
  const [reading, setReading] = useState(false);
  const time = useMemo(() => ({ value: capture.time ?? start.time }), [capture.time, start]);
  const seaLoad = useMemo(() => ({ value: 0 }), []);
  const still = paused || (reducedMotion && !playReduced) || capture.time !== undefined;
  const stationary = still || reading;
  // Leave camera photographs, dated timeline facts and captures unobstructed.
  const showHeadlines = ready && !event && !reducedMotion && capture.time === undefined;
  const firstHeadlineCycle = showHeadlines ? (start.time === firstFrame ? 0 : 1) : Infinity;
  const [showHint, setShowHint] = useState(false);
  const hintTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!reducedMotion) setPlayReduced(false);
  }, [reducedMotion]);

  useEffect(() => () => clearTimeout(hintTimeout.current), []);
  useEffect(() => {
    if (!isMobile || cinema) return;
    const viewport = sceneContainerRef.current?.querySelector<HTMLElement>('.storm-interaction-viewport');
    if (!viewport) return;
    // Reserve multi-touch only. Single-finger scrolling in the tracker is native.
    const reserveSceneGesture = (event: TouchEvent) => {
      if (event.touches.length >= 2 && event.cancelable) event.preventDefault();
    };
    viewport.addEventListener('touchstart', reserveSceneGesture, { passive: false });
    viewport.addEventListener('touchmove', reserveSceneGesture, { passive: false });
    return () => {
      viewport.removeEventListener('touchstart', reserveSceneGesture);
      viewport.removeEventListener('touchmove', reserveSceneGesture);
    };
  }, [isMobile, cinema]);

  function toggleCinema() {
    clearSceneParameter('cinema');
    setCinema(!cinema);
    setTools(!cinema);
    setShowHint(false);
    sceneContainerRef.current?.closest('.tsunami-scroll-wrapper')?.scrollTo(0, 0);
  }
  function togglePlay() {
    clearSceneParameter('still');
    setPaused(!still);
    setPlayReduced(still && reducedMotion);
    setStrike(false);
  }
  function freeze(lightning: boolean) {
    setPaused(true);
    setStrike(lightning);
    if (lightning) props.onDayChange(PEAK_DAY);
    setStart({ time: lightning ? 1.94 : STILL_TIME });
    setShot({ view: 'ship' });
  }
  function changeDay(day: number) {
    if (strike) freeze(false);
    props.onDayChange(day);
  }
  function keyDown(event: React.KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && (cinema || tools)) {
      if (cinema) toggleCinema();
      else setTools(false);
      sceneContainerRef.current?.focus({ preventScroll: true });
    } else if (event.target === sceneContainerRef.current) {
      const key = event.key;
      if (key === 'Home') setShot({ view: 'ship' });
      else if (key === ' ') {
        if (!event.repeat) togglePlay();
      } else if (key.toLowerCase() === 'd') setShot({ view: shot.view === 'deck' ? 'ship' : 'deck' });
      else if (key.toLowerCase() === 'h') setTools(!tools);
      else if (!controlsRef.current || !adjustOrbit(controlsRef.current, key)) return;
    } else return;
    event.preventDefault();
  }
  return (
    <div className={cinema && ready ? 'storm-frame storm-cinema' : 'storm-frame'} onKeyDown={keyDown}>
      <div
        className="storm-canvas-container"
        ref={sceneContainerRef}
        data-tier={tier}
        data-reduced-motion={reducedMotion}
        data-touch-input={isMobile}
        data-still={stationary}
        data-capture-mode={import.meta.env.DEV && capture.time !== undefined ? 'true' : undefined}
        tabIndex={ready ? 0 : -1}
        role="group"
        aria-label="3D vessel. Arrow keys orbit, plus and minus zoom, Home resets, D shows the deck, Space plays or pauses."
        onTouchStart={(event) => {
          clearTimeout(hintTimeout.current);
          const onWater = event.target instanceof Element && event.target.closest('.storm-interaction-viewport');
          if (onWater && !cinema && isMobile && event.touches.length === 1) {
            setShowHint(true);
            hintTimeout.current = setTimeout(() => setShowHint(false), 2000);
          } else setShowHint(false);
        }}
      >
        <Canvas
          ref={watchCanvas}
          shadows={{ type: THREE.PCFShadowMap }}
          className="storm-interaction-viewport"
          camera={{ position: [-3, 2.5, 8], fov: isMobile ? 60 : 55, near: 0.1, far: 1000 }}
          dpr={capture.lowQuality ? 1 : dpr}
          frameloop={!visible ? 'never' : stationary ? 'demand' : 'always'}
          gl={contextOptions}
          onCreated={({ gl }) => {
            if (import.meta.env.DEV) gl.info.autoReset = false;
            gl.debug.onShaderError = () => onFailure();
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.05;
            gl.outputColorSpace = THREE.SRGBColorSpace;
          }}
          style={{ touchAction: isMobile && !cinema ? 'pan-y' : 'none' }}
        >
          <color attach="background" args={['#071426']} />
          <fog attach="fog" args={['#172c3a', 30, 90]} />
          <SceneTime
            timeUniform={time}
            seaLoad={seaLoad}
            captureTime={capture.time}
            paused={stationary || !ready}
            calmRadius={calmRadius}
            stormIntensity={stormIntensity}
          />
          <OrbitControls
            ref={controlsRef}
            camera={orbit}
            minDistance={framing[tier].near}
            maxDistance={65}
            autoRotate={ready && !stationary && visible && !reducedMotion}
            autoRotateSpeed={0.3}
            enableZoom
            enableRotate
            enablePan={false}
            maxPolarAngle={Math.PI / 2.05}
            minPolarAngle={Math.PI / 6}
            enableDamping={!stationary && !reducedMotion}
            dampingFactor={0.05}
            touches={{ ONE: cinema ? TOUCH.ROTATE : undefined, TWO: TOUCH.DOLLY_ROTATE }}
          />
          <CameraController
            tier={tier}
            time={time}
            shot={shot}
            controlsRef={controlsRef}
            intensity={stormIntensity}
            calmRadius={calmRadius}
          />
          {import.meta.env.DEV && (
            <SceneTelemetry
              tier={tier}
              controlsRef={controlsRef}
              wavePercent={sceneWavePercent}
              quality={capture.lowQuality ? 'low' : 'default'}
              reducedMotion={reducedMotion}
            />
          )}
          {maps && (
            <>
              <Ocean3D
                maps={maps}
                tier={tier}
                intensity={stormIntensity}
                radius={calmRadius}
                time={time}
                load={seaLoad}
                reduced={reducedMotion || capture.lighting === 'ambient'}
                still={stationary}
                firstHeadlineCycle={firstHeadlineCycle}
                onHeadline={setHeadline}
                strike={strike || capture.lighting === 'flash'}
                lowQuality={capture.lowQuality}
                onReady={onReady}
                onFailure={onFailure}
              />
              <Ship3D
                tier={tier}
                stormIntensity={stormIntensity}
                timeUniform={time}
                skipEntry={reducedMotion || stationary}
              />
            </>
          )}
        </Canvas>
        {event ? (
          <p className="storm-event" role="status">
            <strong>{event.label}</strong> · {event.description}
          </p>
        ) : (
          ready && visible && capture.time === undefined && (
            <LightningHeadlines index={headline} reduced={reducedMotion} onReading={setReading} />
          )
        )}
        {showHint && <div className="storm-touch-hint">Use two fingers to rotate &amp; zoom</div>}
      </div>
      {ready && (
        <SceneControls
          tier={tier}
          preview={props.previewTier}
          day={daysSinceStart}
          wave={wavePercent}
          onTier={props.onPreview}
          onDay={changeDay}
          paused={still}
          togglePlay={togglePlay}
          cinema={cinema}
          toggleCinema={toggleCinema}
          tools={tools}
          toggleTools={() => setTools(!tools)}
          view={shot.view}
          changeView={(view) => setShot({ view })}
          strike={strike}
          freeze={freeze}
        />
      )}
    </div>
  );
}
