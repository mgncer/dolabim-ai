import React from 'react';

export const SilhouetteGuideSvg: React.FC = () => {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end select-none">
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 1600"
        className="absolute inset-0 h-full w-full"
        fill="rgba(24, 24, 27, 0.04)"
        stroke="rgba(24, 24, 27, 0.14)"
        strokeWidth="3"
      >
        <circle cx="600" cy="152" r="55" />
        <path d="M564 224 L438 296 L390 720 L450 720 L474 432 L492 832 L504 1424 L582 1424 L594 896 L606 896 L618 1424 L696 1424 L708 832 L726 432 L750 720 L810 720 L762 296 L636 224 Z" />
      </svg>
      <span className="relative mb-2 rounded-full bg-white/85 px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
        Temsili Oran Rehberi — Sanal Giydirme Değildir
      </span>
    </div>
  );
};
