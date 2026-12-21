import { useMemo, useId, useEffect, useRef } from "react";
import { options } from "./runtime";
function Packet({ d }: any) {
  const path = useRef<any>(null);
  useEffect(() => {
    path.current?.beginElement?.();
  }, [d]);
  return (
    <animateMotion
      ref={path}
      begin="indefinite"
      dur=".42s"
      path={d}
      fill="freeze"
    />
  );
}
export function Network({
  nodes,
  events,
  select,
  selected = 0,
  links = [],
}: any) {
  const uid = "a" + useId().replace(/[^a-z0-9]/gi, "");
  const count = nodes.length;
  const coords = useMemo(
    () =>
      count === 5
        ? [
            [146, 113],
            [526, 113],
            [336, 219],
            [146, 325],
            [526, 325],
          ]
        : Array.from({ length: count }, (_, i) => {
            let theta = (i * 2 * Math.PI) / count - Math.PI / 2;
            if (count > 10) {
              let n = Math.ceil(Math.sqrt(count * 1.75)),
                m = Math.ceil(count / n);
              return [
                54 + (i % n) * (564 / (n - 1)),
                60 + Math.floor(i / n) * (318 / (m - 1)),
              ];
            }
            return [336 + 238 * Math.cos(theta), 215 + 151 * Math.sin(theta)];
          }),
    [count],
  );
  const path = (a: number, b: number) => {
    const [x, y] = coords[a - 1],
      [u, v] = coords[b - 1];
    return "M" + x + " " + y + " L" + u + " " + v;
  };
  const packets = events.slice(-9).filter((e: any) => e.from > 0);
  const scale =
    count <= 5 ? 1 : count <= 10 ? 0.74 : Math.min(0.64, 4.8 / count ** 0.55);
  return (
    <svg
      viewBox="0 0 672 434"
      role="group"
      aria-label="Raft cluster topology"
      className="network"
    >
      <defs>
        <pattern
          id={uid + "grid"}
          patternUnits="userSpaceOnUse"
          width="48"
          height="27"
        >
          <path
            d="M0 0L48 27M0 27L48 0"
            stroke="var(--line)"
            strokeWidth=".7"
            opacity=".7"
          />
          <circle cx="24" cy="13.5" r="1" fill="var(--line)" />
        </pattern>
        <radialGradient id={uid + "mask"}>
          <stop offset="50%" stopColor="white" />
          <stop offset="100%" stopColor="black" />
        </radialGradient>
        <mask id={uid + "fade"}>
          <rect width="672" height="434" fill={"url(#" + uid + "mask)"} />
        </mask>
        <linearGradient id={uid + "top"} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#435460" />
          <stop offset="1" stopColor="#182128" />
        </linearGradient>
        <linearGradient id={uid + "side"}>
          <stop stopColor="#182027" />
          <stop offset="1" stopColor="#2c3840" />
        </linearGradient>
        <filter
          id={uid + "glow"}
          x="-120%"
          y="-120%"
          width="350%"
          height="350%"
        >
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect
        width="672"
        height="434"
        fill={"url(#" + uid + "grid)"}
        mask={"url(#" + uid + "fade)"}
      />
      {nodes.flatMap((a: any) =>
        nodes.map((b: any) => {
          if (
            a.id >= b.id ||
            (count > 12 &&
              a.role !== "leader" &&
              b.id !== a.id + 1 &&
              b.role !== "leader")
          )
            return null;
          const live =
            !a.isolated &&
            !b.isolated &&
            a.up &&
            b.up &&
            (!links.length ||
              links.some(
                ([i, j]: number[]) =>
                  (i === a.id && j === b.id) || (j === a.id && i === b.id),
              ));
          const lead = live && (a.role === "leader" || b.role === "leader");
          return (
            <path
              key={a.id + "-" + b.id}
              d={path(a.id, b.id)}
              fill="none"
              stroke={
                lead ? "var(--mint)" : !live ? "var(--red)" : "var(--wire)"
              }
              strokeWidth={lead ? 1.6 : 1}
              strokeDasharray={lead ? "" : live ? "4 6" : "3 9"}
              opacity={lead ? 0.75 : 0.58}
            />
          );
        }),
      )}
      {packets.map((e: any, i: number) => {
        const id = e.to + "-" + e.clock + "-" + e.from,
          d = path(e.from, e.to);
        const [x, y] = coords[e.from - 1],
          [u, v] = coords[e.to - 1];
        return (
          <g key={id}>
            {options.motion ? <Packet d={d} /> : <g />}
            <g
              transform={
                options.motion
                  ? ""
                  : "translate(" + (x + u) / 2 + " " + (y + v) / 2 + ")"
              }
            >
              <circle
                r="7"
                fill="var(--mint)"
                filter={"url(#" + uid + "glow)"}
              />
              <circle r="3.4" fill="#caffea" stroke="#55edc1" />
            </g>
          </g>
        );
      })}
      {nodes.map((n: any, i: number) => {
        const [x, y] = coords[i],
          leader = n.role === "leader",
          bad = !n.up || n.paused || n.isolated;
        const col = bad
          ? "#ff846d"
          : leader
            ? "#79f1c7"
            : n.role === "candidate"
              ? "#f4cc79"
              : "#9fb8cd";
        const role = !n.up
          ? "OFFLINE"
          : n.paused
            ? "PAUSED"
            : n.isolated
              ? "ISOLATED"
              : n.role.toUpperCase();
        return (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-label={"Node " + n.id + " " + role}
            className="node"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                select(n.id);
              }
            }}
            onClick={() => select(n.id)}
            transform={"translate(" + x + " " + y + ") scale(" + scale + ")"}
          >
            <title>
              {"N" +
                n.id +
                " · " +
                role +
                " · Term " +
                n.term +
                " · Commit " +
                n.commit}
            </title>
            {leader && !bad && (
              <>
                <ellipse
                  cy="10"
                  rx="83"
                  ry="44"
                  opacity=".18"
                  fill={col}
                  filter={"url(#" + uid + "glow)"}
                />
                <ellipse
                  cy="10"
                  rx="79"
                  ry="43"
                  fill="none"
                  stroke={col}
                  opacity=".35"
                  strokeDasharray="2 5"
                />
              </>
            )}
            <g className="rack">
              <path
                d="M-65 9 0 -26 65 9 0 44Z"
                stroke={selected === n.id ? "var(--text)" : col}
                fill="#10191f"
                opacity={selected === n.id || leader ? 1 : 0.65}
                strokeWidth={selected === n.id ? 2 : 1}
              />
              {[0, -12, -24].map((t, k) => (
                <g key={k} transform={"translate(0 " + t + ")"}>
                  <path
                    d="M-51 -6 0 21 0 31 -51 4Z"
                    fill={"url(#" + uid + "side)"}
                    stroke="#53626e"
                    strokeWidth=".65"
                  />
                  <path
                    d="M51 -6 0 21 0 31 51 4Z"
                    fill="#10181f"
                    stroke="#53626e"
                    strokeWidth=".65"
                  />
                  <path
                    d="M-51 -6 0 -33 51 -6 0 21Z"
                    stroke={k === 2 ? col : "#62717b"}
                    strokeWidth={k === 2 ? 1.2 : 0.7}
                    fill={"url(#" + uid + "top)"}
                  />
                  <path
                    d="M-42 4l14 7M-24 13l3 1.5"
                    fill="none"
                    stroke={col}
                    strokeWidth="2"
                  />
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
                    <path
                      key={k}
                      d={"M" + (15 + k * 4) + " " + (16 - k * 2.1) + "v4"}
                      stroke="#667b89"
                      strokeWidth="1.6"
                    />
                  ))}
                </g>
              ))}
              <path
                d="M-40 -30 0 -51 40 -30 0 -9Z"
                stroke={col}
                strokeWidth=".8"
                fill={col}
                opacity={leader ? 0.36 : 0.1}
              />
              <g
                transform="translate(0 -30) scale(1 .56) rotate(-45)"
                stroke={col}
                fill="none"
                strokeWidth="3.2"
              >
                <rect width="23" height="23" x="-11.5" y="-11.5" rx="3" />
                <rect width="10" height="10" x="-5" y="-5" fill={col} />
                {[-7, 0, 7].map((k) => (
                  <path
                    key={k}
                    d={
                      "M" +
                      k +
                      " -16v4M" +
                      k +
                      " 12v4M-16 " +
                      k +
                      "h4M12 " +
                      k +
                      "h4"
                    }
                  />
                ))}
              </g>
            </g>
            <g transform="translate(0 61)">
              <rect
                x="-60"
                y="-12"
                width="120"
                height="24"
                rx="4"
                fill="var(--panel)"
                stroke={leader || bad ? col : "var(--line)"}
              />
              <text
                textAnchor="middle"
                y="4"
                fontSize="12.5"
                fontFamily="Mono,monospace"
                fill={
                  bad ? "var(--red)" : leader ? "var(--mint)" : "var(--text)"
                }
              >
                {"N" + String(n.id).padStart(2, "0") + " " + role}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
