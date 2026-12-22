import React from 'react';

interface BallChipProps {
  eventCode: string;
  isWicket?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const BallChip: React.FC<BallChipProps> = ({ eventCode, isWicket, size = 'md' }) => {
  const code = (eventCode || '0').toUpperCase();

  let styleClass =
    'bg-[#F6F3EC] text-[#334155] border border-[#D8D0BE]';

  if (isWicket || code === 'W') {
    styleClass =
      'bg-[#9E222B] text-white border border-[#7E1820] shadow-[0_2px_8px_rgba(158,34,43,0.32)]';
  } else if (code === '6') {
    styleClass =
      'bg-gradient-to-br from-[#C9A44C] to-[#A6802E] text-white border border-[#8E6C22] shadow-[0_2px_8px_rgba(176,141,59,0.34)]';
  } else if (code === '4') {
    styleClass =
      'bg-[#0B3D2E] text-[#F6F3EC] border border-[#082B20] shadow-[0_2px_8px_rgba(11,61,46,0.25)]';
  } else if (
    code.startsWith('WD') ||
    code.startsWith('NB') ||
    code.startsWith('LB') ||
    code.startsWith('B')
  ) {
    styleClass =
      'bg-[#112240]/8 text-[#112240] border border-[#112240]/25';
  } else if (code === '0') {
    styleClass =
      'bg-white text-[#94A3B8] border border-[#E4DEC9]';
  }

  const sizeClass =
    size === 'sm'
      ? 'min-w-[27px] h-[27px] px-1.5 text-[10px]'
      : size === 'lg'
        ? 'min-w-[40px] h-[40px] px-2 text-xs'
        : 'min-w-[33px] h-[33px] px-2 text-[11px]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-mono-num font-semibold leading-none select-none shrink-0 ${sizeClass} ${styleClass}`}
      aria-label={isWicket || code === 'W' ? 'Wicket' : `Ball outcome ${code}`}
    >
      {code}
    </span>
  );
};
