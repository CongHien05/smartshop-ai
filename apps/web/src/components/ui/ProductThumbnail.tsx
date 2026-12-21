'use client';

import React, { useState } from 'react';

interface ProductThumbnailProps {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackTextClassName?: string;
  fit?: 'cover' | 'contain';
  priority?: boolean;
}

export default function ProductThumbnail({
  src,
  alt,
  className = '',
  imgClassName = '',
  fallbackTextClassName = 'text-3xl',
  fit = 'cover',
  priority = false,
}: ProductThumbnailProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const validSrc = typeof src === 'string' && src.trim().length > 0 ? src.trim() : null;
  const hasError = Boolean(validSrc && failedSrc === validSrc);
  const isLoaded = Boolean(validSrc && loadedSrc === validSrc);
  const showImage = Boolean(validSrc && !hasError);
  const initial = (alt?.trim().charAt(0) || 'S').toUpperCase();

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-slate-100 to-indigo-50/70 flex items-center justify-center ${className}`}
    >
      {showImage && !isLoaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200"
        />
      )}

      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={validSrc!}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoadedSrc(validSrc)}
          onError={() => setFailedSrc(validSrc)}
          className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} transition-opacity duration-300 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      ) : (
        <span
          className={`font-black text-indigo-300/90 select-none ${fallbackTextClassName}`}
          aria-hidden="true"
        >
          {initial}
        </span>
      )}
    </div>
  );
}
