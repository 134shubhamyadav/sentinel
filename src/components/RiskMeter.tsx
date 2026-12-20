import type { RiskCategory } from '../types';

interface RiskMeterProps {
  score: number;
  category: RiskCategory;
  compact?: boolean;
}

export function RiskMeter({ score, category, compact = false }: RiskMeterProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  const color =
    category === 'High'
      ? '#E5484D'
      : category === 'Medium'
        ? '#F59E0B'
        : '#16A36A';

  const bgText =
    category === 'High'
      ? 'text-[#E5484D]'
      : category === 'Medium'
        ? 'text-[#B45309]'
        : 'text-[#16A36A]';

  // Clean semicircular SVG gauge for crisp fintech authority
  const radius = compact ? 42 : 58;
  const stroke = compact ? 8 : 10;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const vbWidth = (radius + stroke) * 2;
  const vbHeight = radius + stroke + 12;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex flex-col items-center">
        <svg
          width={vbWidth}
          height={vbHeight}
          viewBox={`0 0 ${vbWidth} ${vbHeight}`}
          aria-label={`Risk score ${clamped} out of 100 (${category} risk)`}
        >
          <path
            d={`M ${stroke} ${radius + stroke / 2} A ${radius} ${radius} 0 0 1 ${vbWidth - stroke} ${radius + stroke / 2}`}
            fill="none"
            stroke="#E5EAF0"
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <path
            d={`M ${stroke} ${radius + stroke / 2} A ${radius} ${radius} 0 0 1 ${vbWidth - stroke} ${radius + stroke / 2}`}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>
        <div className="absolute bottom-1 text-center">
          <div className={`font-mono font-bold tabular-nums leading-none ${compact ? 'text-2xl' : 'text-3xl'} ${bgText}`}>
            {clamped}
            <span className="text-xs font-medium text-[#64748B]">/100</span>
          </div>
          <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
            {category} risk
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex w-full max-w-[220px] items-center justify-between text-[10px] font-medium text-[#64748B] tabular-nums">
        <span>0–29 Low</span>
        <span>30–59 Med</span>
        <span>60–100 High</span>
      </div>
    </div>
  );
}
