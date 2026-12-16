export type HapticType = 'light' | 'medium' | 'heavy' | 'confirm' | 'reject' | 'tick';

const HAPTICS_STORAGE_KEY = 'hapticsEnabled';

export function isHapticsEnabled(): boolean {
    if (typeof window === 'undefined') return true;
    try {
        return localStorage.getItem(HAPTICS_STORAGE_KEY) !== 'false';
    } catch {
        return true;
    }
}

export function setHapticsEnabled(enabled: boolean) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch {}
}

export function haptic(type: HapticType = 'light', options?: { force?: boolean }) {
    if (typeof window === 'undefined' || !isHapticsEnabled()) return;

    if (!options?.force && (type === 'tick' || type === 'light' || (type as string) === 'selection')) {
        return;
    }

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
            switch (type) {
                case 'tick':
                    navigator.vibrate(4);
                    break;
                case 'light':
                    navigator.vibrate(6);
                    break;
                case 'medium':
                    navigator.vibrate(12);
                    break;
                case 'confirm':
                    navigator.vibrate([10, 28, 14]);
                    break;
                case 'reject':
                    navigator.vibrate([16, 36, 16]);
                    break;
                case 'heavy':
                    navigator.vibrate(18);
                    break;
            }
        }
    } catch {}
}

const springCurveCache = new Map<string, number[]>();

