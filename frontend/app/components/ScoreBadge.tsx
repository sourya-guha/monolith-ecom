export function scoreBand(score: number) {
  if (score >= 80) return { color: '#2E7D4F', label: 'Excellent' };
  if (score >= 50) return { color: '#C98A1B', label: 'Good' };
  return { color: '#B5473A', label: 'Fair' };
}

export default function ScoreBadge({ score, size = 56 }: { score: number | null; size?: number }) {
  if (score == null) return null;
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const { color, label } = scoreBand(s);
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Sanavia Score ${s} out of 100, ${label}`}
      title={`Sanavia Score: ${label}`}
    >
      <svg viewBox="0 0 48 48" width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r={r} fill="#fff" stroke="#E3EBE5" strokeWidth="4" />
        <circle
          cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - s / 100)}
        />
      </svg>
      <span className="absolute font-heading text-sm font-semibold tabular-nums" style={{ color }}>{s}</span>
    </div>
  );
}
