import React from 'react';
import { Box } from 'lucide-react';
import type { BallEvent } from '../../types';

interface FieldRadarProps {
  balls: BallEvent[];
  onOpen3D?: () => void;
}

const ZONE_ANGLES: Record<string, { angle: number; label: string }> = {
  'straight down the ground': { angle: 175, label: 'Straight' },
  'over long-on': { angle: 148, label: 'Long-on' },
  'deep mid-wicket': { angle: 112, label: 'Mid-wicket' },
  'square leg': { angle: 78, label: 'Square leg' },
  'fine leg': { angle: 34, label: 'Fine leg' },
  'third man': { angle: 326, label: 'Third man' },
  'backward point': { angle: 280, label: 'Point' },
  'extra cover': { angle: 222, label: 'Extra cover' },
};

function getTargetPoint(ball: BallEvent, indexOffset = 0) {
  const meta = ZONE_ANGLES[ball.shotZone || ''] || { angle: 160 + indexOffset * 28, label: 'Straight' };
  const jitter = ((ball.seq * 17) % 14) - 7;
  const rad = ((meta.angle + jitter) * Math.PI) / 180;

  let dist = 28;
  if (ball.runsBatter === 6) dist = 94;
  else if (ball.runsBatter === 4) dist = 86;
  else if (ball.runsBatter === 3) dist = 66;
  else if (ball.runsBatter === 2) dist = 54;
  else if (ball.runsBatter === 1) dist = 42;
  else if (ball.isWicket) dist = 26;
  else dist = 16;

  return {
    x: 110 + Math.sin(rad) * dist,
    y: 110 - Math.cos(rad) * dist,
    label: meta.label,
  };
}

export const FieldRadar: React.FC<FieldRadarProps> = ({ balls, onOpen3D }) => {
  const recent = balls.slice(0, 12).reverse();
  const latest = balls[0] || null;
  const latestMeta = latest ? getTargetPoint(latest) : null;

  return (
    <div className="flex flex-col items-center w-full">
      <div className="flex items-center justify-between w-full max-w-[236px] mb-2">
        <span className="text-[11px] font-semibold text-[var(--kb-text-secondary)]">
          Wagon Wheel
        </span>
        {latest && (
          <span className="text-[10px] font-semibold kb-pill-indigo px-2 py-0.5 rounded-full">
            {latestMeta?.label}
          </span>
        )}
      </div>

      {/* Photorealistic Stadium Aerial Frame -> Click opens full 3D Stadium */}
      <button
        type="button"
        onClick={onOpen3D}
        aria-label="Open interactive 3D cricket stadium view"
        className="group relative w-full max-w-[228px] aspect-square rounded-full p-[4px] bg-gradient-to-br from-white/90 via-indigo-200/70 to-indigo-400/60 dark:from-indigo-300/45 dark:via-indigo-500/20 dark:to-sky-400/30 shadow-[0_18px_36px_-14px_rgba(67,56,202,0.38)] backdrop-blur-md hover:scale-[1.025] transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
      >
        <div className="relative w-full h-full rounded-full overflow-hidden bg-[#1D4024]">
          <img
            src="/images/cricket-field.jpg"
            alt="Aerial view of the cricket stadium"
            className="h-full w-full object-cover scale-[1.03] brightness-[0.94] contrast-[0.96] saturate-[0.92] select-none pointer-events-none"
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(10, 26, 16, 0.04) 45%, rgba(9, 11, 20, 0.32) 100%)',
            }}
          />

          <svg
            viewBox="0 0 220 220"
            className="absolute inset-0 w-full h-full"
            role="img"
            aria-label={
              latest
                ? `Last shot ${latest.eventCode} played toward ${latestMeta?.label}`
                : 'Live cricket wagon wheel'
            }
          >
            {recent.map((ball, i) => {
              const isLatest = ball.seq === latest?.seq;
              if (ball.runsBatter === 0 && !ball.isWicket) return null;
              const pt = getTargetPoint(ball, i);
              const stroke = ball.isWicket
                ? '#FB7185'
                : ball.runsBatter === 6
                  ? '#FBBF24'
                  : ball.runsBatter === 4
                    ? '#A5B4FC'
                    : 'rgba(248, 250, 252, 0.72)';
              const width = isLatest ? 2.8 : 1.3;
              const opacity = isLatest ? 1 : 0.48;

              return (
                <g key={ball.seq} opacity={opacity}>
                  {isLatest && (
                    <line
                      x1="110"
                      y1="110"
                      x2={pt.x}
                      y2={pt.y}
                      stroke="rgba(0,0,0,0.45)"
                      strokeWidth="4.6"
                      strokeLinecap="round"
                    />
                  )}
                  <line
                    x1="110"
                    y1="110"
                    x2={pt.x}
                    y2={pt.y}
                    stroke={stroke}
                    strokeWidth={width}
                    strokeLinecap="round"
                    strokeDasharray={ball.runsBatter < 4 && !ball.isWicket ? '3 3' : undefined}
                    className={isLatest ? 'animate-ray' : undefined}
                  />
                  {ball.isWicket ? (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLatest ? 5.2 : 3.2}
                      fill="#BE123C"
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                  ) : (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLatest ? 4.4 : 2.3}
                      fill={ball.runsBatter === 6 ? '#FBBF24' : ball.runsBatter === 4 ? '#E0E7FF' : '#FFFFFF'}
                      stroke="#312E81"
                      strokeWidth="1.1"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-white/85 dark:bg-[#090B14]/75 backdrop-blur-md border border-white/80 dark:border-white/20 px-3 py-1 text-[10px] font-bold text-[#312E81] dark:text-[#E0E7FF] shadow-[0_6px_18px_-4px_rgba(15,23,42,0.32)]">
            <Box className="h-3 w-3 text-[#4F46E5] dark:text-[#A5B4FC]" aria-hidden="true" />
            3D View
          </span>
        </div>
      </button>

      <div className="mt-2.5 flex items-center justify-center gap-3.5 text-[10.5px] font-medium text-[var(--kb-text-muted)]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Six
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#6366F1]" /> Four
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#BE123C]" /> Wicket
        </span>
      </div>
    </div>
  );
};
