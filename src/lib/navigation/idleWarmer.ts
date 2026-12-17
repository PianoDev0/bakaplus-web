interface IdleWarmOptions {
    initialDelayMs?: number;
    stepGapMs?: number;
    inputQuietMs?: number;
    minIdleRemainingMs?: number;
}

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

export function warmWhenIdle(steps: Array<() => void>, opts?: IdleWarmOptions): () => void {
    if (typeof window === 'undefined' || steps.length === 0) return () => {};
    trackInput();

    const initialDelayMs = opts?.initialDelayMs ?? 900;
    const stepGapMs = opts?.stepGapMs ?? 240;
    const inputQuietMs = opts?.inputQuietMs ?? 700;
    const minIdleRemainingMs = opts?.minIdleRemainingMs ?? 0;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let idleId: number | null = null;
    let index = 0;
    const hasIdle = typeof window.requestIdleCallback === 'function';

    const scheduleIdle = () => {
        if (cancelled) return;
        if (hasIdle) {
            idleId = window.requestIdleCallback((deadline) => {
                idleId = null;
                run(deadline);
            });
        } else {
            run();
        }
    };

    const wait = (ms: number) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
            timer = null;
            scheduleIdle();
        }, ms);
    };

    const run = (deadline?: { timeRemaining: () => number; didTimeout?: boolean }) => {
        if (cancelled || index >= steps.length) return;
        const quietFor = performance.now() - lastInputAt;
        if (quietFor < inputQuietMs) {
            wait(inputQuietMs - quietFor);
            return;
        }
        if (minIdleRemainingMs > 0 && deadline && !deadline.didTimeout && deadline.timeRemaining() < minIdleRemainingMs) {
            wait(120);
            return;
        }
        steps[index++]();
        if (index < steps.length) wait(stepGapMs);
    };

    wait(initialDelayMs);

    return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
        if (idleId !== null) window.cancelIdleCallback(idleId);
    };
}
