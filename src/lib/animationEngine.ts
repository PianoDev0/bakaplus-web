let cachedHapticsEnabled: boolean | null = null;

export function setHapticsEnabled(enabled: boolean) {
    cachedHapticsEnabled = enabled;
}

export function haptic(type: 'light' | 'medium' | 'heavy' | 'confirm' | 'reject' | 'tick' = 'light', options?: { force?: boolean }) {
    if (typeof window === 'undefined') return;
    if (!options?.force && (type === 'tick' || type === 'light' || (type as string) === 'selection')) {
        return;
    }
    if (cachedHapticsEnabled === null) {
        try {
            cachedHapticsEnabled = localStorage.getItem('hapticsEnabled') !== 'false';
        } catch {
            cachedHapticsEnabled = true;
        }
    }
    if (!cachedHapticsEnabled) return;

    try {
        const android = (window as any).AndroidApp;
        if (android && typeof android.performHaptic === 'function') {
            let nativeType = 'tick';
            if (type === 'confirm') nativeType = 'success';
            else if (type === 'reject') nativeType = 'error';
            else if (type === 'medium' || type === 'heavy') nativeType = type;
            android.performHaptic(nativeType);
            if (typeof android.hasNativeVibrator === 'function' && android.hasNativeVibrator()) {
                return;
            }
        }
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            const pattern: Record<string, number | number[]> = {
                tick: 4,
                light: 6,
                medium: 12,
                confirm: [10, 28, 14],
                reject: [16, 36, 16],
                heavy: 18
            };
            navigator.vibrate(pattern[type] ?? 6);
        }
    } catch {}
}

function runWaapi(
    node: Element,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
    persistOnFinish = false,
    willChange = ''
): Animation | null {
    if (typeof node?.animate !== 'function') return null;
    try {
        if (typeof node.getAnimations === 'function') {
            const running = node.getAnimations();
            for (let i = 0; i < running.length; i++) running[i].cancel();
        }
        const el = node as HTMLElement;
        if (willChange && el.style) el.style.willChange = willChange;
        const anim = node.animate(keyframes, {
            fill: persistOnFinish ? 'both' : 'backwards',
            ...options
        });
        if (!persistOnFinish) {
            const cleanup = () => {
                if (willChange && el.style && el.style.willChange === willChange) {
                    el.style.willChange = '';
                }
                try { anim.cancel(); } catch {}
            };
            anim.onfinish = cleanup;
            anim.oncancel = cleanup;
        }
        return anim;
    } catch {
        return null;
    }
}

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';

function makeWaapi(
    defaultDuration: number,
    easing: string,
    keyframes: Keyframe[] | ((params?: any) => Keyframe[]),
    options?: { persist?: boolean; originTop?: boolean; checkSwipeOut?: boolean; querySwipeOut?: boolean; willChange?: string }
) {
    return (node: HTMLElement, params?: { duration?: number; delay?: number; direction?: number }) => {
        if (options?.checkSwipeOut && node.dataset.swipedOut === 'true') return { duration: 0 };
        if (options?.querySwipeOut && (node.dataset.swipedOut === 'true' || node.querySelector('[data-swiped-out="true"]'))) {
            return { duration: 0 };
        }
        if (options?.originTop) node.style.transformOrigin = 'top center';
        const duration = params?.duration ?? defaultDuration;
        const delay = params?.delay ?? 0;
        const frames = typeof keyframes === 'function' ? keyframes(params) : keyframes;
        runWaapi(node, frames, { duration, ...(delay ? { delay } : {}), easing }, options?.persist ?? false, options?.willChange ?? '');
        if (!options?.persist) return { duration: 0 };
        return delay ? { duration, delay } : { duration };
    };
}

export const waapiToastIn = makeWaapi(200, EASE_OUT, [
    { transform: 'translate3d(0, -14px, 0) scale(0.96)', opacity: 0 },
    { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 }
], { willChange: 'transform, opacity' });

