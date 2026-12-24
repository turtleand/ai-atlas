import type { AtlasScene, Point } from "./atlas-model";
import { projection, type AtlasView } from "./useAtlas";

// Feature distinct uses from the journal on each shore. The catalog remains
// the source of every tool's name, description and usage notes.
const featuredToolIds: Record<string, readonly string[]> = {
  chatbot: ["chatgpt", "sesame"],
  images: ["nano-banana", "recraft"],
  "video-generation": ["veo-3"],
  code: ["openai-codex", "claude-code"],
  research: ["perplexity-comet", "chatgpt-deep-search"],
  education: ["notebooklm", "gamma"],
  "local-infrastructure": ["llama-cpp", "hugging-face"],
  agents: ["chatgpt-dots", "chatgpt-skydive"],
  voice: ["elevenlabs"],
  "auxiliary-tools": ["ntfy"],
};

type Rect = Point & { w: number; h: number };
type Connection = { anchor: Point; end: Point };
const placementOrder = Object.keys(featuredToolIds);
// Give the narrow northern and western channels first choice of open water.
const phoneOrder = [
  "video-generation",
  "images",
  "voice",
  "research",
  "chatbot",
  "auxiliary-tools",
  "code",
  "agents",
  "local-infrastructure",
  "education",
];
const phoneSides: Record<string, "north" | "west" | "south" | "east"> = {
  chatbot: "west",
  images: "north",
  "video-generation": "north",
  research: "south",
  voice: "east",
};
const shifts = [0, -18, 18, -36, 36, -54, 54, -72, 72, -96, 96];

function textWidth(name: string, fontSize: number) {
  return Array.from(name).reduce((width, char) => {
    const weight = /[ .ijlItfr]/.test(char)
      ? 0.39
      : /[MWQGm&]/.test(char)
        ? 0.85
        : 0.61;
    return width + fontSize * weight;
  }, 0);
}

function areaOverlap(a: Rect, b: Rect, gap = 0) {
  const x =
    Math.min(a.x + a.w / 2, b.x + b.w / 2 + gap) -
    Math.max(a.x - a.w / 2, b.x - b.w / 2 - gap);
  const y =
    Math.min(a.y + a.h / 2, b.y + b.h / 2 + gap) -
    Math.max(a.y - a.h / 2, b.y - b.h / 2 - gap);
  return Math.max(0, x) * Math.max(0, y);
}

export function shoreConnection(rect: Rect, coast: Point[]): Connection {
  const edge = (point: Point) => ({
    x: Math.max(rect.x - rect.w / 2, Math.min(rect.x + rect.w / 2, point.x)),
    y: Math.max(rect.y - rect.h / 2, Math.min(rect.y + rect.h / 2, point.y)),
  });
  let anchor = coast[0],
    end = edge(anchor),
    nearest = Infinity;
  for (const point of coast) {
    const contact = edge(point);
    const distance = (contact.x - point.x) ** 2 + (contact.y - point.y) ** 2;
    if (distance < nearest) {
      anchor = point;
      end = contact;
      nearest = distance;
    }
  }
  return { anchor, end };
}

function coversConnection(rect: Rect, { anchor, end }: Connection) {
  for (let step = 1; step < 8; step++) {
    const x = anchor.x + ((end.x - anchor.x) * step) / 8;
    const y = anchor.y + ((end.y - anchor.y) * step) / 8;
    if (Math.abs(x - rect.x) < rect.w / 2 && Math.abs(y - rect.y) < rect.h / 2)
      return true;
  }
  return false;
}

