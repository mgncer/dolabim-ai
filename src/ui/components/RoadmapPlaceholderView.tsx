import React from 'react';

interface RoadmapPlaceholderViewProps {
  phaseLabel: string;
  title: string;
  description: string;
  deliverables: readonly string[];
  onGoToWardrobe: () => void;
}

export const RoadmapPlaceholderView: React.FC<RoadmapPlaceholderViewProps> = ({
  phaseLabel,
  title,
  description,
  deliverables,
  onGoToWardrobe,
}) => {
  return (
    <div className="max-w-2xl py-6 sm:py-12">
      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-warm)]">
        {phaseLabel}
      </p>
      <h1 className="mt-2 font-editorial text-[clamp(1.85rem,1.4rem+1.8vw,2.6rem)] font-medium leading-tight text-[var(--ink-primary)]">
        {title}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
        {description}
      </p>

      <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Planlanan Kapsam
        </h2>
        <ul className="mt-3 space-y-2.5 text-sm text-[var(--ink-primary)]">
          {deliverables.map((line) => (
            <li key={line} className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      <button
        type="button"
        onClick={onGoToWardrobe}
        className="mt-8 inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-hairline)] bg-white px-5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
      >
        Dolabıma Dön
      </button>
    </div>
  );
};
