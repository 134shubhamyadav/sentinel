import type { RiskCategory } from '../../types';

interface PayeeNetworkGraphicProps {
  previousTxCount: number;
  communityReports: number;
  category: RiskCategory | null;
}

export function PayeeNetworkGraphic({
  previousTxCount,
  communityReports,
  category,
}: PayeeNetworkGraphicProps) {
  const gateColor =
    category === 'High'
      ? '#DF4D54'
      : category === 'Medium'
        ? '#E8A23A'
        : category === 'Low'
          ? '#159B70'
          : '#00BAF2';

  return (
    <svg
      viewBox="0 0 420 118"
      fill="none"
      className="h-auto w-full select-none"
      aria-label="Payee verification signal graph"
    >
      <path d="M116 24 H186 V59 H214" stroke="#E4EBF2" strokeWidth="1.5" />
      <path d="M116 59 H214" stroke="#00BAF2" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="4 4" className="animate-dash-flow" />
      <path d="M116 94 H186 V59 H214" stroke={communityReports > 0 ? '#DF4D54' : '#E4EBF2'} strokeWidth="1.5" />
      <path d="M294 59 H326" stroke={gateColor} strokeWidth="1.75" />

      {/* Left signal nodes */}
      <g>
        <rect x="6" y="10" width="110" height="28" rx="6" fill="#F4F8FC" stroke="#E4EBF2" />
        <text x="16" y="28" fill="#142C43" fontSize="10" fontWeight="600">
          Identity &amp; Tier
        </text>
      </g>
      <g>
        <rect x="6" y="45" width="110" height="28" rx="6" fill="#F4F8FC" stroke="#E4EBF2" />
        <text x="16" y="63" fill="#142C43" fontSize="10" fontWeight="600">
          History ({previousTxCount})
        </text>
      </g>
      <g>
        <rect
          x="6"
          y="80"
          width="110"
          height="28"
          rx="6"
          fill={communityReports > 0 ? '#DF4D54' : '#F4F8FC'}
          fillOpacity={communityReports > 0 ? 0.08 : 1}
          stroke={communityReports > 0 ? '#DF4D54' : '#E4EBF2'}
          strokeOpacity={communityReports > 0 ? 0.45 : 1}
        />
        <text x="16" y="98" fill={communityReports > 0 ? '#DF4D54' : '#142C43'} fontSize="10" fontWeight="600">
          Reports ({communityReports})
        </text>
      </g>

      {/* Center Verification Gate */}
      <rect x="214" y="34" width="80" height="50" rx="8" fill="#102A43" />
      <text x="254" y="56" fill="#90E0F8" fontSize="9.5" fontWeight="500" textAnchor="middle">
        Risk Gate
      </text>
      <text x="254" y="71" fill="#FFFFFF" fontSize="10.5" fontWeight="700" textAnchor="middle">
        Check
      </text>

      {/* Right Result */}
      <rect
        x="326"
        y="37"
        width="88"
        height="44"
        rx="8"
        fill="#FFFFFF"
        stroke={gateColor}
        strokeWidth="1.5"
      />
      <text x="370" y="56" fill={gateColor} fontSize="10.5" fontWeight="700" textAnchor="middle">
        {category ? `${category}` : 'Pending'}
      </text>
      <text x="370" y="70" fill="#66788A" fontSize="9" textAnchor="middle">
        {category ? 'risk signal' : 'enter payee'}
      </text>
    </svg>
  );
}