export function shoreSignpostLayout(
  scene: AtlasScene,
  frame: AtlasView,
  depth: boolean,
  compact: boolean,
  experimentalFallback?: ReadonlySet<string>,
) {
  if (frame.width < 80 || frame.height < 54) return [];
  const shores = scene.islands.map((island) => {
    const coast = island.coast.map((point) => projection(point, frame, depth));
    const left = Math.min(...coast.map((point) => point.x)),
      right = Math.max(...coast.map((point) => point.x)),
      top = Math.min(...coast.map((point) => point.y)),
      bottom = Math.max(...coast.map((point) => point.y));
    return {
      island,
      coast,
      bounds: {
        x: (left + right) / 2,
        y: (top + bottom) / 2,
        w: right - left,
        h: bottom - top,
      },
    };
  });
  const placed: (Rect & Connection)[] = [];
  const priority = compact ? phoneOrder : placementOrder;
  const ordered = [...shores].sort(
    (a, b) =>
      priority.indexOf(a.island.id) - priority.indexOf(b.island.id) ||
      a.island.id.localeCompare(b.island.id),
  );
  const signs = ordered.map(({ island, coast, bounds }) => {
    const toolLimit = compact ? 1 : 2;
    let tools = island.category.tools.slice(0, toolLimit);
    if (!experimentalFallback) {
      const featured = (featuredToolIds[island.id] ?? []).flatMap((id) => {
        const tool = island.category.tools.find((entry) => entry.id === id);
        return tool ? [tool] : [];
      });
      tools = featured.length
        ? featured.slice(0, toolLimit)
        : tools.slice(0, 1);
    }
    const showStatus = experimentalFallback?.has(island.id);
    const titleSize = compact ? 9.5 : 10.5;
    const toolSize = compact ? 11 : 12;
    const more = island.category.tools.length > tools.length;
    // A compact title uses 10px for its icon, 3px for the gap, 8px of
    // padding and 3px of borders. Leave room for the count when present.
    const titlePadding = compact ? (more ? 41 : 24) : (more ? 64 : 42);
    const toolPadding = compact ? 17 : 42;
    const textWidths = [
      textWidth(island.category.name, titleSize) + titlePadding,
      ...tools.map((tool) => textWidth(tool.name, toolSize) + toolPadding),
      ...(showStatus ? [textWidth("Experimental", 10) + 18] : []),
    ];
    // Wrap the longer captions where the two southern signposts share a row.
    const w = Math.min(
      compact ? 142 : 220,
      compact && island.id === "agents" && frame.width < 390 ? 90 : Infinity,
      compact && island.id === "research"
        ? Math.max(82, frame.width * 0.3 - 14)
        : Infinity,
      frame.width - 12,
      Math.max(compact ? 80 : 98, ...textWidths),
    );
    const h =
      24 +
      tools.length * 24 +
      (showStatus ? 18 : 0) +
      4 +
      textWidths.filter((width) => width > w).length * 12;
    const xMin = w / 2 + (frame.width < 640 ? 3 : 6),
      xMax = frame.width - xMin,
      yMin = h / 2 + 5,
      yMax = frame.height - yMin;
    const bound = (x: number, y: number) => ({
      x: Math.min(xMax, Math.max(xMin, x)),
      y: Math.min(yMax, Math.max(yMin, y)),
      w,
      h,
    });
    const { x, y } = bounds;
    const spreadX = (bounds.w + w) / 2 + 5;
    const spreadY = (bounds.h + h) / 2 + 5;
    const preferred = {
      north: { x, y: y - spreadY },
      west: { x: x - spreadX, y },
      east: { x: x + spreadX, y },
      south: { x, y: y + spreadY },
    }[
      compact
        ? (phoneSides[island.id] ?? "south")
        : island.id === "video-generation"
          ? "north"
          : "south"
    ];
    const score = (rect: Rect) => {
      const land = shores.reduce(
        (area, shore) =>
          area +
          areaOverlap(rect, shore.bounds, 3) +
          areaOverlap(rect, {
            ...shore.bounds,
            w: shore.bounds.w * 0.5,
            h: shore.bounds.h * 0.6,
          }) *
            10,
        0,
      );
      const gapX = Math.max(0, Math.abs(rect.x - x) - (bounds.w + w) / 2);
      const gapY = Math.max(0, Math.abs(rect.y - y) - (bounds.h + h) / 2);
      return (
        land * (compact ? 8 : 4) +
        Math.hypot(rect.x - preferred.x, rect.y - preferred.y) *
          (compact ? 0.65 : 1) +
        Math.hypot(gapX, gapY) * 4
      );
    };
    let best: (Rect & Connection) | undefined;
    let bestScore = Infinity;
    const consider = (rect: Rect) => {
      if (placed.some((other) => areaOverlap(rect, other, 4) > 0)) return;
      const position = { ...rect, ...shoreConnection(rect, coast) };
      let cost = score(rect);
      if (compact) {
        const stemLength = Math.hypot(
          position.anchor.x - position.end.x,
          position.anchor.y - position.end.y,
        );
        const obscured = placed.some(
          (other) =>
            coversConnection(rect, other) || coversConnection(other, position),
        );
        cost += stemLength * 2 + (obscured ? 400 : 0);
      }
      if (cost < bestScore) {
        best = position;
        bestScore = cost;
      }
    };

    for (const shift of shifts) {
      consider(bound(x + shift, y + spreadY));
      consider(bound(x + shift, y - spreadY));
      consider(bound(x - spreadX, y + shift));
      consider(bound(x + spreadX, y + shift));
    }
    // In a crowded viewport use the nearest remaining pocket of water.
    if (!best || bestScore > 180) {
      const stride = compact ? 7 : 12;
      const searchLeft = Math.max(xMin, x - 180);
      const searchRight = Math.min(xMax, x + 180);
      const searchTop = Math.max(yMin, y - 175);
      const searchBottom = Math.min(yMax, y + 175);
      for (let py = searchTop; py <= searchBottom; py += stride)
        for (let px = searchLeft; px <= searchRight; px += stride)
          consider({ x: px, y: py, w, h });
    }
    const fallback = bound(preferred.x, preferred.y);
    const position = best ?? {
      ...fallback,
      ...shoreConnection(fallback, coast),
    };
    placed.push(position);
    return { ...position, island, tools };
  });
  // Keep keyboard reading order aligned with the directory and catalog.
  return scene.islands.flatMap((island) =>
    signs.filter((sign) => sign.island === island),
  );
}

