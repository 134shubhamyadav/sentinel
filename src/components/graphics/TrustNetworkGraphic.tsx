export function TrustNetworkGraphic({ reportCount }: { reportCount: number }) {
  const nodes = [
    { cx: 34, cy: 26, r: 4, tone: '#00BAF2' },
    { cx: 108, cy: 18, r: 5, tone: '#102A43' },
    { cx: 182, cy: 34, r: 4, tone: '#DF4D54' },
    { cx: 66, cy: 62, r: 5, tone: '#159B70' },
    { cx: 146, cy: 68, r: 6, tone: '#00BAF2' },
    { cx: 224, cy: 58, r: 4, tone: '#E8A23A' },
  ];

  const links: Array<[number, number]> = [
    [0, 1],
    [0, 3],
    [1, 2],
    [1, 4],
    [3, 4],
    [2, 5],
    [4, 5],
    [2, 4],
  ];

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg bg-[#F4F8FC] px-4 py-3">
      <div>
        <p className="text-xs font-semibold text-[#102A43]">Community Intelligence Mesh</p>
        <p className="mt-0.5 text-[11px] text-[#66788A] tabular-nums">
          {reportCount} anonymized fraud signal{reportCount === 1 ? '' : 's'} linked
        </p>
      </div>
      <svg viewBox="0 0 250 86" fill="none" className="h-14 w-36 shrink-0" aria-hidden="true">
        {links.map(([a, b], idx) => (
          <line
            key={idx}
            x1={nodes[a].cx}
            y1={nodes[a].cy}
            x2={nodes[b].cx}
            y2={nodes[b].cy}
            stroke="#00BAF2"
            strokeOpacity="0.32"
            strokeWidth="1.2"
          />
        ))}
        {nodes.map((node, idx) => (
          <g key={idx}>
            <circle cx={node.cx} cy={node.cy} r={node.r + 3.5} fill={node.tone} fillOpacity="0.14" />
            <circle cx={node.cx} cy={node.cy} r={node.r} fill={node.tone} />
          </g>
        ))}
      </svg>
    </div>
  );
}
