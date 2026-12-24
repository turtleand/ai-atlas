import { memo, useState } from "react";
import { AtlasLandmark } from "./AtlasLandmark";
import { coastPath, hash, random, type AtlasIsland } from "./atlas-model";
import type { AtlasView } from "./useAtlas";

const terrain = import.meta.glob<string>("../../assets/nightglass/*.webp", {
  query: "?url",
  import: "default",
  eager: true,
});

// The large plates share the exact camera and anchor of the small ones.
// Only use them when a coast is on screen beyond overview scale.
export function needsDetail(island: AtlasIsland, view: AtlasView) {
  const { center, zoom, width, height } = view;
  return (
    zoom > Math.max(0.54, 0.92 / (window.devicePixelRatio || 1)) &&
    Math.abs(island.center.x - center.x) < width / (2 * zoom) + island.radius &&
    Math.abs(island.center.y - center.y) < height / (2 * zoom) + island.radius
  );
}

function Terrain({
  island,
  detail,
  d,
}: {
  island: AtlasIsland;
  detail: boolean;
  d: string;
}) {
  const { center, palette, id, seed } = island;
  // Voice inherits the former harbor footprint only while that category is absent.
  const authored = id !== "voice" || seed === hash("agents");
  const base = `../../assets/nightglass/${id}`;
  const small = authored && terrain[`${base}.webp`];
  const large = authored && terrain[`${base}-detail.webp`];
  const [ready, setReady] = useState(false);

  const rect = {
    x: center.x - 300,
    y: center.y - 300,
    width: 600,
    height: 600,
  };
  return (
    <g className="atlas-terrain">
      {!ready && (
        <path d={d} fill={palette.land} stroke={surf} strokeWidth="5" />
      )}
      {small && <image href={small} {...rect} onLoad={() => setReady(true)} />}
      {large && detail && (
        <image
          href={large}
          {...rect}
          onLoad={(e) => {
            e.currentTarget.classList.add("is-sharp");
          }}
        />
      )}
    </g>
  );
}

const surf = "#91ffff";

export const Moonlight = memo(function Moonlight() {
  // Group the ripples by reflectance so the ocean only needs four paths.
  const rng = random(445);
  const tracks = ["", "", "", ""];
  for (let n = 0; n < 265; n++) {
    const x = Math.round(rng() * 580),
      y = Math.round(rng() * 450);
    const w = Math.round(1 + rng() ** 4 * 6);
    tracks[Math.floor(rng() ** 3 * tracks.length)] +=
      `M${x} ${y}q${w} -1.4 ${2 * w} -.5q-${w} 1.4 -${2 * w} .5`;
  }
  return (
    <>
      <defs>
        <pattern
          id="swells"
          width="580"
          height="450"
          patternUnits="userSpaceOnUse"
        >
          {tracks.map((d, k) => (
            <path
              key={k}
              d={d}
              fill="#a9eeff"
              opacity={[0.07, 0.16, 0.32, 0.55][k]}
            />
          ))}
        </pattern>
      </defs>
      <rect
        width="100%"
        height="100%"
        className="atlas-shimmer"
        fill="url(#swells)"
      />
    </>
  );
});

