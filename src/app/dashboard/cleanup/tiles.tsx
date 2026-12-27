// One moving picture per home card, so each of the four jobs can be told apart at a glance.
export type ArtKind = "clean" | "speed" | "protect" | "apps";

export function TileArt({ kind }: { kind: ArtKind }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className="cl-art" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {kind === "clean" && (
        <>
          {/* Loose files dropping into the bin. */}
          {[[32, 0], [48, 0.7], [61, 1.4]].map(([x, delay]) => (
            <rect key={x} className="cl-drop" style={{ animationDelay: `${delay}s` }} x={x} y="6" width="9" height="11" rx="2" fill="currentColor" stroke="none" />
          ))}
          <path className="cl-lid" d="M24 40h52M40 40v-5h20v5" />
          <path d="M29 46l4 40a5 5 0 0 0 5 5h24a5 5 0 0 0 5-5l4-40" fill="currentColor" fillOpacity="0.14" />
          <path d="M42 56v24M58 56v24" opacity="0.6" />
        </>
      )}
      {kind === "speed" && (
        <>
          {/* A speedometer revving. */}
          <path d="M14 72a36 36 0 1 1 72 0" opacity="0.35" strokeWidth="7" />
          <path className="cl-rev-arc" d="M14 72a36 36 0 1 1 72 0" strokeWidth="7" pathLength={100} />
          {[-90, -45, 0, 45, 90].map((a) => <path key={a} d="M50 46v5" transform={`rotate(${a} 50 72)`} opacity="0.7" />)}
          <path className="cl-needle" d="M50 72V46" strokeWidth="4.5" />
          <circle cx="50" cy="72" r="6" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === "protect" && (
        <>
          {/* A shield sending out a watch signal. */}
          {[0, 1.2].map((delay) => <circle key={delay} className="cl-ripple" style={{ animationDelay: `${delay}s` }} cx="50" cy="50" r="34" opacity="0" />)}
          <path d="M50 16l26 10v20c0 18-11 30-26 38-15-8-26-20-26-38V26z" fill="currentColor" fillOpacity="0.16" />
          <path className="cl-tick" d="M38 50l9 9 17-18" strokeWidth="5" pathLength={100} />
        </>
      )}
      {kind === "apps" && (
        <>
          {/* A launcher lighting up app by app. */}
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} className="cl-app" style={{ animationDelay: `${i * 0.22}s` }} x={18 + (i % 3) * 23} y={18 + Math.floor(i / 3) * 23} width="18" height="18" rx="5" fill="currentColor" stroke="none" />
          ))}
        </>
      )}
    </svg>
  );
}
