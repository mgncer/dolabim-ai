import React, { useEffect, useState } from 'react';
import { blobUrlCache } from '../state/useWardrobeStore.ts';

interface BlobImageProps {
  blobId: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
}

export const BlobImage: React.FC<BlobImageProps> = ({
  blobId,
  alt,
  className = '',
  width = 300,
  height = 400,
}) => {
  const [url, setUrl] = useState<string | null>(() => blobUrlCache.getCached(blobId) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = blobUrlCache.getCached(blobId);
    if (cached) {
      setUrl(cached);
      setFailed(false);
      return;
    }

    setFailed(false);
    blobUrlCache
      .getUrl(blobId)
      .then((resolved) => {
        if (!active) return;
        if (resolved) {
          setUrl(resolved);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [blobId]);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt || 'Görsel bulunamadı'}
        className={`flex items-center justify-center bg-[#F3F1EC] text-[11px] text-[var(--ink-muted)] text-center px-2 ${className}`}
      >
        Görsel bulunamadı
      </div>
    );
  }

  if (!url) {
    return (
      <div
        aria-hidden="true"
        className={`animate-pulse bg-[#F4F2EE] ${className}`}
      />
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => setFailed(true)}
    />
  );
};
