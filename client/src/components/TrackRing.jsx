/** Weekly distance goal drawn as one lap of an athletics track. */
export default function TrackRing({ current, target }) {
  const pct = target ? Math.min(100, (current / target) * 100) : 0;
  const lane = (inset) => {
    const r = 80 - inset;
    return `M 180 ${inset + 10} H 260 A ${r} ${r} 0 0 1 260 ${170 - inset} H 100 A ${r} ${r} 0 0 1 100 ${inset + 10} Z`;
  };
  return (
    <svg viewBox="0 0 360 180" className="w-full max-w-md" role="img"
      aria-label={target ? `${current} of ${target} km this week` : `${current} km this week`}>
      {[0, 24].map((i) => <path key={i} d={lane(i)} fill="none" stroke="var(--color-line)" strokeWidth="1.5" />)}
      <path d={lane(12)} fill="none" stroke="var(--color-raised)" strokeWidth="20" />
      {pct > 0 && (
        <path className="lap" d={lane(12)} fill="none" stroke={pct >= 100 ? 'var(--color-good)' : 'var(--color-track)'}
          strokeWidth="20" pathLength="100" strokeDasharray={`${pct} 100`} />
      )}
      <line x1="180" x2="180" y1="10" y2="34" stroke="var(--color-chalk)" strokeWidth="3" />
      <text x="180" y="94" textAnchor="middle" fill="var(--color-chalk)" className="font-display font-bold" fontSize="40">{current.toFixed(1)}</text>
      <text x="180" y="118" textAnchor="middle" fill="var(--color-muted)" fontSize="14">
        {target ? `of ${target} km this week` : 'km this week'}
      </text>
    </svg>
  );
}
