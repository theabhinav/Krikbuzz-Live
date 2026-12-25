import React from 'react';

interface BallChipProps {
  eventCode: string;
  isWicket?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const BallChip: React.FC<BallChipProps> = ({ eventCode, isWicket, size = 'md' }) => {
  const code = (eventCode || '0').toUpperCase();

  let styleClass =
    'bg-[var(--kb-surface-soft)] text-[var(--kb-text-secondary)] border border-[var(--kb-border-strong)] backdrop-blur-sm';

  if (isWicket || code === 'W') {
    styleClass =
      'bg-[#BE123C] text-white border border-[#9F1239] shadow-[0_2px_10px_rgba(190,18,60,0.28)]';
  } else if (code === '6') {
    styleClass =
      'bg-[#B45309] dark:bg-[#D97706] text-white border border-[#92400E] dark:border-[#F59E0B]/50 shadow-[0_2px_10px_rgba(180,83,9,0.26)]';
  } else if (code === '4') {
    styleClass =
      'bg-[var(--kb-indigo-soft)] text-[var(--kb-indigo)] border border-[var(--kb-indigo-border)]';
  } else if (
    code.startsWith('WD') ||
    code.startsWith('NB') ||
    code.startsWith('LB') ||
    code.startsWith('B')
  ) {
    styleClass =
      'bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/30';
  } else if (code === '0') {
    styleClass =
      'bg-[var(--kb-surface-muted)] text-[var(--kb-text-muted)] border border-[var(--kb-border)] backdrop-blur-sm';
  }

  const sizeClass =
    size === 'sm'
      ? 'min-w-[26px] h-[26px] px-1.5 text-[10px]'
      : size === 'lg'
        ? 'min-w-[38px] h-[38px] px-2 text-xs'
        : 'min-w-[32px] h-[32px] px-2 text-[11px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-mono-num font-semibold leading-none select-none shrink-0 ${sizeClass} ${styleClass}`}
      aria-label={isWicket || code === 'W' ? 'Wicket' : `Ball outcome ${code}`}
    >
      {code}
    </span>
  );
};
