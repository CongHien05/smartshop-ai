'use client';

import { useEffect, useRef, useCallback, useState } from 'react';

/**
 * Hook for managing video visibility using IntersectionObserver + Page Visibility API.
 * Returns whether the element is "active" (visible in viewport AND tab is focused).
 */
export function useVideoVisibility(threshold = 0.6) {
  const ref = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(true);

  // Page Visibility API
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // IntersectionObserver
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  const isActive = isInView && isTabVisible;

  return { ref, isActive, isInView, isTabVisible };
}

/**
 * Hook for observing which video in a scroll-snap container is currently centered.
 * Returns the index of the active video.
 */
export function useActiveVideoIndex() {
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const registerItem = useCallback((index: number, el: HTMLDivElement | null) => {
    if (el) {
      itemRefs.current.set(index, el);
    } else {
      itemRefs.current.delete(index);
    }
  }, []);

  useEffect(() => {
    const items = itemRefs.current;
    if (items.size === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            // Find the index of this element
            for (const [idx, el] of items.entries()) {
              if (el === entry.target) {
                setActiveIndex(idx);
                break;
              }
            }
          }
        }
      },
      {
        root: containerRef.current,
        threshold: 0.6,
      }
    );

    for (const el of items.values()) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  return { containerRef, registerItem, activeIndex };
}
