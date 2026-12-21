import React from 'react';

interface BallChipProps {
  eventCode: string;
  isWicket?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const BallChip: React.FC<BallChipProps> = ({ eventCode, isWicket, size = 'md' }) => {
  const code = (eventCode || '0').toUpperCase();

  let styleClass =
    'bg-slate-800/90 text-slate-300 border border-slate-700/80';

  if (isWicket || code === 'W') {
    styleClass =
      'bg-[#EF4444] text-white border border-red-400 shadow-[0_0_12px_rgba(239,68,68,0.45)]';
  } else if (code === '6') {
    styleClass =
      'bg-[#F59E0B]/20 text-[#FBBF24] border border-[#F59E0B]/80 shadow-[0_0_12px_rgba(245,158,11,0.3)]';
  } else if (code === '4') {
    styleClass =
      'bg-[#10B981]/18 text-[#4edea3] border border-[#10B981]/75';
  } else if (code.startsWith('WD') || code.startsWith('NB') || code.startsWith('LB') || code.startsWith('B')) {
    styleClass =
      'bg-sky-500/15 text-sky-300 border border-sky-400/50';
  } else if (code === '0') {
    styleClass =
      'bg-[#1F2937]/90 text-slate-400 border border-slate-700/60';
  }

  const sizeClass =
    size === 'sm'
      ? 'min-w-[26px] h-[26px] px-1.5 text-[11px]'
      : size === 'lg'
        ? 'min-w-[38px] h-[38px] px-2 text-sm'
        : 'min-w-[30px] h-[30px] px-1.5 text-xs';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-display font-bold tabular-nums leading-none select-none shrink-0 ${sizeClass} ${styleClass}`}
      aria-label={isWicket || code === 'W' ? 'Wicket' : `Ball outcome ${code}`}
    >
      {code}
    </span>
  );
};
