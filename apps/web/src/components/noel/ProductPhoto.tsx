'use client';

import React, { useState } from 'react';
import { DEMO_MODE } from '@/lib/mocks';
import { resolveWebProductImage } from '@/lib/noel/demo-media';

interface ProductPhotoProps {
  productId: string;
  productName: string;
  imageUrl?: string | null;
  allowDemoIllustration?: boolean;
  className?: string;
  imgClassName?: string;
}

/**
 * Displays real product photo from API when available, or studio `.webp` illustration
 * strictly in Demo Mode (never in Real Mode, never on TrustLens evidence claims).
 * Uses one-shot `onError` fallback to neutral initial placeholder with zero retry loops.
 */
export default function ProductPhoto({
  productId,
  productName,
  imageUrl,
  allowDemoIllustration = true,
  className = '',
  imgClassName = '',
}: ProductPhotoProps) {
  const [failed, setFailed] = useState(false);

  const resolved = resolveWebProductImage({
    productId,
    imageUrl,
    isDemoMode: DEMO_MODE,
    allowDemoIllustration,
  });

  if (resolved.src && !failed) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-[var(--color-card-stage,#F3F1EC)] ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolved.src}
          alt={productName}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-[1.03] ${imgClassName}`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-[var(--color-card-stage,#F1F5F9)] ${className}`}
    >
      <span
        className="text-4xl font-black text-slate-300 select-none"
        aria-hidden="true"
      >
        {productName.charAt(0)}
      </span>
    </div>
  );
}
