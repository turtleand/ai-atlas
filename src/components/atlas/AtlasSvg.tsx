import { STROKE_RATE } from "./journey";
import { AtlasSea } from "./AtlasSea";
import { useEffect, useRef } from "react";
import type { AtlasIsland, AtlasScene } from "./atlas-model";
import { IslandArt, Moonlight, needsDetail } from "./Nightglass";
import { fitScene, turtleScreenScale } from "./atlas-camera";
import { projection, type AtlasView, type JourneyDriver } from "./useAtlas";

export function TurtleArt() {
  return (
    <g>
      <ellipse cx="-3" cy="5" rx="27" ry="17" fill="#102e35" opacity=".35" />
      <path d="M-20-3Q-33 0-31 4L-19 4" fill="#91aa76" />
      {[-1, 1].map((side) => (
        <g key={`rear${side}`} data-paddle={`rear:${side}`}>
          <path
            d={`M-13 ${side * 8}Q-31 ${side * 8}-28 ${side * 21}Q-19 ${side * 24}-9 ${side * 11}`}
            fill="#84a577"
            stroke="#3b6654"
            strokeWidth="1"
          />
        </g>
      ))}
      <ellipse
        cx="-1"
        rx="24"
        ry="17"
        fill="#b9c58d"
        stroke="#376653"
        strokeWidth="1.4"
      />
      <ellipse
        cx="-3"
        cy="-1"
        rx="22"
        ry="15.5"
        fill="url(#atlas-shell)"
        stroke="#d0b278"
        strokeWidth="1"
      />
      <g stroke="#385d4a" strokeWidth="1.1" fill="#7c9160">
        <path d="M-15-5-7-10 1-5-1 4-12 5Z" />
        <path d="M1-5 9-9 17-3 15 5 6 8-1 4Z" />
        <path
          d="M-22-6-15-5-12 5-20 8M-7-10-8-15M9-9 8-15M6 8 7 14M-12 5-13 12"
          fill="none"
        />
      </g>
      <path
        d="M-17-4-10-4-10-7-4-7M-6 6 2 6 2 1 10 1 10-3 16-3"
        fill="none"
        stroke="#8ce0c5"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="-4" cy="-7" r="1.4" fill="#c2f6dc" />
      <circle cx="16" cy="-3" r="1.4" fill="#c2f6dc" />
      {[-1, 1].map((side) => (
        <g key={`front${side}`} data-paddle={`front:${side}`}>
          <path
            d={`M10 ${side * 10}C17 ${side * 14}19 ${side * 31}30 ${side * 25}C33 ${side * 21}23 ${side * 8}16 ${side * 7}`}
            fill="#b0c991"
            stroke="#406e58"
            strokeWidth="1.2"
          />
          <path
            d={`M17 ${side * 13}Q23 ${side * 19}27 ${side * 23}`}
            fill="none"
            stroke="#d4dfac"
            strokeWidth="1"
          />
          {side === -1 && (
            <g transform="translate(21,-17) rotate(-35)">
              <rect x="-4" y="-3" width="8" height="6" rx="2" fill="#284e50" />
              <rect
                x="-2.5"
                y="-2"
                width="5"
                height="4"
                rx="1"
                fill="#85dfc3"
              />
            </g>
          )}
        </g>
      ))}
      <path
        d="M17-7C25-11 38-9 39 0C38 10 25 10 18 7Z"
        fill="#b0c991"
        stroke="#496f55"
        strokeWidth="1.2"
      />
      <ellipse cx="29" cy="-5" rx="3.7" ry="2.6" fill="#e9e5cd" />
      <ellipse cx="29" cy="5" rx="3.7" ry="2.6" fill="#e9e5cd" />
      <circle cx="30.5" cy="-5" r="1.65" fill="#244741" />
      <circle cx="30.5" cy="5" r="1.65" fill="#244741" />
      <circle cx="31" cy="-5.5" r=".5" fill="#fff" />
      <circle cx="31" cy="4.5" r=".5" fill="#fff" />
      <path d="M35-2Q37 0 35 2" stroke="#638060" fill="none" strokeWidth=".8" />
      <path
        d="M23-7Q16-15 22-16Q28-15 27-9"
        stroke="#23464b"
        strokeWidth="2.5"
        fill="none"
      />
      <ellipse
        cx="23"
        cy="-7"
        rx="4"
        ry="2.5"
        fill="#284f53"
        stroke="#98dfc3"
        strokeWidth="1"
      />
    </g>
  );
}
export function AtlasSvg({
  scene,
  view,
  selected,
  detailIsland,
  driver,
}: {
  scene: AtlasScene;
  view: AtlasView;
  selected: string | null;
  /** A framed landing requests one large plate. Map passes null and manual
   * exploration leaves the choice to the visible bounds. */
  detailIsland?: AtlasIsland | null;
  driver: JourneyDriver;
}) {
  const manualZoom =
    detailIsland === undefined &&
    view.zoom > fitScene(scene, view.width, view.height).zoom * 1.1;
  const turtle = useRef<SVGGElement>(null),
    wake = useRef<SVGPathElement>(null),
    route = useRef<SVGPathElement>(null);
  useEffect(() => {
    let lastPath: typeof driver.ref.current.path | null = null;
    const paddles =
      turtle.current?.querySelectorAll<SVGGElement>("[data-paddle]");
    const update = () => {
      const j = driver.ref.current,
        p = projection(j.position, view);
      const scale = turtleScreenScale(view);
      turtle.current?.setAttribute(
        "transform",
        `translate(${p.x},${p.y}) rotate(${(j.heading * 180) / Math.PI}) scale(${scale})`,
      );
      paddles?.forEach((el) => {
        const [part, sideString] = el.dataset.paddle!.split(":");
        const side = Number(sideString),
          front = part === "front";
        const angle =
          Math.sin(j.time * STROKE_RATE + (front ? 0 : 1)) *
          (front ? 18 : 7) *
          side *
          (j.phase === "visit" ? 0.18 : 1);
        el.setAttribute(
          "transform",
          `rotate(${angle},${front ? 12 : -13},${side * 9})`,
        );
      });
      wake.current?.setAttribute(
        "d",
        j.wake
          .map((a, n) => {
            const q = projection(a, view);
            return `${n ? "L" : "M"}${q.x},${q.y}`;
          })
          .join(" "),
      );
      if (lastPath !== j.path || route.current?.getAttribute("d") === "") {
        lastPath = j.path;
        route.current?.setAttribute(
          "d",
          j.path
            .map((a, n) => {
              const q = projection(a, view);
              return `${n ? "L" : "M"}${q.x},${q.y}`;
            })
            .join(" "),
        );
      }
    };
    update();
    return driver.subscribe(update);
  }, [driver, view]);
  return (
    <svg
      className="atlas-svg"
      width={view.width}
      height={view.height}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="atlas-shell" cx=".3" cy=".25">
          <stop stopColor="#c5bc7b" />
          <stop offset=".6" stopColor="#8e9560" />
          <stop offset="1" stopColor="#4b6e50" />
        </radialGradient>
      </defs>
      <Moonlight />
      <g
        transform={`translate(${view.width / 2 - view.center.x * view.zoom},${view.height / 2 - view.center.y * view.zoom}) scale(${view.zoom})`}
      >
        <g fill="none" stroke="#7ba7a6" strokeWidth="1.4" opacity=".16">
          {Array.from({ length: 6 }, (_, n) => (
            <path
              key={n}
              d={`M20 ${280 + n * 120}Q430 ${80 + n * 130} 650 ${350 + n * 110}T1450 ${180 + n * 150}`}
            />
          ))}
        </g>
        <AtlasSea scene={scene} driver={driver} />
        {scene.islands.map((island) => (
          <IslandArt
            key={island.id}
            island={island}
            detail={
              island === detailIsland ||
              (manualZoom && needsDetail(island, view))
            }
            selected={selected === island.id}
          />
        ))}
      </g>
      <path
        ref={route}
        className="atlas-turtle-route"
        d=""
        stroke="#dfdfac"
        strokeWidth="1.5"
        strokeDasharray="3 8"
        fill="none"
        opacity=".54"
      />
      <path
        ref={wake}
        className="atlas-turtle-wake"
        fill="none"
        stroke="#dfdfac"
        strokeWidth="3"
        opacity=".52"
        strokeLinecap="round"
      />
      <g ref={turtle} className="atlas-turtle">
        <TurtleArt />
      </g>
    </svg>
  );
}
