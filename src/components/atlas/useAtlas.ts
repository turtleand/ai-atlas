import { atlasCapture, capturedJourney } from "./capture";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { advanceJourney, redirectJourney, type Journey } from "./journey";
import type { AtlasIsland, AtlasScene, Point } from "./atlas-model";
import {
  fitScene,
  frameIsland,
  revealIsland,
  type Framing,
  type ViewIntent,
} from "./atlas-camera";
export interface AtlasView {
  center: Point;
  zoom: number;
  width: number;
  height: number;
}
export function projection(point: Point, view: AtlasView, depth = false) {
  return {
    x: view.width / 2 + (point.x - view.center.x) * view.zoom,
    y:
      view.height / 2 +
      (point.y - view.center.y) * view.zoom * (depth ? 0.72 : 1),
  };
}
export function useAtlasView(scene: AtlasScene, reduced = false) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<AtlasView>({
    center: { x: scene.width / 2, y: scene.height / 2 },
    zoom: 0.5,
    width: 1,
    height: 1,
  });
  const [framing, setFraming] = useState<Framing | null>("Map");
  const viewRef = useRef(view),
    intent = useRef<ViewIntent>("overview"),
    targetView = useRef<AtlasView | null>(null),
    cameraFrame = useRef(0);
  useLayoutEffect(() => {
    viewRef.current = view;
  });
  const cancelCamera = useCallback(() => {
    cancelAnimationFrame(cameraFrame.current);
    cameraFrame.current = 0;
    targetView.current = null;
  }, []);
  const manual = useCallback(() => {
    cancelCamera();
    intent.current = "manual";
    setFraming(null);
  }, [cancelCamera]);
  useEffect(() => cancelCamera, [cancelCamera]);
  useEffect(() => {
    // If motion stops mid-flight, finish the requested framing immediately.
    if (reduced && targetView.current) {
      setView(targetView.current);
      cancelCamera();
    }
  }, [cancelCamera, reduced]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      cancelCamera();
      if (intent.current === "manual") setFraming(null);
      setView((v) =>
        intent.current === "manual" && v.width > 1
          ? { ...v, width, height }
          : fitScene(scene, width, height),
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scene, cancelCamera]);
  useEffect(() => {
    if (import.meta.env.DEV || import.meta.env.VITE_ATLAS_QA === "1")
      document.documentElement.dataset.atlasView = JSON.stringify({
        ...view,
        intent: intent.current,
      });
  }, [view]);
  const reset = useCallback(() => {
    cancelCamera();
    intent.current = "overview";
    setFraming("Map");
    setView((v) => fitScene(scene, v.width, v.height));
  }, [scene, cancelCamera]);
  const moveTo = useCallback(
    (target: AtlasView, mode: Framing | null) => {
      cancelCamera();
      intent.current = mode === "Map" ? "overview" : "manual";
      setFraming(mode);
      const current = viewRef.current;
      if (
        reduced ||
        (current.zoom === target.zoom &&
          current.center.x === target.center.x &&
          current.center.y === target.center.y)
      ) {
        setView(target);
        return;
      }
      targetView.current = target;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.max(0, (now - start) / (mode ? 680 : 240));
        if (t >= 1) {
          cameraFrame.current = 0;
          targetView.current = null;
          setView(target);
          return;
        }
        const f = mode ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
        const mix = (from: number, to: number) => from + (to - from) * f;
        setView({
          ...current,
          zoom: mix(current.zoom, target.zoom),
          center: {
            x: mix(current.center.x, target.center.x),
            y: mix(current.center.y, target.center.y),
          },
        });
        cameraFrame.current = requestAnimationFrame(tick);
      };
      cameraFrame.current = requestAnimationFrame(tick);
    },
    [cancelCamera, reduced],
  );
  const frame = useCallback(
    (island: AtlasIsland, mode: Framing) => {
      const v = viewRef.current;
      moveTo(
        mode === "Map"
          ? fitScene(scene, v.width, v.height)
          : frameIsland(island, v, mode),
        mode,
      );
    },
    [moveTo, scene],
  );
  const panTo = useCallback(
    (center: Point) => moveTo({ ...viewRef.current, center }, null),
    [moveTo],
  );
  const focus = useCallback(
    (id: string) => {
      if (cameraFrame.current) manual();
      if (intent.current === "overview") return;
      const island = scene.islands.find((i) => i.id === id);
      if (!island) return;
      const current = viewRef.current;
      const target = revealIsland(current, island, false);
      if (
        Math.hypot(target.x - current.center.x, target.y - current.center.y) <
        0.1
      )
        return;
      panTo(target);
    },
    [scene, manual, panTo],
  );
  const reveal = useCallback(
    (point: Point) => {
      const v = viewRef.current,
        p = projection(point, v);
      const x =
        p.x < 90 ? p.x - 90 : p.x > v.width - 90 ? p.x - v.width + 90 : 0;
      const y =
        p.y < 48 ? p.y - 48 : p.y > v.height - 48 ? p.y - v.height + 48 : 0;
      if (x || y)
        panTo({
          x: v.center.x + x / v.zoom,
          y: v.center.y + y / v.zoom,
        });
    },
    [panTo],
  );
  const pointers = useRef(new Map<number, Point>());
  const previous = useRef<{ mid: Point; span: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      manual();
      const rect = el!.getBoundingClientRect();
      setView((v) => {
        const scale = Math.max(
          0.12,
          Math.min(2.4, v.zoom * Math.exp(-e.deltaY * 0.001)),
        );
        const x = e.clientX - rect.left - v.width / 2,
          y = e.clientY - rect.top - v.height / 2;
        return {
          ...v,
          zoom: scale,
          center: {
            x: v.center.x + x / v.zoom - x / scale,
            y: v.center.y + y / v.zoom - y / scale,
          },
        };
      });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [manual]);
  const handlers = {
    onPointerDown(e: React.PointerEvent) {
      if (e.button !== 0 || (e.target as Element).closest("button,a")) return;
      if (cameraFrame.current) manual();
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      previous.current = null;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: React.PointerEvent) {
      if (!pointers.current.has(e.pointerId)) return;
      manual();
      const old = pointers.current.get(e.pointerId)!;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const values = [...pointers.current.values()];
      if (values.length > 1) {
        const [a, b] = values,
          mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          span = Math.hypot(a.x - b.x, a.y - b.y);
        const last = previous.current;
        if (last)
          setView((v) => ({
            ...v,
            zoom: Math.max(
              0.12,
              Math.min(2.4, (v.zoom * span) / (last.span || span)),
            ),
            center: {
              x: v.center.x - (mid.x - last.mid.x) / v.zoom,
              y: v.center.y - (mid.y - last.mid.y) / v.zoom,
            },
          }));
        previous.current = { mid, span };
      } else
        setView((v) => ({
          ...v,
          center: {
            x: v.center.x - (e.clientX - old.x) / v.zoom,
            y: v.center.y - (e.clientY - old.y) / v.zoom,
          },
        }));
    },
    onPointerUp(e: React.PointerEvent) {
      pointers.current.delete(e.pointerId);
      previous.current = null;
    },
    onPointerCancel(e: React.PointerEvent) {
      pointers.current.delete(e.pointerId);
      previous.current = null;
    },
  };
  // Presentation changes are not navigation, even when their available width changes.
  return {
    ref,
    view,
    frame,
    framing,
    focus,
    reset,
    handlers,
    reveal,
  };
}
export function useMotionPolicy() {
  const [reduced, setReduced] = useState(
    () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !!atlasCapture()?.reduced,
  );
  const [visible, setVisible] = useState(
    () => document.visibilityState !== "hidden",
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches || !!atlasCapture()?.reduced),
      visibility = () => setVisible(document.visibilityState !== "hidden");
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return { reduced, visible };
}
export type JourneyRef = RefObject<Journey>;
export function useJourney(
  scene: AtlasScene,
  paused: boolean,
  reduced: boolean,
) {
  const [initial] = useState(() => capturedJourney(scene));
  const ref = useRef(initial);
  const listeners = useRef(new Set<() => void>());
  useEffect(() => {
    ref.current = capturedJourney(scene);
    listeners.current.forEach((fn) => fn());
  }, [scene]);
  const select = useCallback(
    (id: string) => {
      const startedAt =
        import.meta.env.DEV || import.meta.env.VITE_ATLAS_QA === "1"
          ? performance.now()
          : 0;
      redirectJourney(scene, ref.current, id, reduced);
      if (import.meta.env.DEV || import.meta.env.VITE_ATLAS_QA === "1")
        document.documentElement.dataset.atlasRouteMs = String(
          performance.now() - startedAt,
        );
      listeners.current.forEach((fn) => fn());
    },
    [scene, reduced],
  );
  const subscribe = useCallback((fn: () => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);
  useEffect(() => {
    if (paused || reduced || atlasCapture()) return;
    let frame = 0,
      last = 0;
    const tick = (now: number) => {
      if (last) advanceJourney(scene, ref.current, (now - last) / 1000);
      last = now;
      listeners.current.forEach((fn) => fn());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [scene, paused, reduced]);
  return { ref, subscribe, select };
}
export interface JourneyDriver {
  ref: JourneyRef;
  subscribe: (fn: () => void) => () => void;
}
