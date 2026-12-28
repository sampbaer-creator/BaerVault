import { useId } from "react";

// The hero scene. Colours come from the sky and hill tokens in system.css, so
// each area and theme relights the same drawing. The right edge is anchored to
// keep the sun in view on narrow screens.
export function Landscape() {
  const id = useId().replaceAll(":", "");
  const fill = (name: string) => ({ fill: `var(--${name})` });
  return (
    <svg
      className="bv-landscape"
      viewBox="0 0 1440 480"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={id + "glow"}>
          <stop style={{ stopColor: "var(--sun)" }} stopOpacity=".95" />
          <stop
            offset=".4"
            style={{ stopColor: "var(--sun)" }}
            stopOpacity=".4"
          />
          <stop
            offset="1"
            style={{ stopColor: "var(--sun)" }}
            stopOpacity="0"
          />
        </radialGradient>
      </defs>
      <circle cx="1144" cy="176" r="320" fill={`url(#${id}glow)`} />
      <circle cx="1144" cy="176" r="48" style={fill("sun")} />
      <path
        d="M0 296 152 240 264 272 432 184 560 248 680 216 816 280 960 208 1064 256 1192 176 1312 232 1440 184V480H0Z"
        style={fill("hill-1")}
        opacity=".7"
      />
      <path
        d="M0 328Q184 232 392 296T792 304T1136 264T1440 256V480H0Z"
        style={fill("hill-2")}
      />
      <path
        d="M0 352Q240 304 480 352T920 344T1440 304V480H0Z"
        style={fill("hill-3")}
      />
      <path
        d="M0 424Q320 336 640 392T1120 376T1440 360V480H0Z"
        style={fill("hill-4")}
      />
    </svg>
  );
}