export function getSpringCurve(stiffness = 380, damping = 28, mass = 1, samples = 24): number[] {
    const key = `${stiffness}_${damping}_${mass}_${samples}`;
    const cached = springCurveCache.get(key);
    if (cached) return cached;

    const values: number[] = [];
    const omega0 = Math.sqrt(stiffness / mass);
    const zeta = damping / (2 * Math.sqrt(stiffness * mass));
    const durationSec = 0.32;

    for (let i = 0; i <= samples; i++) {
        const t = (i / samples) * durationSec;
        let pos: number;
        if (zeta < 1) {
            const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
            pos = 1 - Math.exp(-zeta * omega0 * t) * (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
        } else {
            pos = 1 - (1 + omega0 * t) * Math.exp(-omega0 * t);
        }
        values.push(pos);
    }
    values[0] = 0;
    values[values.length - 1] = 1;
    springCurveCache.set(key, values);
    return values;
}

function runWaapi(
    node: Element,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
    persistOnFinish = false
): Animation | null {
    if (typeof node?.animate !== 'function') return null;
    try {
        if (typeof node.getAnimations === 'function') {
            const running = node.getAnimations();
            for (let i = 0; i < running.length; i++) {
                running[i].cancel();
            }
        }
        const anim = node.animate(keyframes, {
            fill: persistOnFinish ? 'both' : 'backwards',
            ...options
        });
        if (!persistOnFinish) {
            anim.onfinish = () => {
                try {
                    anim.cancel();
                } catch {}
            };
        }
        return anim;
    } catch {
        return null;
    }
}

export function waapiToastIn(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 220;
    runWaapi(
        node,
        [
            { transform: 'translate3d(0, -14px, 0) scale(0.96)', opacity: 0 },
            { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 }
        ],
        { duration, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        false
    );
    return { duration };
}

export function waapiToastOut(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 150;
    runWaapi(
        node,
        [
            { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
            { transform: 'translate3d(0, -10px, 0) scale(0.96)', opacity: 0 }
        ],
        { duration, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
        true
    );
    return { duration };
}

export function afterNextPaint(fn: () => void): number {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') {
        fn();
        return 0;
    }
    return requestAnimationFrame(() => {
        fn();
    });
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

export function waapiFade(node: HTMLElement, params?: { duration?: number; delay?: number }) {
    const duration = params?.duration ?? 140;
    const delay = params?.delay ?? 0;
    runWaapi(
        node,
        [{ opacity: 0 }, { opacity: 1 }],
        { duration, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        true
    );
    return { duration, delay };
}

export function waapiSlideIn(node: HTMLElement, params?: { direction?: number; duration?: number }) {
    const duration = params?.duration ?? 190;
    const dir = params?.direction ?? 1;
    const offsetPx = dir >= 0 ? 16 : -16;
    runWaapi(
        node,
        [
            { opacity: 0, transform: `translate3d(${offsetPx}px, 0, 0)` },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        false
    );
    return { duration };
}

export function waapiExpandIn(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 160;
    node.style.transformOrigin = 'top center';
    runWaapi(
        node,
        [
            { opacity: 0, transform: 'translate3d(0, -6px, 0) scaleY(0.97)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)' }
        ],
        { duration, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        false
    );
    return { duration };
}

export function waapiFadeOut(node: HTMLElement, params?: { duration?: number }) {
    if (node.dataset.swipedOut === 'true' || node.querySelector('[data-swiped-out="true"]')) {
        return { duration: 0 };
    }
    const duration = params?.duration ?? 140;
    runWaapi(
        node,
        [{ opacity: 1 }, { opacity: 0 }],
        { duration, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
        true
    );
    return { duration };
}

export function waapiSheetIn(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 180;
    runWaapi(
        node,
        [
            { opacity: 0, transform: 'translate3d(0, 28%, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        {
            duration,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
        },
        true
    );
    return { duration };
}

export function waapiSheetOut(node: HTMLElement, params?: { duration?: number }) {
    if (node.dataset.swipedOut === 'true') {
        return { duration: 0 };
    }
    const duration = params?.duration ?? 145;
    runWaapi(
        node,
        [
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
            { opacity: 0, transform: 'translate3d(0, 28%, 0)' }
        ],
        {
            duration,
            easing: 'cubic-bezier(0.4, 0, 1, 1)'
        },
        true
    );
    return { duration };
}

export function waapiDropdownIn(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 150;
    node.style.transformOrigin = 'top center';
    runWaapi(
        node,
        [
            { opacity: 0, transform: 'translate3d(0, -6px, 0) scaleY(0.95) scaleX(0.99)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1) scaleX(1)' }
        ],
        {
            duration,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
        },
        true
    );
    return { duration };
}

export function waapiDropdownOut(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 110;
    node.style.transformOrigin = 'top center';
    runWaapi(
        node,
        [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1) scaleX(1)' },
            { opacity: 0, transform: 'translate3d(0, -4px, 0) scaleY(0.96) scaleX(0.99)' }
        ],
        {
            duration,
            easing: 'cubic-bezier(0.4, 0, 1, 1)'
        },
        true
    );
    return { duration };
}

export function waapiScaleOut(node: HTMLElement, params?: { duration?: number }) {
    const duration = params?.duration ?? 120;
    runWaapi(
        node,
        [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            { opacity: 0, transform: 'translate3d(0, -4px, 0) scale(0.97)' }
        ],
        {
            duration,
            easing: 'cubic-bezier(0.4, 0, 1, 1)'
        },
        true
    );
    return { duration };
}

export function animateTaskCardPulse(cardEl: HTMLElement | null, isCompleting: boolean) {
    if (!cardEl || typeof cardEl.animate !== 'function') return;

    runWaapi(
        cardEl,
        isCompleting
            ? [
                  { transform: 'scale(1)' },
                  { transform: 'scale(0.975)' },
                  { transform: 'scale(1)' }
              ]
            : [
                  { transform: 'scale(1)' },
                  { transform: 'scale(0.985)' },
                  { transform: 'scale(1)' }
              ],
        {
            duration: 180,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
        },
        false
    );

    const checkCircle = cardEl.querySelector('[data-check-circle]') as HTMLElement | null;
    if (checkCircle && typeof checkCircle.animate === 'function') {
        runWaapi(
            checkCircle,
            [
                { transform: 'scale(0.75)' },
                { transform: 'scale(1.18)' },
                { transform: 'scale(1)' }
            ],
            {
                duration: 200,
                easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
            },
            false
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
            const el = elements[i];
            const id = el.getAttribute('data-flip-id');
            if (id) {
                this.positions.set(id, el.getBoundingClientRect());
            }
        }
    }

    play(container: HTMLElement | null | undefined, movedId?: string) {
        if (!container || this.positions.size === 0) return;

        const elements = container.querySelectorAll<HTMLElement>('[data-flip-id]');
        const tasks: Array<{
            el: HTMLElement;
            id: string;
            first: DOMRect | undefined;
            last: DOMRect;
        }> = [];

        for (let i = 0; i < elements.length; i++) {
            const el = elements[i];
            const id = el.getAttribute('data-flip-id');
            if (!id) continue;
            tasks.push({
                el,
                id,
                first: this.positions.get(id),
                last: el.getBoundingClientRect()
            });
        }

        this.positions.clear();

        for (let i = 0; i < tasks.length; i++) {
            const { el, id, first, last } = tasks[i];

            if (!first) {
                runWaapi(
                    el,
                    [
                        { opacity: 0, transform: 'translate3d(0, -8px, 0)' },
                        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
                    ],
                    { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
                    false
                );
                continue;
            }

            const dy = first.top - last.top;
            const dx = first.left - last.left;

            if (Math.abs(dy) < 1 && Math.abs(dx) < 1) continue;

            if (id === movedId && Math.abs(dy) > 160) {
                runWaapi(
                    el,
                    [
                        { opacity: 0, transform: 'translate3d(0, -12px, 0)' },
                        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
                    ],
                    { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
                    false
                );
            } else {
                const clampedDy = Math.max(-240, Math.min(240, dy));
                runWaapi(
                    el,
                    [
                        { transform: `translate3d(${dx}px, ${clampedDy}px, 0)` },
                        { transform: 'translate3d(0, 0, 0)' }
                    ],
                    {
                        duration: 220,
                        easing: 'cubic-bezier(0.16, 1, 0.3, 1)'
                    },
                    false
                );
            }
        }
    }
}
