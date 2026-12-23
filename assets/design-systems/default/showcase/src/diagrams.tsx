// Small, original diagrams of the six layouts. All colors inherit from the current theme.
export function Diagram({ index }: { index: number }) {
  const ink = "var(--muted-foreground)",
    soft = "var(--border)",
    bg = "var(--card)",
    accent = "currentColor";
  const r = (
    x: number,
    y: number,
    w: number,
    h: number,
    c = soft,
    rx = 1.5,
    opacity = 1,
  ) => (
    <rect x={x} y={y} width={w} height={h} fill={c} rx={rx} opacity={opacity} />
  );
  const items = (n: number, fn: (i: number) => React.ReactNode) =>
    Array.from({ length: n }, (_, i) => <g key={i}>{fn(i)}</g>);
  const text = (x: number, y: number, w: number) => (
    <>
      {r(x, y, w, 3, ink, 1.5, 0.56)}
      {r(x, y + 7, w * 0.72, 2.5)}
    </>
  );
  return (
    <svg viewBox="0 0 144 96" width="144" height="96" aria-hidden="true">
      <rect
        x=".5"
        y=".5"
        width="143"
        height="95"
        rx="7"
        fill={bg}
        stroke={soft}
      />
      {r(1, 13, 142, 1)}
      {items(3, (i) => r(7 + 5 * i, 6, 3, 3, i === 0 ? accent : soft))}
      {r(97, 5, 38, 4, soft)}
      {index !== 5 && (
        <>
          {r(1, 14, 26, 76, "var(--surface)")}
          {r(26, 14, 1, 81)}
          {items(5, (i) => (
            <>
              {i === 1 && r(4, 30, 19, 8, accent, 2, 0.15)}
              {r(7, 22 + i * 11, 12 - (i % 2) * 3, 2, i === 1 ? accent : soft)}
            </>
          ))}
        </>
      )}
      {index === 0 && (
        <>
          {r(34, 21, 38, 4, ink)}
          {r(114, 20, 22, 7, accent, 3)}
          {items(4, (i) => (
            <>
              {r(34, 33 + i * 14, 102, 1)}
              {r(35, 38 + i * 14, 6, 6, accent, 2, 0.7)}
              {r(46, 39 + i * 14, 40 - 6 * (i % 3), 3, ink, 1.5, 0.5)}
              {r(97, 38 + i * 14, 19, 5, accent, 3, i % 2 ? 0.18 : 0.35)}
              {r(127, 38 + i * 14, 6, 6, soft, 3)}
            </>
          ))}
        </>
      )}
      {index === 1 && (
        <>
          {r(36, 25, 39, 5, ink)}
          {text(36, 39, 54)}
          {r(36, 58, 56, 1)}
          {items(2, (i) => (
            <>
              {r(36, 66 + i * 12, 6, 6, accent, 3, 0.6)}
              {r(46, 67 + i * 12, 31, 3)}
            </>
          ))}
          {r(100, 21, 1, 64)}
          {r(107, 25, 26, 7, accent, 3, 0.4)}
          {items(3, (i) => r(107, 39 + i * 11, 24 - i * 3, 3))}
        </>
      )}
      {index === 2 && (
        <>
          {r(49, 24, 44, 5, ink)}
          {text(49, 37, 70)}
          {r(49, 55, 61, 3)}
          <rect
            x="48"
            y="49"
            width="54"
            height="39"
            rx="4"
            fill={bg}
            stroke={soft}
          />
          {r(51, 52, 48, 10, accent, 2, 0.15)}
          {items(3, (i) => (
            <>
              {r(54, 55 + i * 11, 5, 5, accent)}
              {r(63, 56 + i * 11, 27 - i * 3, 3, ink, 1, 0.55)}
            </>
          ))}
        </>
      )}
      {index === 3 && (
        <>
          {r(67, 14, 1, 81)}
          {r(30, 20, 34, 18, accent, 3, 0.14)}
          {items(3, (i) => (
            <>
              {r(33, 24 + i * 22, 5, 5, accent, 3, i ? 0.4 : 1)}
              {text(41, 24 + i * 22, 19)}
            </>
          ))}
          {r(78, 26, 12, 12, accent, 6)}
          {r(78, 45, 44, 5, ink)}
          {text(78, 58, 54)}
          {r(78, 74, 37, 3)}
        </>
      )}
      {index === 4 && (
        <>
          {r(83, 14, 4, 81, "var(--rail)")}
          {r(37, 30, 28, 8, soft, 4)}
          {r(48, 44, 28, 9, accent, 4, 0.55)}
          <rect
            x="33"
            y="69"
            width="44"
            height="17"
            rx="4"
            fill={bg}
            stroke={soft}
          />
          {r(66, 76, 6, 6, accent, 3)}
          {r(95, 26, 33, 4, ink)}
          {r(95, 36, 18, 6, accent, 3, 0.3)}
          {text(95, 49, 37)}
          {text(95, 69, 32)}
        </>
      )}
      {index === 5 && (
        <>
          <circle
            cx="15"
            cy="26"
            r="4"
            stroke={accent}
            strokeWidth="1.8"
            fill="none"
          />
          <path d="M18 29l4 4" stroke={accent} strokeWidth="2" />
          {r(28, 25, 54, 3, ink)}
          {items(4, (i) =>
            r(10 + i * 25, 38, 21, 8, i ? soft : accent, 4, i ? 0.68 : 1),
          )}
          {items(3, (i) => (
            <>
              {r(11, 54 + i * 13, 15, 3)}
              {r(32, 53 + i * 13, 5, 5, accent, 3, 0.66)}
              {r(42, 54 + i * 13, 42 + i * 10, 3, ink, 1, 0.5)}
              {r(120, 54 + i * 13, 12, 3)}
            </>
          ))}
        </>
      )}
    </svg>
  );
}
