import { useEffect } from 'react';

function findScrollableAncestor(el: HTMLElement | null): HTMLElement | null {
  let cur = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 2) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Adds Apple-style perceived scroll fluidity:
 * - Desktop: lightweight inertial wheel damping (60/120fps rAF lerp) that never fights nested scroll areas
 * - Mobile + Desktop: GPU-composited scroll parallax variable (--ax-scroll-y), scroll-reactive header state,
 *   and gentle IntersectionObserver reveals for `.ax-scroll-reveal` blocks.
 */
export function useFluidScroll(routeKey: string) {
  // 1. Scroll-linked visual cues (GPU parallax var + scrolled header state)
  useEffect(() => {
    let rafId = 0;
    const root = document.documentElement;

    const updateScrollVars = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      root.style.setProperty('--ax-scroll-y', `${Math.min(y, 420)}px`);
      root.dataset.scrolled = y > 12 ? 'true' : 'false';
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScrollVars);
      }
    };

    updateScrollVars();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [routeKey]);

  // 2. Smooth IntersectionObserver glide-in for `.ax-scroll-reveal` elements
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.ax-scroll-reveal'));
    if (!targets.length) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      for (const el of targets) el.classList.add('is-visible');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
    );

    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
  }, [routeKey]);

  // 3. Desktop-only inertial wheel smoothing (never hijacks touch scrolling on mobile)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    if (reduced || coarse) return;

    let currentY = window.scrollY;
    let targetY = window.scrollY;
    let rafId = 0;
    let isAnimating = false;

    const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const step = () => {
      const diff = targetY - currentY;
      if (Math.abs(diff) < 0.45) {
        currentY = targetY;
        window.scrollTo(0, Math.round(targetY));
        isAnimating = false;
        rafId = 0;
        return;
      }
      currentY += diff * 0.115;
      window.scrollTo(0, currentY);
      rafId = window.requestAnimationFrame(step);
    };

    const onWheel = (e: WheelEvent) => {
      // Allow zoom (Ctrl/Meta) or horizontal trackpad scroll natively
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const targetEl = e.target as HTMLElement | null;
      if (findScrollableAncestor(targetEl)) return;

      e.preventDefault();
      if (!isAnimating) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
      // Normalize line/page wheel deltas gently
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 32;
      else if (e.deltaMode === 2) delta *= window.innerHeight * 0.85;

      targetY = Math.min(maxScroll(), Math.max(0, targetY + delta * 0.92));

      if (!isAnimating) {
        isAnimating = true;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onNativeScroll = () => {
      if (!isAnimating) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onNativeScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onNativeScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [routeKey]);
}
