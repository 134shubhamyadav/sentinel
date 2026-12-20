import type { RiskCategory } from '../../types';

interface ScamPipelineGraphicProps {
  activeCategory: RiskCategory | null;
  signalCount: number;
}

export function ScamPipelineGraphic({ activeCategory, signalCount }: ScamPipelineGraphicProps) {
  const verdictColor =
    activeCategory === 'High'
      ? '#DF4D54'
      : activeCategory === 'Medium'
        ? '#E8A23A'
        : activeCategory === 'Low'
          ? '#159B70'
          : '#00BAF2';

  return (
    <div className="overflow-x-auto rounded-xl border border-[#E4EBF2] bg-white px-5 py-4">
      <svg
        viewBox="0 0 680 84"
        fill="none"
        className="h-auto w-full min-w-[520px]"
        aria-label="Message analysis pipeline"
      >
        {/* Connecting tracks */}
        <line
          x1="150"
          y1="42"
          x2="246"
          y2="42"
          stroke="#00BAF2"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          className="animate-dash-flow"
        />
        <line
          x1="434"
          y1="42"
          x2="528"
          y2="42"
          stroke={verdictColor}
          strokeOpacity="0.6"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          className="animate-dash-flow"
        />

        {/* Stage 1: Raw message */}
        <rect x="8" y="14" width="142" height="56" rx="8" fill="#F4F8FC" stroke="#E4EBF2" />
        <rect x="22" y="29" width="44" height="5" rx="2.5" fill="#94A3B8" />
        <rect x="22" y="40" width="84" height="5" rx="2.5" fill="#CBD5E1" />
        <rect x="22" y="51" width="60" height="5" rx="2.5" fill="#CBD5E1" />
        <text x="116" y="34" fill="#102A43" fontSize="10" fontWeight="600" textAnchor="end">
          Input
        </text>
        <text x="138" y="56" fill="#66788A" fontSize="9.5" textAnchor="end">
          SMS / Call
        </text>

        {/* Stage 2: Sentinel Analysis Layer */}
        <rect x="246" y="10" width="188" height="64" rx="8" fill="#102A43" />
        <path
          d="M274 29L264 33V42.5C264 49 268.3 54.4 274 56.2C279.7 54.4 284 49 284 42.5V33L274 29Z"
          stroke="#00BAF2"
          strokeWidth="1.5"
        />
        <path d="M270 42.5L272.8 45.2L278.5 39.2" stroke="#00BAF2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <text x="298" y="38" fill="#FFFFFF" fontSize="11.5" fontWeight="600">
          Sentinel Analysis Layer
        </text>
        <text x="298" y="54" fill="#90E0F8" fontSize="9.5">
          {signalCount > 0 ? `${signalCount} signal(s) highlighted` : 'KYC · OTP · Links · Urgency'}
        </text>

        {/* Stage 3: Verdict */}
        <rect
          x="528"
          y="14"
          width="144"
          height="56"
          rx="8"
          fill="#F4F8FC"
          stroke={verdictColor}
          strokeOpacity="0.55"
        />
        <circle cx="550" cy="42" r="8" fill={verdictColor} fillOpacity="0.16" />
        <circle cx="550" cy="42" r="3.5" fill={verdictColor} />
        <text x="568" y="38" fill="#102A43" fontSize="11" fontWeight="600">
          {activeCategory ? `${activeCategory} Risk` : 'Ready'}
        </text>
        <text x="568" y="54" fill="#66788A" fontSize="9.5">
          Explainable guidance
        </text>
      </svg>
    </div>
  );
}
