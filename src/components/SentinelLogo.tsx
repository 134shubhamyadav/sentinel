interface SentinelLogoProps {
  compact?: boolean;
  inverted?: boolean;
}

export function SentinelShieldMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M18 2.5L5.5 7.4V17.4C5.5 25.1 10.7 31.3 18 33.5C25.3 31.3 30.5 25.1 30.5 17.4V7.4L18 2.5Z"
        fill="#102A43"
      />
      <path
        d="M18 5.2L8.2 9.1V17.3C8.2 23.6 12.2 28.8 18 30.7C23.8 28.8 27.8 23.6 27.8 17.3V9.1L18 5.2Z"
        stroke="#00BAF2"
        strokeWidth="1.25"
        strokeOpacity="0.45"
      />
      <path
        d="M12.6 18.2L16.3 21.9L23.8 14.1"
        stroke="#00BAF2"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="10.2" r="1.4" fill="#00BAF2" fillOpacity="0.7" />
    </svg>
  );
}

export function SentinelLogo({ compact = false, inverted = false }: SentinelLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <SentinelShieldMark size={compact ? 26 : 30} />
      {!compact && (
        <span
          className={`text-[15px] font-bold tracking-[0.04em] ${
            inverted ? 'text-white' : 'text-[#102A43]'
          }`}
        >
          PAYTM <span className="text-[#00BAF2]">SENTINEL</span>
        </span>
      )}
    </span>
  );
}
