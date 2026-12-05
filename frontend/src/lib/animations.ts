import gsap from "gsap";

const lastSpringAt = new WeakMap<HTMLElement, number>();

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function resolveButtonScale(el: HTMLElement): number {
  const width = el.getBoundingClientRect().width;
  if (width > 0 && width <= 56) return 0.9;
  if (width >= 260) return 0.96;
  return 0.93;
}

/**
 * Emil Design Eng tactile spring feedback on tap/click.
 */
export function triggerSpringPress(el: HTMLElement | null, scale = 0.93): void {
  if (!el || prefersReducedMotion()) return;
  const now = performance.now();
  const prev = lastSpringAt.get(el) ?? 0;
  if (now - prev < 120) return;
  lastSpringAt.set(el, now);

  gsap.fromTo(
    el,
    { scale },
    {
      scale: 1,
      duration: 0.38,
      ease: "elastic.out(1, 0.55)",
      overwrite: "auto",
      clearProps: "transform",
    }
  );
}

function findInteractiveButton(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const btn = target.closest<HTMLElement>('button, [role="button"]');
  if (!btn) return null;
  if (btn.dataset.noSpring === "true") return null;
  if (btn instanceof HTMLButtonElement && btn.disabled) return null;
  if (btn.getAttribute("aria-disabled") === "true") return null;
  return btn;
}

/**
 * Installs a delegated GSAP spring press/release controller for every button across the app.
 */
export function installGlobalButtonSpring(): () => void {
  if (typeof document === "undefined") return () => {};

  let activeBtn: HTMLElement | null = null;

  const releaseActive = () => {
    const btn = activeBtn;
    if (!btn) return;
    activeBtn = null;
    if (prefersReducedMotion()) return;

    lastSpringAt.set(btn, performance.now());
    gsap.to(btn, {
      scale: 1,
      duration: 0.38,
      ease: "elastic.out(1, 0.55)",
      overwrite: "auto",
      clearProps: "transform",
    });
  };

  const onPointerDown = (e: PointerEvent) => {
    if (prefersReducedMotion()) return;
    const btn = findInteractiveButton(e.target);
    if (!btn) return;
    activeBtn = btn;
    const scale = resolveButtonScale(btn);
    gsap.to(btn, {
      scale,
      duration: 0.1,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  const onClick = (e: MouseEvent) => {
    const btn = findInteractiveButton(e.target);
    if (!btn) return;
    triggerSpringPress(btn, resolveButtonScale(btn));
  };

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", releaseActive, true);
  document.addEventListener("pointercancel", releaseActive, true);
  document.addEventListener("click", onClick, true);
  window.addEventListener("blur", releaseActive);

  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointerup", releaseActive, true);
    document.removeEventListener("pointercancel", releaseActive, true);
    document.removeEventListener("click", onClick, true);
    window.removeEventListener("blur", releaseActive);
  };
}
