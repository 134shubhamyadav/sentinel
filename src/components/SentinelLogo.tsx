interface SentinelLogoProps {
  compact?: boolean;
}

export function SentinelLogo({ compact = false }: SentinelLogoProps) {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M16 2.5L5 6.8V15.4C5 22.3 9.7 28.4 16 30C22.3 28.4 27 22.3 27 15.4V6.8L16 2.5Z"
          fill="#102A43"
        />
        <path
          d="M16 5.2L7.5 8.5V15.3C7.5 20.8 11.1 25.8 16 27.2V5.2Z"
          fill="#00BAF2"
          fillOpacity="0.22"
        />
        <path
          d="M11.6 16.3L14.7 19.4L20.8 12.8"
          stroke="#00BAF2"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="flex items-baseline gap-1.5 tracking-tight">
          <span className="text-[15px] font-bold text-[#102A43]">PAYTM</span>
          <span className="text-[15px] font-semibold text-[#00BAF2]">SENTINEL</span>
        </span>
      )}
    </div>
  );
}
