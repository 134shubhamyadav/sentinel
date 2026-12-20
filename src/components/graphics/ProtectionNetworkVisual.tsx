export function ProtectionNetworkVisual() {
  return (
    <svg
      viewBox="0 0 360 190"
      fill="none"
      className="h-auto w-full max-w-[340px] select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sn-glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#00BAF2" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#00BAF2" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="sn-shield" x1="180" y1="36" x2="180" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00BAF2" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0B1F33" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Subtle concentric radar rings */}
      <circle cx="180" cy="95" r="76" stroke="#00BAF2" strokeOpacity="0.12" strokeWidth="1" />
      <circle cx="180" cy="95" r="56" stroke="#00BAF2" strokeOpacity="0.18" strokeWidth="1" strokeDasharray="4 6" />
      <circle cx="180" cy="95" r="72" fill="url(#sn-glow)" />

      {/* Incoming protected flow paths */}
      <path
        d="M16 42 C72 42, 92 78, 134 86"
        stroke="#00BAF2"
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeDasharray="4 5"
        className="animate-dash-flow"
      />
      <path
        d="M16 96 C66 96, 98 96, 134 96"
        stroke="#159B70"
        strokeOpacity="0.7"
        strokeWidth="1.75"
        strokeDasharray="5 5"
        className="animate-dash-flow"
      />
      <path
        d="M16 150 C72 150, 92 114, 134 106"
        stroke="#E8A23A"
        strokeOpacity="0.55"
        strokeWidth="1.5"
        strokeDasharray="3 5"
        className="animate-dash-flow"
      />

      {/* Outgoing verified paths */}
      <path
        d="M226 88 C268 88, 286 58, 342 58"
        stroke="#159B70"
        strokeOpacity="0.6"
        strokeWidth="1.5"
      />
      <path
        d="M226 102 C268 102, 286 130, 342 130"
        stroke="#00BAF2"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />

      {/* Incoming source nodes */}
      <g>
        <circle cx="16" cy="42" r="5" fill="#0B1F33" stroke="#00BAF2" strokeWidth="1.5" />
        <text x="27" y="45" fill="#CBD5E1" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          SMS / Call
        </text>
      </g>
      <g>
        <circle cx="16" cy="96" r="5" fill="#0B1F33" stroke="#159B70" strokeWidth="1.5" />
        <text x="27" y="99" fill="#CBD5E1" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          UPI Payee
        </text>
      </g>
      <g>
        <circle cx="16" cy="150" r="5" fill="#0B1F33" stroke="#E8A23A" strokeWidth="1.5" />
        <text x="27" y="153" fill="#CBD5E1" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          Disputes
        </text>
      </g>

      {/* Outgoing verified nodes */}
      <g>
        <circle cx="342" cy="58" r="5" fill="#159B70" />
        <text x="284" y="46" fill="#9AE6B4" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          Safe Check
        </text>
      </g>
      <g>
        <circle cx="342" cy="130" r="5" fill="#00BAF2" />
        <text x="281" y="149" fill="#90E0F8" fontSize="9.5" fontFamily="Plus Jakarta Sans, sans-serif">
          Audit Trail
        </text>
      </g>

      {/* Central Geometric Shield */}
      <g className="animate-orb-breathe" style={{ transformOrigin: '180px 95px' }}>
        <path
          d="M180 42L141 57.5V91.5C141 118.2 157.8 139.6 180 147C202.2 139.6 219 118.2 219 91.5V57.5L180 42Z"
          fill="url(#sn-shield)"
          stroke="#00BAF2"
          strokeWidth="1.75"
        />
        <path
          d="M164 94.5L175.2 105.7L197.5 82.5"
          stroke="#FFFFFF"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
