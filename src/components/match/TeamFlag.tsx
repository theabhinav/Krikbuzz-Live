import React from 'react';

interface TeamFlagProps {
  code: string;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamFlag: React.FC<TeamFlagProps> = ({ code, size = 'md' }) => {
  const c = (code || '').toUpperCase();
  const dims =
    size === 'sm'
      ? 'h-5 w-7 rounded-[4px]'
      : size === 'lg'
        ? 'h-9 w-13 rounded-[6px]'
        : 'h-7 w-10 rounded-[5px]';

  if (c === 'IND') {
    return (
      <span
        className={`inline-flex overflow-hidden border border-black/15 shadow-sm shrink-0 ${dims}`}
        aria-label="India flag"
      >
        <svg viewBox="0 0 30 20" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect width="30" height="6.67" y="0" fill="#FF9933" />
          <rect width="30" height="6.67" y="6.67" fill="#FFFFFF" />
          <rect width="30" height="6.67" y="13.33" fill="#138808" />
          <circle cx="15" cy="10" r="2.3" fill="none" stroke="#000080" strokeWidth="0.6" />
          <circle cx="15" cy="10" r="0.6" fill="#000080" />
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i * 30 * Math.PI) / 180;
            return (
              <line
                key={i}
                x1="15"
                y1="10"
                x2={15 + Math.cos(angle) * 2.2}
                y2={10 + Math.sin(angle) * 2.2}
                stroke="#000080"
                strokeWidth="0.25"
              />
            );
          })}
        </svg>
      </span>
    );
  }

  if (c === 'AUS') {
    return (
      <span
        className={`inline-flex overflow-hidden border border-black/15 shadow-sm shrink-0 ${dims}`}
        aria-label="Australia flag"
      >
        <svg viewBox="0 0 30 20" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <rect width="30" height="20" fill="#012169" />
          {/* Canton Union Jack motif */}
          <rect width="14" height="9.5" fill="#012169" />
          <path d="M0 0 L14 9.5 M14 0 L0 9.5" stroke="#FFFFFF" strokeWidth="1.9" />
          <path d="M0 0 L14 9.5 M14 0 L0 9.5" stroke="#C8102E" strokeWidth="0.9" />
          <rect x="5.8" y="0" width="2.4" height="9.5" fill="#FFFFFF" />
          <rect x="0" y="3.55" width="14" height="2.4" fill="#FFFFFF" />
          <rect x="6.3" y="0" width="1.4" height="9.5" fill="#C8102E" />
          <rect x="0" y="4.05" width="14" height="1.4" fill="#C8102E" />
          {/* Commonwealth & Southern Cross stars */}
          <circle cx="7" cy="14.5" r="1.4" fill="#FFFFFF" />
          <circle cx="22.5" cy="4.2" r="0.9" fill="#FFFFFF" />
          <circle cx="19.5" cy="8.5" r="0.85" fill="#FFFFFF" />
          <circle cx="25.8" cy="7.8" r="0.85" fill="#FFFFFF" />
          <circle cx="22.5" cy="15.2" r="0.95" fill="#FFFFFF" />
          <circle cx="24.5" cy="11.2" r="0.55" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (c === 'ENG') {
    return (
      <span
        className={`inline-flex overflow-hidden border border-black/15 shadow-sm shrink-0 ${dims}`}
        aria-label="England flag"
      >
        <svg viewBox="0 0 30 20" className="h-full w-full">
          <rect width="30" height="20" fill="#FFFFFF" />
          <rect x="13" width="4" height="20" fill="#CE1124" />
          <rect y="8" width="30" height="4" fill="#CE1124" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center bg-[#0B3D2E] text-[#F6F3EC] font-serif-display font-semibold text-xs border border-[#B08D3B]/50 shrink-0 ${dims}`}
    >
      {c.slice(0, 3)}
    </span>
  );
};
