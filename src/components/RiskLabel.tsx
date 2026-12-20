import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { RiskCategory } from '../types';

interface RiskLabelProps {
  category: RiskCategory;
  score?: number;
  showIcon?: boolean;
}

export function RiskLabel({ category, score, showIcon = true }: RiskLabelProps) {
  const styles: Record<RiskCategory, { text: string; bg: string; Icon: typeof CheckCircle2 }> = {
    Low: {
      text: 'text-[#16A36A]',
      bg: 'bg-[#16A36A]/10',
      Icon: CheckCircle2,
    },
    Medium: {
      text: 'text-[#B45309]',
      bg: 'bg-[#F59E0B]/15',
      Icon: AlertTriangle,
    },
    High: {
      text: 'text-[#E5484D]',
      bg: 'bg-[#E5484D]/10',
      Icon: ShieldAlert,
    },
  };

  const { text, bg, Icon } = styles[category];

  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${bg} ${text}`}
    >
      {showIcon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{category} risk</span>
      {typeof score === 'number' && (
        <span className="font-mono font-medium opacity-80 tabular-nums">· {score}</span>
      )}
    </span>
  );
}
