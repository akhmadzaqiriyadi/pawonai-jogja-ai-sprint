"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Progressive infinite scroll pagination using IntersectionObserver + scroll fallback.
 */
export function useInfiniteList<T>(items: T[], pageSize = 5) {
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const effectiveCount = Math.min(visibleCount, items.length);
  const visibleItems = items.slice(0, effectiveCount);
  const hasMore = effectiveCount < items.length;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(items.length, prev + pageSize));
  }, [items.length, pageSize]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;

    const checkInView = () => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 160) {
        loadMore();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "160px" }
    );
    observer.observe(el);

    // Trigger immediately if sentinel is already within viewport (e.g. desktop screen)
    const raf = window.requestAnimationFrame(checkInView);
    window.addEventListener("scroll", checkInView, { passive: true, capture: true });
    window.addEventListener("resize", checkInView, { passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("scroll", checkInView, true);
      window.removeEventListener("resize", checkInView);
    };
  }, [hasMore, effectiveCount, items.length, loadMore]);

  return { visibleItems, hasMore, sentinelRef, loadMore };
}
