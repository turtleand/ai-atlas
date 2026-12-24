import { memo, useId } from "react";
import type { AtlasIsland, Landmark } from "./atlas-model";

/** The shore instruments, in world coordinates around the island anchor. */
export const AtlasLandmark = memo(function AtlasLandmark({
  island,
}: {
  island: AtlasIsland;
}) {
  const key = useId();
  const url = (s: string) => "url(#" + key + s + ")";
  const { landmark: kind, accent, palette } = island;
  const ink = "#111333";
  const light = "#c2fcff";
  const dark = "#17214c";
  const lamp = "#ffce62";
  const glow = "#6bfbfa";
  const wall = url("wall"),
    gold = url("gold"),
    enamel = url("enamel");
  const hatch = url("hatch");
  const gradients = {
    wall: ["#c6f6ff", "#7fadd6", "#40568c", "#263467", "#465595"],
    gold: ["#fffcdc", "#ffc354", "#b76434", "#583656", "#ffa64a"],
    enamel: [light, glow, accent, palette.land, dark],
    rim: [light, accent, "#4d6281", dark, "#87729e"],
    brass: ["#fff9cb", "#ffc674", "#683959", "#372455", "#e6904a"],
    copper: ["#ffe78d", "#ed8a42", "#ab4244", "#642b53", "#371c45"],
  };
  const roof = enamel;
  const tilt = url("rim");
  function beacon(x: number, y: number, r = 2.3, color = lamp) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle r={r + 1} fill={gold} />
        <circle r={r} fill={color} stroke="none" />
        <circle r={r * 0.52} fill={light} stroke="none" />
        <circle
          r={r * 6}
          fill={url(color === lamp ? "amber" : "aqua")}
          stroke="none"
        />
      </g>
    );
  }
  const strokes = (d: string, stroke = ink, strokeWidth = 1) => (
    <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} />
  );
  const strut = (d: string, w = 4) => (
    <>
      {strokes(d, ink, w + 2)}
      {strokes(d, gold, w)}
      {strokes(d, light, 0.8)}
    </>
  );
  const gleam = (x: number, y: number, size = 1) => (
    <g
      transform={`translate(${x} ${y}) scale(${size})`}
      stroke="none"
      className="atlas-beacon"
    >
      <circle r="12" fill={url("aqua")} opacity=".55" />
      <path d="M-7 0Q0 0 0-10Q0 0 7 0Q0 0 0 10Q0 0-7 0" fill="#fff8df" />
    </g>
  );
  return (
    <g
      stroke={ink}
      strokeWidth={0.85}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        {Object.entries(gradients).map(([id, colors]) => (
          <linearGradient
            key={id}
            id={key + id}
            x1=".05"
            x2=".92"
            y1="0"
            y2={id === "enamel" || id === "copper" ? ".65" : ".24"}
          >
            {colors.map((c, i) => (
              <stop key={i} offset={i / 4} stopColor={c} />
            ))}
          </linearGradient>
        ))}
        {[
          ["amber", lamp],
          ["aqua", glow],
          ["shade", "#030520"],
          ["reflection", accent],
        ].map(([id, c]) => (
          <radialGradient key={id} id={key + id}>
            <stop stopColor={c} stopOpacity=".88" />
            <stop offset=".4" stopColor={c} stopOpacity=".36" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        <pattern
          id={key + "hatch"}
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
        >
          <path
            stroke={ink}
            strokeWidth={0.5}
            opacity={0.43}
            d="M-1 2L2-1M0 4L4 0M2 5L5 2"
          />
        </pattern>
      </defs>
      <ellipse
        cx="8"
        cy="28"
        rx="73"
        ry="30"
        fill={url("shade")}
        stroke="none"
      />
      <ellipse
        cx="3"
        cy="34"
        rx="66"
        ry="22"
        fill={url("shade")}
        stroke="none"
      />
      <ellipse
        cy="42"
        rx="47"
        ry="14"
        fill={url("reflection")}
        opacity=".5"
        stroke="none"
      />
      <path d="M-55 19V28A55 18 0 0 0 55 28V19" fill={url("brass")} />
      <path d="M-53 25A53 18 0 0 0 53 25V29A53 18 0 0 1-53 29Z" fill={dark} />
      <path
        d="M-54 26A54 19 0 0 0 54 26"
        stroke={tilt}
        strokeWidth="1.4"
        fill="none"
      />
      <path
        d="M-51 22A51 18 0 0 0 51 22"
        stroke="#fdde91"
        strokeWidth="1.5"
        strokeDasharray=".8 3"
        fill="none"
      />
      <path d="M-53 29Q-49 36-24 40L-24 44Q-46 40-53 32Z" fill={gold} />
      {strokes("M-51 31A53 16 0 0 0 51 31", glow, 1.4)}
      <ellipse cy="20" rx="55" ry="18" fill={gold} />
      <ellipse cy="20" rx="51" ry="15" fill={wall} />
      <ellipse cy="19" rx="46" ry="13" fill={palette.shadow} opacity=".83" />
      <ellipse
        cy="20"
        rx="48"
        ry="14"
        stroke={light}
        strokeWidth=".65"
        fill="none"
        opacity=".78"
      />
      <ellipse cy="21" rx="40" ry="10" fill={url("shade")} stroke="none" />
      {[-42, -24, 0, 24, 42].map((x) => (
        <g key={x}>{beacon(x, 42 - x * x * 0.004, 1.2)}</g>
      ))}

      {kind === "cinema" && (
        <>
          <path d="M-48 24-45-43 41-36 47 26Z" fill={wall} />
          <path d="M-38-35 34-29 38 11-37 14Z" fill="#294f62" />
          <path d="M-10-20 12-8-9 4Z" fill={accent} stroke="none" />
          <path
            d="M-51 26Q0 48 51 26M-40 36Q0 52 39 36"
            fill="none"
            stroke="#a79d78"
            strokeWidth="7"
          />
        </>
      )}
      {kind === "library" && (
        <>
          <path d="M-52-17 0-34 52-17V25L0 39-52 25Z" fill={wall} />
          <path d="M0-34V39L52 25V-17Z" fill="#afba99" />
          <path d="M-55-20 0-39 55-20 0-1Z" fill={roof} />
          <path d="M0-1V39" fill="none" />
          {[-35, -20, 18, 33].map((x) => (
            <path key={x} d={`M${x} 4v15`} stroke={ink} strokeWidth="6" />
          ))}
          <path d="M-6 21-19 17V-5L-6-1 8-6V17Z" fill={accent} />
        </>
      )}
      {kind === "jetty" && (
        <>
          <path d="M-44-2 15 22 54 7V17L15 35-44 10Z" fill="#c5b183" />
          <path
            d="M-35 3 16 26 47 13M-30 0V13M-15 6V19M0 13V25M17 20V33M33 15V26"
            fill="none"
          />
          <path d="M-33-5V-29L-8-39 12-28V10Z" fill={wall} />
          <path d="M-39-29-13-47 18-28-8-18Z" fill={accent} />
          <path d="M-20-10V-20L-7-15V-5Z" fill={ink} />
          <path d="M29 4V-22L45-17 29-11" fill={accent} />
        </>
      )}
      {kind === "cinema" && (
        <>
          <path
            d="M-52-44-49-54 46-46 52-33M-52-44V8M52-33V15"
            fill="none"
            stroke={accent}
            strokeWidth="3"
          />
          <path
            d="M-31-29 29-24M-31-21 29-16M-31-13 29-8M-31-5 29 0"
            opacity=".25"
            stroke={accent}
          />
          <path d="M-29 37-7 28 25 33 7 43Z" fill="#334d56" stroke={accent} />
        </>
      )}
      {kind === "library" && (
        <>
          <path d="M-23-27-6-43 13-33-4-18Z" fill={accent} />
          <path
            d="M-6-43V-29L-4-18 13-33M-19-24-3-14 14-28"
            fill="none"
            stroke={wall}
            strokeWidth="2"
          />
          <path d="M-41 22-9 33M15 33 41 23" stroke={accent} strokeWidth="3" />
        </>
      )}
      {kind === "harbor" && (
        <>
          {/* Signal tower with two relay lanterns and a suspended star. */}
          <ellipse
            cy="-12"
            rx="54"
            ry="24"
            fill={url("reflection")}
            stroke="none"
          />
          {strokes("M-43 5Q-51-34 0-34Q51-34 43 5", gold, 2)}
          <path d="M-24 24L-15-13H15L24 24Q0 39-24 24Z" fill={wall} />
          <path d="M3-12H15L24 24Q11 31 2 30Z" fill={dark} />
          <path d="M-20 7Q0 17 20 7L22 14Q0 25-22 14Z" fill={url("copper")} />
          {strokes("M-20 7Q0 17 20 7M-22 14Q0 25 22 14", gold, 1.7)}
          <path
            d="M-6 30V20A6 6 0 0 1 6 20V30Z"
            fill={ink}
            stroke={gold}
            strokeWidth="2"
          />
          {beacon(0, 20, 1.6)}
          {[-1, 1].map((s) => (
            <g key={s} transform={`scale(${s} 1)`}>
              <path d="M27 22L30 5H43L47 17L39 24Z" fill={tilt} />
              <path
                d="M28 4L37-7L46 4V9L37 13L28 9Z"
                fill={dark}
                stroke={gold}
                strokeWidth="1.8"
              />
              {beacon(37, 5, 3.1, glow)}
              {strokes("M31 17L36 19L43 15", accent, 1.7)}
              {strokes("M26-31L51-37M28-27L58-24M28-23L48-14", accent, 1.7)}
            </g>
          ))}
          <path d="M-26-17V-10Q0 5 26-10V-17Z" fill={url("brass")} />
          <ellipse cy="-17" rx="26" ry="8" fill={gold} />
          <path
            d="M-20-18V-42H20V-18Q0-8-20-18Z"
            fill={dark}
            stroke={gold}
            strokeWidth="2"
          />
          <path
            d="M-19-40L-10-37V-15L-19-19ZM19-40L10-37V-15L19-19Z"
            fill={enamel}
          />
          {strut("M-11-39V-15M11-39V-15", 2)}
          <path
            d="M-26-42Q-18-53 0-61Q18-53 26-42Q0-29-26-42Z"
            fill={url("copper")}
            stroke={gold}
            strokeWidth="2"
          />
          <path
            d="M-10-37L0-61L10-37Q0-34-10-37Z"
            fill={accent}
            stroke={gold}
          />
          {strut("M0-61V-70", 2.6)}
          {beacon(0, -70, 2.8, glow)}
          {beacon(0, -26, 6)}
          {gleam(0, -26, 1.4)}
          {gleam(-16, -46, 0.7)}
        </>
      )}
      {kind === "jetty" && (
        <>
          <path
            d="M28 12V-36L54-50V-42L35-31V15M53-44V-12"
            fill={roof}
            stroke={wall}
            strokeWidth="3"
          />
          <path d="M40-11 49-17 58-12V0L49 5 40 0Z" fill={accent} />
          <path
            d="M-30 2-16-5-1 1V13L-16 20-30 13Z"
            fill={roof}
            stroke={accent}
          />
        </>
      )}
      {kind === "pavilion" && (
        <>
          <path d="M-44-16V13Q0-3 44 13V-16Z" fill={dark} />
          <path d="M-44-16V13Q0-3 44 13V-16Z" fill={hatch} />
          <ellipse cy="16" rx="43" ry="12.5" fill={gold} />
          <ellipse cy="16" rx="34" ry="9" fill={dark} />
          {[-28, 0, 28].map((x) => (
            <g key={x} transform={`translate(${x} ${x === 0 ? -7 : -11})`}>
              <path d="M-6 0H6L4 10H-4Z" fill={lamp} />
              {beacon(0, 5, 3.2)}
              <path d="M-5 10H5M0 10V15" />
            </g>
          ))}
          <path d="M-9 3H9V13H0L-5 18V13H-9Z" fill={wall} />
          {strokes("M-5 8h.2M0 8h.2M5 8h.2", ink, 2.4)}
          {[-42, -15, 15, 42].map((x) => (
            <g
              key={x}
              transform={`translate(${x} ${Math.abs(x) === 42 ? 13 : 25})`}
            >
              <rect x="-3.1" y="-39" width="6.2" height="39" fill={wall} />
              <path d="M-5 0V-5H5V0ZM-4-30V-25H4V-30Z" fill={gold} />
              {strokes("M-1-24V-8", light, 1.4)}
            </g>
          ))}
          <path
            d="M-55-21Q-21-33 0-55Q24-31 55-21L52-14Q0 10-52-14Z"
            fill={dark}
          />
          <path
            d="M-55-21Q-24-24 0-50Q20-26 55-21Q0 6-55-21Z"
            fill={url("copper")}
          />
          <path d="M0-50Q19-27 55-21Q26-8 0-8Z" fill={hatch} stroke="none" />
          {[-50, -34, -18, 0, 18, 34, 50].map((x) => (
            <g key={x}>
              {strokes(
                `M0-50 Q${x * 0.3}-25 ${x} ${-8 - x * x * 0.0046}`,
                ink,
                2.2,
              )}
              {strokes(
                `M0-50 Q${x * 0.3}-25 ${x} ${-8 - x * x * 0.0046}`,
                x < 1 ? light : lamp,
                1.05,
              )}
            </g>
          ))}
          <path d="M-25-36Q-11-38 0-54Q11-38 25-36Q0-26-25-36Z" fill={enamel} />
          {strokes("M-55-21Q0 6 55-21M-25-36Q0-26 25-36M0-54V-60", lamp, 2)}
          {strokes("M-52-18Q0 9 52-18", gold, 0.85)}
          {strokes("M-44-17Q0 5 44-17", light, 0.5)}
          <path
            d="M-44-19Q0 2 44-19"
            fill="none"
            stroke={lamp}
            strokeDasharray="1 4"
          />
          <ellipse
            cy="6"
            rx="36"
            ry="21"
            fill={url("amber")}
            stroke="none"
            opacity=".5"
          />
          {beacon(0, -58, 3)}
          {gleam(0, -58, 0.82)}
          {beacon(0, -6, 2.5)}
          {[-53, 53].map((x) => (
            <g key={x}>{beacon(x, -17, 2)}</g>
          ))}
          <path d="M-14 28H14L22 39H-22Z" fill={wall} />
          {strokes("M-16 31H16M-19 35H19")}
        </>
      )}

      {kind === "pigment" && (
        <>
          <g transform="translate(-3 -12) rotate(34)">
            <path d="M-2 34L-3-35H3L2 34Z" fill={gold} />
            <path d="M-4-35Q-7-43 2-54Q2-46 5-43L3-35Z" fill={accent} />
          </g>
          {[-1, 1, 0].map((n, i) => {
            const pigment = ["#ff80b4", "#5ce4ff", "#efadff"][i];
            return (
              <g key={n} transform={`translate(${n * 33} ${n ? -10 : 5})`}>
                <path d="M-21 4L0-7L21 4V26L0 36L-21 26Z" fill={wall} />
                <path d="M0 14L21 4V26L0 36Z" fill={dark} />
                <path
                  d="M-20 6L0 16L20 6M-19 24L0 34L19 24"
                  fill="none"
                  stroke={light}
                  strokeWidth=".55"
                />
                <path
                  d="M-20 8L-3 16V30L-20 22Z"
                  fill={url("reflection")}
                  stroke="none"
                />
                <path d="M0 14L21 4V26L0 36Z" fill={hatch} />
                <path d="M-22 4L0-7L22 4L0 15Z" fill={gold} />
                <ellipse cy="4" rx="15" ry="6" fill={ink} />
                <ellipse cy="5" rx="12" ry="4" fill={pigment} />
                <ellipse
                  cy="4"
                  rx="10"
                  ry="3"
                  fill={url("reflection")}
                  stroke={light}
                  strokeWidth=".5"
                />
                <ellipse
                  cy="1"
                  rx="17"
                  ry="8"
                  fill={url("aqua")}
                  stroke="none"
                  opacity=".48"
                />
                <path
                  d="M-7 -12L-9 5Q0 9 9 5L7 -12"
                  fill={pigment}
                  opacity=".24"
                  stroke="none"
                />
                {strokes("M-20 10L0 20L20 10M-20 23L0 33L20 23", glow, 2.5)}
                <path d="M-18 13L-4 20V28L-18 21Z" fill={pigment} />
                {strokes("M6 21l11-6M6 25l11-6", accent)}
                <g transform={n ? "scale(.93)" : "scale(1.13 1.19)"}>
                  <path d="M0-50L15-19L0 1L-15-19Z" fill={pigment} />
                  <path d="M0-50L-5-21L-15-19Z" fill={light} />
                  <path
                    d="M0-50L6-21L-5-21Z"
                    fill={tilt}
                    opacity=".62"
                    stroke="none"
                  />
                  <path
                    d="M0-43L3-24L-3-22Z"
                    fill={light}
                    opacity=".7"
                    stroke="none"
                  />
                  <path d="M0-50L6-21L15-19L0 1L6-21Z" fill={palette.shadow} />
                  <path
                    d="M-15-19L-5-21L6-21L15-19L0 1Z"
                    fill={enamel}
                    opacity=".65"
                  />
                  <path d="M-15-19L-5-21L0 1Z" fill={hatch} />
                  {strokes("M-5-21L0-4L5-21M-12-22L-3-41", light, 0.55)}
                  {gleam(-4, -26, 0.58)}
                  {strokes("M0-47L-5-21L0 0M-15-19L-5-21L6-21L15-19", light, 1)}
                  <path
                    d="M0-32L1-25L6-24L1-23L0-16L-1-23L-6-24L-1-25Z"
                    fill={light}
                    stroke="none"
                  />
                  <ellipse
                    cy="-17"
                    rx="27"
                    ry="41"
                    fill={url("aqua")}
                    opacity=".42"
                    stroke="none"
                  />
                </g>
              </g>
            );
          })}
        </>
      )}

      {kind === "workshop" && (
        <>
          <path d="M-45-17L-3 0L44-20V20L-3 40L-45 23Z" fill={wall} />
          <path d="M-3 0L44-20V20L-3 40Z" fill={dark} />
          <path d="M-3 0L44-20V20L-3 40Z" fill={hatch} />
          <path d="M-40-1L-9 10V29L-40 18Z" fill={ink} stroke={tilt} />
          <path
            d="M-40-1L-9 10V16L-40 9Z"
            fill={url("aqua")}
            opacity=".3"
            stroke="none"
          />
          {strokes("M-42 20L-8 32M-41 22L-7 34", gold, 0.8)}
          {strokes("M-31 7l-5 3 5 6M-19 12l5 6-5 3M-22 10l-5 10", glow, 2.6)}
          <path d="M9 34V8L32-2V24Z" fill={gold} />
          <path d="M12 33V11L29 3V26Z" fill={ink} />
          {strokes("M14 15L27 9M14 19L27 13M14 23L27 17", glow, 1.4)}
          <path d="M8 34L31 24L45 30L22 41Z" fill={wall} />
          {strokes("M12 36L35 26M17 39L40 29")}
          <path d="M-53-15L-16-48L52-25L-3 5Z" fill={enamel} />
          <path d="M-53-15L-16-48L-3 5Z" fill={dark} />
          <path d="M-53-15L-16-48L-3 5Z" fill={hatch} />
          {[-1, 0, 1, 2].map((i) => (
            <path
              key={i}
              d={`M${-12 + i * 3} ${-34 + i * 10}L${36 - i * 10} ${-16 + i * 5.35}`}
              stroke={ink}
              opacity=".75"
            />
          ))}
          {strokes("M-53-15L-16-48L52-25L-3 5Z M-16-48L-3 5", gold, 3.5)}
          <path
            d="M-47-16L-17-43L-6-1M-13-45L44-25"
            stroke={light}
            opacity=".6"
            fill="none"
          />
          <path
            d="M-9-34L22-23V-18L26-17M-7-24L3-20V-15L18-10"
            fill="none"
            stroke={light}
            strokeWidth=".76"
            opacity=".78"
          />
          <circle cx="18" cy="-10" r="1.2" fill={glow} stroke="none" />
          <circle cx="-23" cy="-19" r="9" fill={gold} />
          <circle cx="-23" cy="-19" r="6" fill={glow} />
          {strokes("M-23-25V-13M-29-19H-17", gold, 2)}
          <path d="M19-25V-51L34-57L46-52V-26L31-19Z" fill={wall} />
          <path d="M31-19V-45L46-52V-26Z" fill={dark} />
          <path d="M17-51L34-59L48-52L31-44Z" fill={gold} />
          <path d="M24-51L34-55L41-52L31-48Z" fill={ink} />
          {strokes("M35-41l8-4M35-35l8-4M35-29l8-4", glow, 2.6)}
          <circle
            cx="-23"
            cy="-19"
            r="15"
            fill={url("aqua")}
            opacity=".45"
            stroke="none"
          />
          {gleam(-27, -24, 0.65)}
          {beacon(3, 12)}
          {beacon(38, -3)}
        </>
      )}

      {kind === "observatory" && (
        <>
          {strut("M-45 18V-31M-50-28H-40", 2)}
          {beacon(-45, -34)}
          <path d="M-37-6V20A37 15 0 0 0 37 20V-6Z" fill={wall} />
          <path d="M10-6V34Q36 31 37 20V-6Z" fill={hatch} stroke="none" />
          <path d="M-39-9V-2A39 15 0 0 0 39-2V-9" fill={dark} />
          <path d="M-38-8C-38-61 38-61 38-8A38 15 0 0 1-38-8Z" fill={enamel} />
          <path
            d="M0-48Q31-44 38-8Q34 5 10 6Q26-15 0-48"
            fill={hatch}
            stroke="none"
          />
          {strokes(
            "M0-47Q-31-24-21 4M0-47Q-12-20-7 6M0-47Q17-19 9 6M0-47Q30-29 26 3",
            gold,
            1.6,
          )}
          {strokes("M-38-8A38 15 0 0 0 38-8", gold, 3.6)}
          <path d="M-11 34V20A11 10 0 0 1 11 20V34Z" fill={ink} />
          {strokes("M-6 29V20A6 6 0 0 1 6 20V29M0 15V30M-6 21H6", lamp, 1.6)}
          <path d="M-11 33H11L17 43H-17Z" fill={wall} />
          {strokes("M-12 36H12M-14 39H14")}
          {beacon(-20, 19)}
          {beacon(20, 19)}
          <g transform="translate(1 -18) rotate(40)">
            <rect x="-7" y="-16" width="14" height="23" rx="4" fill={gold} />
            <rect x="-10" y="-45" width="20" height="33" rx="3" fill={wall} />
            {[-43, -32, -18].map((y) => (
              <rect key={y} x="-11" y={y} width="22" height="4" fill={gold} />
            ))}
            <ellipse cy="-45" rx="13" ry="7" fill={gold} />
            <ellipse cy="-45" rx="10" ry="5" fill={ink} />
            <ellipse cy="-45" rx="7" ry="3.5" fill={enamel} />
            <ellipse
              cy="-45"
              rx="9"
              ry="4"
              fill="none"
              stroke={light}
              strokeWidth=".65"
            />
            <path d="M-7-40V-30M-7-28V-20" stroke={light} opacity=".65" />
            {gleam(-5, -47, 0.72)}
            <ellipse
              cx="-3"
              cy="-46"
              rx="2.5"
              ry="1.5"
              fill={light}
              stroke="none"
            />
          </g>
          <path d="M16 28Q23 21 31 26L43 18L54 30L39 40L26 42Z" fill={gold} />
          <path
            d="M16 26Q23 20 31 25Q35 18 43 17L53 28Q45 29 39 38Q34 35 26 40Z"
            fill={wall}
          />
          {strokes(
            "M31 25L39 38M22 27l6-1M25 30l6-1M28 33l6-1M37 25l5-4M39 28l5-4M41 31l5-4",
          )}
        </>
      )}

      {kind === "utilities" && (
        <>
          {[-1, 1, 0].map((n) => (
            <g key={n} transform={`translate(${n * 34} ${n ? -6 : 5})`}>
              {strut("M0-34V-51", 2)}
              {beacon(0, -51, 2)}
              {gleam(0, -51, 0.54)}
              {strokes("M-10-40Q0-49 10-40", glow, 0.64)}
              <path d="M-19-26L0-34L19-26V25L0 34L-19 25Z" fill={wall} />
              <path d="M0-17L19-26V25L0 34Z" fill={dark} />
              <path d="M0-17L19-26V25L0 34Z" fill={hatch} />
              <path d="M-20-26L0-35L20-26L0-16Z" fill={gold} />
              <ellipse cy="-26" rx="10" ry="5" fill={dark} />
              {strokes("M-7-26H7M0-29V-23", accent)}
              {[-13, -4, 5, 14].map((y) => (
                <g key={y} transform={`translate(0 ${y})`}>
                  <path d="M-16-4L-3 2V8L-16 2Z" fill={ink} />
                  {strokes("M-13 0l4 2M4 4L15-1", glow, 1.8)}
                  <circle cx="-6" cy="4" r="1.2" fill={lamp} stroke="none" />
                </g>
              ))}
              {strokes("M-18 21L0 29L18 21", gold, 2)}
            </g>
          ))}
          <path
            d="M-11 24L0 18L11 24V36L0 42L-11 36Z"
            fill={dark}
            stroke={lamp}
            strokeWidth="2"
          />
          {strokes("M-6 27L0 24L6 27L0 31Z M0 31V37", glow, 2)}
        </>
      )}

      {kind === "recording" && (
        <>
          <path d="M-36 19L0 4L36 19V26L0 39L-36 26Z" fill={dark} />
          <path d="M-36 19L0 4L36 19L0 32Z" fill={wall} />
          <ellipse cy="19" rx="20" ry="7" fill={gold} />
          <ellipse cy="18" rx="13" ry="4" fill={dark} />
          {strut("M0 17V-2M-26-25A26 24 0 0 0 26-25", 5)}
          <rect x="-18" y="-58" width="36" height="49" rx="17" fill={gold} />
          <rect x="-15" y="-55" width="30" height="43" rx="14" fill={enamel} />
          <rect
            x="-15"
            y="-55"
            width="30"
            height="43"
            rx="14"
            fill={hatch}
            stroke="none"
          />
          {[-46, -40, -34, -28, -22].map((y) => (
            <path
              key={y}
              d={`M-11 ${y}h8m6 0h8`}
              stroke={ink}
              strokeWidth="3.5"
            />
          ))}
          {strokes("M0-56V-12", gold, 3)}
          {strokes("M-13-34V-43Q-13-53-2-53", light, 0.9)}
          {gleam(-10, -49, 0.82)}
          {strokes("M-18 22L0 30L18 22", glow, 1)}
          {beacon(-26, -24, 3)}
          {beacon(26, -24, 3)}
          {[-1, 1].map((s) => (
            <g key={s} transform={`scale(${s} 1)`}>
              {strokes("M31-44Q39-36 31-28M39-51Q53-36 39-21", ink, 5)}
              {strokes("M31-44Q39-36 31-28M39-51Q53-36 39-21", glow, 3)}
            </g>
          ))}
        </>
      )}
    </g>
  );
});

export function AtlasGlyph({ kind }: { kind: Landmark | "tool-arrow" }) {
  const paths: Record<typeof kind, string> = {
    pavilion: "M2 2h12v8H8l-4 4v-4H2Z",
    pigment: "m8 1 6 7-6 7-6-7Z M8 1v14M2 8h12",
    cinema: "M1 3h14v10H1Z M6 5l5 3-5 3Z",
    workshop: "m5 3-4 5 4 5M11 3l4 5-4 5M9 2 7 14",
    observatory: "m3 10 7-8 4 4-8 7ZM7 11l-2 4M7 11l5 4",
    library: "M8 4 1 2v10l7 2 7-2V2ZM8 4v10",
    utilities: "M2 1h12v14H2ZM5 4h6M5 8h6M5 12h6",
    harbor: "M6 1h4v5H6ZM1 11h4v4H1ZM11 11h4v4h-4ZM8 6v3H3v2M8 9h5v2",
    recording:
      "M8 1a2 2 0 0 1 2 2v4a2 2 0 0 1-4 0V3a2 2 0 0 1 2-2ZM3.5 7a4.5 4.5 0 0 0 9 0M8 11.5V15M5.5 15h5",
    jetty: "m1 5 7-4 7 4v7l-7 3-7-3ZM1 5l7 4 7-4M8 9v6",
    "tool-arrow": "M3 13 13 3M6 3h7v7",
  };
  return (
    <svg className="atlas-glyph" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d={paths[kind]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