function Pier({
  island,
  selected,
}: {
  island: AtlasIsland;
  selected: boolean;
}) {
  const { jetty, rotation } = island;
  return (
    <g
      transform={`translate(${jetty.x} ${jetty.y}) rotate(${(rotation * 180) / Math.PI - 8})`}
    >
      <ellipse
        className="atlas-wavelet"
        cx="20"
        cy="0"
        rx="22"
        ry="14"
        fill="none"
        stroke={surf}
        opacity=".6"
        strokeDasharray="22 4 32 7"
      />
      <rect
        x="-28"
        y="-8"
        width="53"
        height="21"
        rx="2"
        fill="#1e1b27"
        opacity=".68"
      />
      {Array.from({ length: 12 }, (_, k) => (
        <g key={k} transform={`translate(${-28 + k * 4.25} 0)`}>
          <rect
            y="-9.5"
            width="4.15"
            height="19"
            rx=".7"
            stroke="#463138"
            strokeWidth=".42"
            fill={k % 2 ? "#3d5067" : "#587694"}
          />
          <path
            d="M1 -8V5M2.8 -5V8"
            stroke="#ffe7af"
            strokeWidth=".44"
            opacity=".7"
          />
        </g>
      ))}
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(1 ${side})`}>
          <path
            d="M-23 10Q-12 6 -1 10Q10 6 20 10"
            fill="none"
            stroke="#3a2426"
            strokeWidth="2"
          />
          <path
            d="M-23 10Q-12 6 -1 10Q10 6 20 10"
            fill="none"
            stroke={surf}
            strokeWidth="1"
          />
          {[-23, -1, 20].map((x) => (
            <g key={x}>
              <circle cx={x} cy="10" r="3" fill="#d0985d" stroke="#513d35" />
              <circle
                cx={x}
                cy="10"
                r="1.5"
                fill={x === 20 ? "#fff8ae" : "#724732"}
              />
            </g>
          ))}
          {selected && (
            <circle
              className="atlas-beacon"
              cx="20"
              cy="10"
              r="5"
              fill={surf}
              opacity=".6"
            />
          )}
        </g>
      ))}
    </g>
  );
}

const Stars = memo(function Stars({ island }: { island: AtlasIsland }) {
  const rng = random(island.seed);
  return island.coast
    .filter((_, i) => i % 5 === 2)
    .map((p, k) => {
      const x = p.x + (p.x - island.center.x) * (0.08 + rng() * 0.15),
        y = p.y + (p.y - island.center.y) * (0.08 + rng() * 0.15);
      return (
        <path
          key={k}
          className="atlas-glint"
          style={{ animationDelay: `${-rng() * 5}s` }}
          transform={`translate(${x} ${y}) scale(${rng() * 0.88 + 0.44})`}
          fill={surf}
          d="M0 -5L1 -1L4 0L1 1L0 5L-1 1L-4 0L-1 -1Z"
        />
      );
    });
});

// Normal offsets keep an even highlight around coves. The real coastline
// remains the source of the land mask, hit tests and journey clearance.
function tideLine(coast: AtlasIsland["coast"], offset: number) {
  const n = coast.length;
  const ring = coast.map(({ x, y }, i) => {
    const a = coast[(i + n - 1) % n],
      b = coast[(i + 1) % n];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const t = offset / Math.hypot(dx, dy);
    return { x: x + dy * t, y: y - dx * t };
  });
  const midpoint = (i: number) => {
    const a = ring[i],
      b = ring[(i + 1) % n];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2].join(" ");
  };
  return (
    `M${midpoint(n - 1)}` +
    ring.map(({ x, y }, i) => `Q${x} ${y} ${midpoint(i)}`).join("") +
    "Z"
  );
}

export const IslandArt = memo(function IslandArt({
  island,
  detail,
  selected,
}: {
  island: AtlasIsland;
  detail: boolean;
  selected: boolean;
}) {
  const { center: c, coast } = island;
  const d = coastPath(coast);
  const halo = selected ? tideLine(coast, 22) : undefined;
  return (
    <g
      className="atlas-island-art"
      data-emphasis={selected ? "active" : "muted"}
    >
      <Terrain island={island} key={island.seed} detail={detail} d={d} />
      <g fill="none">
        <path
          d={tideLine(coast, 8)}
          stroke={surf}
          strokeWidth="2"
          strokeDasharray="16 24 8 41"
          opacity={selected ? 0.45 : 0.24}
          className="atlas-surf"
        />
        {selected && (
          <g>
            <path
              d={halo}
              stroke="#14264c"
              strokeWidth="4"
              opacity=".54"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={halo}
              stroke="#fff1bc"
              strokeWidth="1.4"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )}
      </g>
      <Pier island={island} selected={selected} />
      <g transform={`translate(${c.x} ${c.y - 11}) scale(1.22)`}>
        <AtlasLandmark island={island} />
      </g>
      {selected && <Stars island={island} />}
    </g>
  );
});
