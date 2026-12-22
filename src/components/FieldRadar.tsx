import React from 'react';
import { Box } from 'lucide-react';
import type { BallEvent } from '../types';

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

  const cx = 110;
  const cy = 110;
  return {
    x: cx + Math.sin(rad) * dist,
    y: cy - Math.cos(rad) * dist,
    label: meta.label,
  };
}

export const FieldRadar: React.FC<FieldRadarProps> = ({ balls, onOpen3D }) => {
  const recent = balls.slice(0, 12).reverse(); // oldest -> newest so latest draws on top
  const latest = balls[0] || null;
  const latestMeta = latest ? getTargetPoint(latest) : null;

  return (
    <div className="flex flex-col items-center w-full">
      <div className="flex items-center justify-between w-full max-w-[252px] mb-2.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#57534E]">
          Field & Wagon Radar
        </span>
        {latest && (
          <span className="text-[10px] font-medium text-[#124234] bg-[#124234]/10 border border-[#124234]/15 px-2 py-0.5 rounded-full">
            {latestMeta?.label}
          </span>
        )}
      </div>

      {/* Clickable Realistic Aerial Stadium Frame -> Opens Full 3D View */}
      <button
        type="button"
        onClick={onOpen3D}
        aria-label="Open interactive 3D cricket ground view"
        className="group relative w-full max-w-[244px] aspect-square rounded-full p-[3px] bg-gradient-to-br from-[#C4A152] via-[#E5D4A1] to-[#8F702B] shadow-[0_14px_30px_-10px_rgba(16,59,46,0.38)] hover:scale-[1.02] transition-transform cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3D2E]"
      >
        <div className="relative w-full h-full rounded-full overflow-hidden bg-[#1D4024]">
          <img
            src="/images/cricket-field.jpg"
            alt="Aerial view of the cricket ground"
            className="h-full w-full object-cover scale-[1.03] brightness-[0.94] contrast-[0.96] saturate-[0.92] select-none pointer-events-none"
            draggable={false}
          />
          {/* Gentle vignette for soft eye comfort and clear ray contrast */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(10, 26, 16, 0.04) 45%, rgba(8, 22, 13, 0.34) 100%)',
            }}
          />

          {/* Interactive Shot Trajectories Overlay */}
          <svg
            viewBox="0 0 220 220"
            className="absolute inset-0 w-full h-full"
            role="img"
            aria-label={
              latest
                ? `Last shot ${latest.eventCode} played toward ${latestMeta?.label}`
                : 'Live cricket field radar'
            }
          >
            {recent.map((ball, i) => {
              const isLatest = ball.seq === latest?.seq;
              if (ball.runsBatter === 0 && !ball.isWicket) return null;
              const pt = getTargetPoint(ball, i);
              const stroke = ball.isWicket
                ? '#F43F5E'
                : ball.runsBatter === 6
                  ? '#F2CA52'
                  : ball.runsBatter === 4
                    ? '#F8F5EE'
                    : 'rgba(248, 245, 238, 0.72)';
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
                      fill={ball.runsBatter === 6 ? '#F2CA52' : ball.runsBatter === 4 ? '#FFFFFF' : '#D9F99D'}
                      stroke="#103B2E"
                      strokeWidth="1.1"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Subtle Open-3D badge */}
          <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-[#0B3D2E]/88 border border-[#D1B262]/65 px-2.5 py-0.5 text-[10px] font-semibold text-[#F6F3EC] shadow-md opacity-90 group-hover:opacity-100 group-hover:bg-[#0B3D2E] transition">
            <Box className="h-3 w-3 text-[#E6CF8E]" aria-hidden="true" />
            3D View
          </span>
        </div>
      </button>

      {/* Exact-match Legend */}
      <div className="mt-3 flex items-center justify-center gap-4 text-[10.5px] font-medium text-[#57534E]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D1A83A] border border-[#8F702B]/40" /> Six
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FFFFFF] border border-[#124234]/50" /> Four
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#BE123C] border border-[#FFFFFF]/60" /> Wicket
        </span>
      </div>
    </div>
  );
};
