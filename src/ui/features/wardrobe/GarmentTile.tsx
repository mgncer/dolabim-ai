import React from 'react';
import { Heart } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  LIFECYCLE_LABELS,
  type Garment,
} from '../../../core/domain/garment.ts';
import type { GarmentCleanlinessEstimate } from '../../../core/services/laundryEstimator.ts';
import { BlobImage } from '../../components/BlobImage.tsx';

interface GarmentTileProps {
  garment: Garment;
  cleanliness?: GarmentCleanlinessEstimate;
  onOpen: (garment: Garment) => void;
  onToggleFavorite: (id: string) => void;
}

export const GarmentTile: React.FC<GarmentTileProps> = ({
  garment,
  cleanliness,
  onOpen,
  onToggleFavorite,
}) => {
  const showMutedStatus = garment.lifecycleStatus !== 'active';
  const showConditionNote = garment.condition !== 'good';
  const showCleanlinessAlert =
    !showConditionNote &&
    cleanliness !== undefined &&
    (cleanliness.level === 'needs_wash' || cleanliness.level === 'wash_soon');

  return (
    <article className="group flex flex-col min-w-0">
      <div className="relative aspect-[3/4] w-full bg-[var(--bg-studio-pure)] overflow-hidden">
        <button
          type="button"
          onClick={() => onOpen(garment)}
          aria-label={`${garment.name} detaylarını aç`}
          className="absolute inset-0 flex items-center justify-center p-4 sm:p-5 cursor-pointer transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        >
          <BlobImage
            blobId={garment.processedImageBlobId}
            alt={garment.name}
            className="max-h-full max-w-full object-contain select-none"
          />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(garment.id);
          }}
          aria-label={
            garment.isFavorite
              ? `${garment.name} favorilerden çıkar`
              : `${garment.name} favorilere ekle`
          }
          aria-pressed={garment.isFavorite}
          className={`absolute top-1.5 right-1.5 inline-flex h-11 w-11 items-center justify-center rounded-full transition-opacity transition-colors cursor-pointer ${
            garment.isFavorite
              ? 'text-[var(--accent-warm)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] sm:opacity-45 sm:group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <Heart className="h-4 w-4" fill={garment.isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="pt-2 flex items-start justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onOpen(garment)}
          className="text-left min-w-0 flex-1 min-h-11 py-0.5 cursor-pointer"
        >
          <h2 className="text-[13px] sm:text-sm font-medium text-[var(--ink-primary)] leading-snug line-clamp-2">
            {garment.name}
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-[var(--ink-muted)] flex items-center gap-1.5 flex-wrap">
            <span>{CATEGORY_LABELS[garment.category]}</span>
            {showMutedStatus && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--accent-warm)] font-medium">
                  {LIFECYCLE_LABELS[garment.lifecycleStatus]}
                </span>
              </>
            )}
            {showConditionNote && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#8B2626] font-medium">
                  {CONDITION_LABELS[garment.condition]}
                </span>
              </>
            )}
            {showCleanlinessAlert && cleanliness && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    cleanliness.level === 'needs_wash'
                      ? 'text-[#8B2626] font-medium'
                      : 'text-[var(--accent-warm)] font-medium'
                  }
                >
                  {cleanliness.badgeLabel}
                </span>
              </>
            )}
          </p>
        </button>

        <span
          title={`Renk: ${garment.primaryColorHex}`}
          aria-hidden="true"
          className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
          style={{ backgroundColor: garment.primaryColorHex }}
        />
      </div>
    </article>
  );
};
