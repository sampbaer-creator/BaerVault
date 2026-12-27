import { useId } from "react";

// Each shape is an independent progress segment. Top-to-bottom order matches the controls.
const shapes = [
  "M69 78C62 58 91 25 131 22S211 34 219 67C226 99 192 111 148 112S77 108 69 78Z",
  "M48 150C56 115 95 101 144 104C198 107 234 100 250 147C258 187 210 205 154 204C95 204 37 191 48 150Z",
  "M30 248C44 207 93 194 152 195C216 196 249 210 272 246C296 299 219 314 152 311C72 308 7 298 30 248Z",
  "M10 366Q24 303 144 302C232 301 275 317 291 375C309 438 236 446 148 446C50 446 -8 427 10 366Z",
];
export function Stones({ active }: { active: boolean[] }) {
  const id = useId().replaceAll(":", "");
  const url = (name: string) => "url(#" + id + name + ")";
  return (
    <svg
      viewBox="-25 0 350 485"
      role="img"
      aria-label={active.filter(Boolean).length + " of 4 stones filled"}
    >
      <defs>
        <filter id={id + "texture"} x="0" y="0" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".51"
            numOctaves="4"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="3" intercept="-1" />
            <feFuncG type="linear" slope="3" intercept="-1" />
            <feFuncB type="linear" slope="3" intercept="-1" />
          </feComponentTransfer>
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter
          id={id + "shadow"}
          x="-50%"
          y="-100%"
          width="200%"
          height="300%"
        >
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <radialGradient id={id + "light"} cx=".33" cy=".23" r=".78">
          <stop stopColor="#fff" stopOpacity=".68" />
          <stop offset=".64" stopColor="#fff" stopOpacity=".02" />
          <stop offset=".85" stopColor="#312722" stopOpacity=".19" />
          <stop offset="1" stopColor="#1e1710" stopOpacity=".59" />
        </radialGradient>
        <linearGradient id={id + "bottom"} x2="0" y2="1">
          <stop offset=".72" stopColor="#1c1813" stopOpacity="0" />
          <stop offset="1" stopColor="#281e16" stopOpacity=".4" />
        </linearGradient>
      </defs>
      <ellipse
        cx="160"
        cy="436"
        rx="148"
        ry="17"
        fill="#2c1d1266"
        filter={url("shadow")}
      />
      {[3, 2, 1, 0].map((n) => (
        <g key={n}>
          <path
            d={shapes[n]}
            style={{
              fill: active[n]
                ? ["#a8c8bd", "#d1b4a6", "#d9b780", "#a6b497"][n]
                : "#d6cfc1",
              transition: "fill .45s ease",
            }}
          />
          <path d={shapes[n]} fill={url("light")} />
          <path d={shapes[n]} fill={url("bottom")} />
          <path
            d={shapes[n]}
            filter={url("texture")}
            opacity=".27"
            style={{ mixBlendMode: "soft-light" }}
          />
          {n > 0 && (
            <ellipse
              cx="154"
              cy={[0, 114, 207, 312][n]}
              rx={46 + n * 16}
              ry="10"
              fill="#25170c88"
              filter={url("shadow")}
            />
          )}
        </g>
      ))}
    </svg>
  );
}
