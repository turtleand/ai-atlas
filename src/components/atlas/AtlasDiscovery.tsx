import {
  useMemo,
  type ComponentPropsWithoutRef,
  type CSSProperties,
} from "react";
import type { Tool } from "../../utils/parseTools";
import type { AtlasScene, Point } from "./atlas-model";
import { fitScene } from "./atlas-camera";
import { projection, type AtlasView } from "./useAtlas";
import { shoreConnection, shoreSignpostLayout } from "./shore-signposts";

import { AtlasGlyph } from "./AtlasLandmark";

export type ToolPreview = { tool: Tool; x: number; y: number } | null;
type Rect = { x: number; y: number; w: number; h: number };
const intersects = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 3 &&
  Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 3;

function seaCaptionLayout(
  scene: AtlasScene,
  view: AtlasView,
  depth: boolean,
  labels: Rect[],
) {
  const occupied = [
    ...labels,
    ...scene.islands.map((i) => ({
      ...projection(i.center, view, depth),
      w: i.radius * view.zoom * 1.8,
      h: i.radius * view.zoom * 1.6,
    })),
    ...scene.features.map((f) => ({
      ...projection(f.center, view, depth),
      w: 130 * view.zoom,
      h: 140 * view.zoom,
    })),
  ];
  return scene.features.flatMap((f) => {
    const anchor = projection(f.center, view, depth),
      w = Math.min(138, f.name.length * 5.5 + 12),
      h = 18;
    const candidates = Array.from({ length: 160 }, (_, n) => {
      const r = 20 + Math.floor(n / 16) * 10,
        a = ((n % 16) * Math.PI) / 8;
      return {
        x: anchor.x + Math.cos(a) * r,
        y: anchor.y + 48 * view.zoom + 18 + Math.sin(a) * r,
        w,
        h,
      };
    });
    let rect = candidates.find(
      (p) =>
        p.x - w / 2 > 4 &&
        p.x + w / 2 < view.width - 4 &&
        p.y - h / 2 > 4 &&
        p.y + h / 2 < view.height - 4 &&
        !occupied.some((o) => intersects(p, o)),
    );
    if (!rect && view.width >= 600 && view.height >= 330) {
      let best = Infinity;
      for (let y = 16; y < view.height - 16; y += 8)
        for (let x = w / 2 + 4; x < view.width - w / 2 - 4; x += 8) {
          const p = { x, y, w, h },
            cost = (x - anchor.x) ** 2 + (y - anchor.y - 25) ** 2;
          if (cost < best && !occupied.some((o) => intersects(p, o))) {
            rect = p;
            best = cost;
          }
        }
    }
    if (!rect) return [];
    occupied.push(rect);
    return [{ ...rect, feature: f, anchor }];
  });
}