// Measure when a note opens or the camera moves. Try gaps around the plaques so
// the next tool stays readable even when a sign or a note wraps onto two lines.
export function placeToolNote(button: HTMLElement, card: HTMLElement) {
  const plaque = button.closest(".atlas-signpost");
  const map = plaque?.parentElement;
  if (!plaque || !map || !button.isConnected) {
    card.hidden = true;
    return;
  }
  const frame = map.getBoundingClientRect();
  const anchor = plaque.getBoundingClientRect();
  const offscreen =
    anchor.right < frame.left ||
    anchor.left > frame.right ||
    anchor.bottom < frame.top ||
    anchor.top > frame.bottom;
  if (card.hidden !== offscreen) card.hidden = offscreen;
  if (offscreen) return;
  const signs = Array.from(map.querySelectorAll(".atlas-signpost"), (sign) =>
    sign.getBoundingClientRect(),
  );
  const { width: w, height: h } = card.getBoundingClientRect();
  if (!w || !h) return;
  const cx = anchor.left + (anchor.width - w) / 2;
  const cy = anchor.top + (anchor.height - h) / 2;
  const xs = [cx, frame.left + 6, frame.right - w - 6];
  const ys = [cy, frame.top + 6, frame.bottom - h - 6];
  for (const s of signs) {
    xs.push(s.left - w - 8, s.right + 8);
    ys.push(s.bottom + 8, s.top - h - 8);
  }

  let best = Infinity;
  let left = Math.max(8, Math.min(window.innerWidth - w - 8, cx));
  let top =
    anchor.bottom + h + 16 <= window.innerHeight
      ? Math.max(8, anchor.bottom + 8)
      : Math.min(window.innerHeight - h - 8, anchor.top - h - 8);
  for (const x of xs) {
    if (x < frame.left + 4 || x + w > frame.right - 4) continue;
    for (const y of ys) {
      if (y < 6 || y + h > window.innerHeight - 6) continue;
      const overflow = Math.max(0, frame.top - y, y + h - frame.bottom);
      // Prefer space beside a sign over covering its landmark or the footer.
      const cost =
        ((x - cx) / w) ** 2 + ((y - cy) / h) ** 2 + 4 * (overflow / h) ** 2;
      if (cost >= best) continue;
      if (
        signs.some(
          (s) =>
            x < s.right + 4 &&
            x + w > s.left - 4 &&
            y < s.bottom + 4 &&
            y + h > s.top - 4,
        )
      )
        continue;
      best = cost;
      left = x;
      top = y;
    }
  }
  card.style.left = left + "px";
  card.style.top = top + "px";
}
