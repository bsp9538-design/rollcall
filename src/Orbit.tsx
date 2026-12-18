// A stack of circular cross-sections along a curved loop, sorted back to front.
const rings = Array.from({ length: 126 }, (_, i) => {
  const t = (2 * Math.PI * i) / 126;
  const r = 56 + 10 * Math.sin(t * 3);
  const x = r * Math.cos(t);
  const y = r * Math.sin(t) * 0.77;
  const z = Math.sin(2 * t + 0.65);
  const light = (Math.sin(t - 0.6) + 1) / 2;
  return {
    x: 96 + x * 0.85 + y * 0.53,
    y: 82 + y * 0.85 - x * 0.53,
    z,
    r: 20 + 7 * z,
    light,
  };
}).sort((a, b) => a.z - b.z);
export function Orbit() {
  return (
    <svg className="orbit" viewBox="0 0 192 164" aria-hidden="true">
      {rings.map(({ x, y, r, light }, i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={r}
          fill={`hsl(245 85% ${52 + light * 31}%)`}
          stroke={`hsl(244 66% ${20 + light * 20}%)`}
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}