export function AtlasDiscovery({
  scene,
  view,
  depth = false,
  activeId,
  selected,
  onSelect,
  onTool,
  preview,
  onPreview,
  onReveal,
  experimentalFallback,
}: {
  scene: AtlasScene;
  view: AtlasView;
  depth?: boolean;
  activeId: string | null;
  selected: string | null;
  onSelect: (id: string) => void;
  onTool: (tool: Tool, id: string, trigger?: HTMLButtonElement) => void;
  preview: ToolPreview;
  onPreview: (preview: ToolPreview) => void;
  onReveal: (point: Point) => void;
  experimentalFallback?: ReadonlySet<string>;
}) {
  const { zoom, width, height } = view;
  const compact = width < 600 || height < 330;
  const layout = useMemo(() => {
    const overview = fitScene(scene, width, height);
    const overviewScale = zoom <= overview.zoom * 1.01;
    const frame = {
      center: overview.center,
      zoom,
      width: overviewScale ? width : Math.max(width, scene.width * zoom),
      height: overviewScale
        ? height
        : Math.max(height, scene.height * zoom * (depth ? 0.72 : 1)),
    };
    const signs = shoreSignpostLayout(
      scene,
      frame,
      depth,
      compact,
      experimentalFallback,
    );
    return {
      frame,
      signs,
      captions:
        compact || zoom < 0.55
          ? []
          : seaCaptionLayout(scene, frame, depth, signs),
    };
  }, [scene, zoom, width, height, depth, compact, experimentalFallback]);
  const dx =
    (width - layout.frame.width) / 2 +
    (layout.frame.center.x - view.center.x) * zoom;
  const dy =
    (height - layout.frame.height) / 2 +
    (layout.frame.center.y - view.center.y) * zoom * (depth ? 0.72 : 1);
  // Keep a visible landmark's tool attached at close range, even when its
  // normal shoreline anchor is below the viewport. Hover never moves a sign.
  const signs = layout.signs.map((sign) => ({
    ...sign,
    x: sign.x + dx,
    y: sign.y + dy,
    anchor: { x: sign.anchor.x + dx, y: sign.anchor.y + dy },
    end: { x: sign.end.x + dx, y: sign.end.y + dy },
  }));
  if (zoom > 0.54)
    for (const sign of signs) {
      const center = projection(sign.island.center, view, depth);
      if (center.x < 0 || center.x > width || center.y < 0 || center.y > height)
        continue;
      const inset = (v: number, size: number, extent: number) =>
        Math.min(extent - size / 2 - 18, Math.max(size / 2 + 18, v));
      let x = inset(sign.x, sign.w, width);
      let y = inset(sign.y, sign.h, height);
      if (x === sign.x && y === sign.y) continue;
      const coast = sign.island.coast.map((p) => projection(p, view, depth));
      // Slide along the lower or upper rim towards open water as land fills
      // the viewport. In portrait the corner can be the only free space.
      if (sign.y !== y) {
        const row = coast
          .filter((p) => Math.abs(y - p.y) < sign.h / 2 + zoom * 26)
          .map((p) => p.x);
        if (row.length) {
          const a = Math.min(...row),
            b = Math.max(...row);
          const gap = sign.w / 2 + zoom * 22;
          const target = inset(
            a > width - b ? a - gap : b + gap,
            sign.w,
            width,
          );
          x += (target - x) * Math.min(1, Math.abs(sign.y - y) / 70);
        }
      } else {
        // Side plaques must clear the central instrument at close range.
        y +=
          (height - sign.h / 2 - 18 - y) *
          Math.min(1, Math.abs(sign.x - x) / 85);
      }
      const next = { ...sign, x, y };
      if (signs.some((other) => other !== sign && intersects(next, other)))
        continue;
      Object.assign(sign, { x, y }, shoreConnection(next, coast));
    }
  const peek = (tool: Tool, element: HTMLElement) => {
    const r = element.getBoundingClientRect();
    onPreview({
      tool,
      x: Math.max(
        12,
        Math.min(window.innerWidth - 292, r.x + r.width / 2 - 140),
      ),
      y: Math.max(
        8,
        r.bottom + 130 > window.innerHeight
          ? Math.min(window.innerHeight, r.top) - 120
          : r.bottom + 8,
      ),
    });
  };
  const buttonProps = (
    tool: Tool | null,
    id: string,
    point: Point,
    reveal: boolean,
  ): ComponentPropsWithoutRef<"button"> => ({
    type: "button",
    "aria-describedby":
      tool && preview?.tool === tool ? "atlas-tool-preview" : undefined,
    onPointerEnter: (event) => {
      if (tool && event.pointerType !== "touch")
        peek(tool, event.currentTarget);
    },
    onPointerLeave: (event) => {
      if (
        preview?.tool === tool &&
        document.activeElement !== event.currentTarget
      )
        onPreview(null);
    },
    onFocus: (event) => {
      if (reveal && event.currentTarget.matches(":focus-visible"))
        onReveal({
          x: view.center.x + (point.x - width / 2) / zoom,
          y: view.center.y + (point.y - height / 2) / zoom / (depth ? 0.72 : 1),
        });
      if (tool) peek(tool, event.currentTarget);
    },
    onBlur: () => onPreview(null),
    onKeyDown: (event) => {
      if (event.key === "Escape" && preview) {
        event.stopPropagation();
        onPreview(null);
      }
    },
    onClick: (event) => {
      onPreview(null);
      if (tool) onTool(tool, id, event.currentTarget);
      else onSelect(id);
    },
  });
  return (
    <div
      className={`atlas-labels atlas-discovery ${compact ? "is-overview" : ""}`}
      data-active-islands={activeId ?? ""}
    >
      <svg
        className="atlas-leaders"
        width={view.width}
        height={view.height}
        aria-hidden="true"
      >
        {layout.captions.map((c) => (
          <path
            key={c.feature.id}
            d={`M${c.anchor.x + dx},${c.anchor.y + dy}L${c.x + dx},${c.y + dy}`}
            fill="none"
            stroke={c.feature.color}
            strokeWidth=".7"
            strokeOpacity=".28"
          />
        ))}
        {signs.map(({ island, anchor, end }) => (
          <path
            key={island.id}
            className="atlas-signpost-leader"
            data-emphasis={activeId === island.id ? "active" : "muted"}
            style={{ "--island-accent": island.accent } as CSSProperties}
            d={`M${anchor.x},${anchor.y}L${end.x},${end.y}`}
            fill="none"
            stroke={island.accent}
            strokeWidth="1"
          />
        ))}
      </svg>
      {layout.captions.map((c) => (
        <span
          key={c.feature.id}
          className="atlas-sea-caption"
          style={{
            left: c.x + dx,
            top: c.y + dy,
            width: c.w,
            color: c.feature.color,
          }}
        >
          {c.feature.name}
        </span>
      ))}
      {signs.map((sign) => {
        const { island, tools, w, h } = sign;
        const experimental = experimentalFallback?.has(island.id);
        const count = island.category.tools.length;
        const point = { x: sign.x, y: sign.y };
        const clipped =
          point.x - w / 2 < 0 ||
          point.x + w / 2 > width ||
          point.y - h / 2 < 0 ||
          point.y + h / 2 > height;
        return (
          <div
            key={island.id}
            className="atlas-signpost"
            data-island={island.id}
            data-emphasis={activeId === island.id ? "active" : "muted"}
            style={
              {
                left: point.x,
                top: point.y,
                width: w,
                "--island-accent": island.accent,
              } as CSSProperties
            }
          >
            <button
              {...buttonProps(null, island.id, point, clipped)}
              className="atlas-signpost-category"
              aria-label={`${island.category.name}, ${count} ${experimental ? "experimental " : ""}${count === 1 ? "tool" : "tools"}`}
              aria-pressed={selected === island.id}
            >
              <AtlasGlyph kind={island.landmark} />
              <span>{island.category.name}</span>
              {count > tools.length && (
                <span aria-hidden="true">+{count - tools.length}</span>
              )}
            </button>
            {tools.map((tool) => (
              <button
                {...buttonProps(tool, island.id, point, clipped)}
                key={tool.id}
                className="atlas-signpost-tool is-tool"
                aria-label={tool.name}
              >
                <span>{tool.name}</span>
                <AtlasGlyph kind="tool-arrow" />
              </button>
            ))}
            {experimental && (
              <p className="atlas-signpost-status">Experimental</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
