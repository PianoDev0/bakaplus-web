const INPUT_QUIET_MS = 280;
const STEP_GAP_MS = 32;
const INITIAL_DELAY_MS = 16;

let lastInputAt = -Infinity;
let listening = false;

function trackInput() {
    if (listening || typeof window === 'undefined') return;
    listening = true;
    const mark = () => {
        lastInputAt = performance.now();
    };
    for (const type of ['pointerdown', 'pointerup', 'touchmove', 'wheel', 'keydown']) {
        window.addEventListener(type, mark, { passive: true, capture: true });
    }
}

export function warmWhenIdle(steps: Array<() => void>): () => void {
    if (typeof window === 'undefined' || steps.length === 0) return () => {};
    trackInput();

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let idleId: number | null = null;
    let index = 0;
    const hasIdle = typeof window.requestIdleCallback === 'function';

    const wait = (ms: number) => {
        timer = setTimeout(() => {
            timer = null;
            if (cancelled) return;
            if (hasIdle) {
                idleId = window.requestIdleCallback(() => {
                    idleId = null;
                    run();
                }, { timeout: 1500 });
            } else {
                run();
            }
        }, ms);
    };

    const run = () => {
        if (cancelled || index >= steps.length) return;
        const quietFor = performance.now() - lastInputAt;
        if (quietFor < INPUT_QUIET_MS) {
            wait(INPUT_QUIET_MS - quietFor);
            return;
        }
        steps[index++]();
        if (index < steps.length) wait(STEP_GAP_MS);
    };

    wait(INITIAL_DELAY_MS);

    return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
        if (idleId !== null) window.cancelIdleCallback(idleId);
    };
}

export function afterNextPaint(cb: () => void): () => void {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let channel: MessageChannel | null = null;

    const raf = requestAnimationFrame(() => {
        if (cancelled) return;
        if (typeof MessageChannel !== 'undefined') {
            channel = new MessageChannel();
            channel.port1.onmessage = () => {
                channel = null;
                if (!cancelled) cb();
            };
            channel.port2.postMessage(null);
        } else {
            timer = setTimeout(() => {
                if (!cancelled) cb();
            }, 0);
        }
    });

    return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
        if (timer) clearTimeout(timer);
        if (channel) {
            channel.port1.onmessage = null;
            channel.port1.close();
            channel.port2.close();
            channel = null;
        }
    };
}