export const waapiToastOut = makeWaapi(140, EASE_IN, [
    { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
    { transform: 'translate3d(0, -10px, 0) scale(0.96)', opacity: 0 }
], { persist: true, willChange: 'transform, opacity' });

export const waapiFade = makeWaapi(110, EASE_OUT, [{ opacity: 0 }, { opacity: 1 }], { willChange: 'opacity' });

export const waapiFadeOut = makeWaapi(110, EASE_IN, [{ opacity: 1 }, { opacity: 0 }], { persist: true, querySwipeOut: true, willChange: 'opacity' });

export const waapiSlideIn = makeWaapi(180, EASE_OUT, (p?: { direction?: number }) => [
    { opacity: 0, transform: `translate3d(${(p?.direction ?? 1) >= 0 ? 16 : -16}px, 0, 0)` },
    { opacity: 1, transform: 'translate3d(0, 0, 0)' }
], { willChange: 'transform, opacity' });

export const waapiExpandIn = makeWaapi(150, EASE_OUT, [
    { opacity: 0, transform: 'translate3d(0, -6px, 0) scaleY(0.97)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)' }
], { originTop: true, willChange: 'transform, opacity' });

export const waapiSheetIn = makeWaapi(145, EASE_OUT, [
    { transform: 'translate3d(0, 22px, 0) scale(0.985)' },
    { transform: 'translate3d(0, 0, 0) scale(1)' }
], { willChange: 'transform' });

export const waapiSheetOut = makeWaapi(115, EASE_IN, [
    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    { opacity: 0, transform: 'translate3d(0, 18px, 0) scale(0.985)' }
], { persist: true, checkSwipeOut: true, willChange: 'transform, opacity' });

export const waapiDropdownIn = makeWaapi(135, EASE_OUT, [
    { opacity: 0, transform: 'translate3d(0, -6px, 0) scaleY(0.95) scaleX(0.99)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1) scaleX(1)' }
], { originTop: true, willChange: 'transform, opacity' });

export const waapiDropdownOut = makeWaapi(100, EASE_IN, [
    { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1) scaleX(1)' },
    { opacity: 0, transform: 'translate3d(0, -4px, 0) scaleY(0.96) scaleX(0.99)' }
], { persist: true, originTop: true, willChange: 'transform, opacity' });

export const waapiScaleOut = makeWaapi(110, EASE_IN, [
    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    { opacity: 0, transform: 'translate3d(0, -4px, 0) scale(0.97)' }
], { persist: true, willChange: 'transform, opacity' });

export function afterNextPaint(fn: () => void): () => void {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') {
        fn();
        return () => {};
    }
    let cancelled = false;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
        if (cancelled) return;
        raf2 = requestAnimationFrame(() => {
            if (!cancelled) fn();
        });
    });
    return () => {
        cancelled = true;
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
    };
}

export function scheduleAfterAnimation(fn: () => void, delayMs = 180) {
    if (typeof window === 'undefined') {
        fn();
        return;
    }
    setTimeout(() => {
        if ('requestIdleCallback' in window) {
            (window as any).requestIdleCallback(() => fn(), { timeout: 300 });
        } else {
            requestAnimationFrame(() => fn());
        }
    }, delayMs);
}

export function animateTaskCardPulse(cardEl: HTMLElement | null, isCompleting: boolean) {
    if (!cardEl || typeof cardEl.animate !== 'function') return;
    runWaapi(
        cardEl,
        [{ transform: 'scale(1)' }, { transform: `scale(${isCompleting ? 0.975 : 0.985})` }, { transform: 'scale(1)' }],
        { duration: 180, easing: EASE_OUT }
    );
    const checkCircle = cardEl.querySelector('[data-check-circle]') as HTMLElement | null;
    if (checkCircle && typeof checkCircle.animate === 'function') {
        runWaapi(
            checkCircle,
            [{ transform: 'scale(0.75)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
            { duration: 200, easing: EASE_OUT }
        );
    }
}

export class FlipLayoutEngine {
    private positions = new Map<string, DOMRect>();

    capture(container: HTMLElement | null | undefined) {
        this.positions.clear();
        if (!container) return;
        const elements = container.querySelectorAll<HTMLElement>('[data-flip-id]');
        for (let i = 0; i < elements.length; i++) {
            const id = elements[i].getAttribute('data-flip-id');
            if (id) this.positions.set(id, elements[i].getBoundingClientRect());
        }
    }

    play(container: HTMLElement | null | undefined, movedId?: string) {
        if (!container || this.positions.size === 0) return;
        const elements = container.querySelectorAll<HTMLElement>('[data-flip-id]');
        const tasks: Array<{ el: HTMLElement; id: string; first?: DOMRect; last: DOMRect }> = [];
        for (let i = 0; i < elements.length; i++) {
            const el = elements[i];
            const id = el.getAttribute('data-flip-id');
            if (id) tasks.push({ el, id, first: this.positions.get(id), last: el.getBoundingClientRect() });
        }
        this.positions.clear();

        for (const { el, id, first, last } of tasks) {
            if (!first) {
                runWaapi(el, [{ opacity: 0, transform: 'translate3d(0, -8px, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }], { duration: 200, easing: EASE_OUT });
                continue;
            }
            const dy = first.top - last.top;
            const dx = first.left - last.left;
            if (Math.abs(dy) < 1 && Math.abs(dx) < 1) continue;
            if (id === movedId && Math.abs(dy) > 160) {
                runWaapi(el, [{ opacity: 0, transform: 'translate3d(0, -12px, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }], { duration: 220, easing: EASE_OUT });
            } else {
                const clampedDy = Math.max(-240, Math.min(240, dy));
                runWaapi(el, [{ transform: `translate3d(${dx}px, ${clampedDy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }], { duration: 220, easing: EASE_OUT });
            }
        }
    }
}
