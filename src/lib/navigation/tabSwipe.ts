export type SwipeTarget = { mode: 'main'; tab: string } | { mode: 'sub' | 'edge' };

interface TabSwipeOptions {
    canStart: () => boolean;
    getActiveView: () => HTMLElement | null;
    getView: (tab: string) => HTMLElement | null;
    resolveTarget: (goNext: boolean) => SwipeTarget;
    onPeek: (tab: string) => void;
    onCommitMain: (tab: string, goNext: boolean) => void;
    onCommitSub: (goNext: boolean) => void;
    onIdle: () => void;
}

const NO_SWIPE_SELECTOR =
    '#timetable-wrapper, #timetable-capture-area, .overflow-x-auto, .overflow-x-scroll, table, [data-no-swipe], .no-swipe, input, textarea, select, nav, [data-subnav-btn]';

const EDGE_X = 32;
const EDGE_TOP = 28;
const EDGE_BOTTOM = 36;

interface Gesture {
    startX: number;
    startY: number;
    x: number;
    y: number;
    startedAt: number;
    width: number;
    view: HTMLElement | null;
    neighbor: HTMLElement | null;
    direction: -1 | 0 | 1;
    target: SwipeTarget;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function place(el: HTMLElement, x: number, opacity?: number) {
    el.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    if (opacity !== undefined) el.style.opacity = opacity.toFixed(3);
}

function clearInline(el: HTMLElement | null) {
    if (!el) return;
    el.classList.remove('is-swiping', 'is-settling');
    el.style.removeProperty('transform');
    el.style.removeProperty('opacity');
    el.style.removeProperty('z-index');
}

export function attachTabSwipe(root: HTMLElement, options: TabSwipeOptions): () => void {
    let gesture: Gesture | null = null;
    let settling: HTMLElement[] = [];
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let touchTarget: EventTarget | null = null;

    const release = () => {
        touchTarget?.removeEventListener('touchmove', onMove as EventListener);
        touchTarget?.removeEventListener('touchend', onEnd);
        touchTarget?.removeEventListener('touchcancel', cancel);
        touchTarget = null;
    };

    const track = (target: EventTarget) => {
        release();
        touchTarget = target;
        target.addEventListener('touchmove', onMove as EventListener, { passive: false });
        target.addEventListener('touchend', onEnd, { passive: true });
        target.addEventListener('touchcancel', cancel, { passive: true });
    };

    const finishSettle = () => {
        if (!settleTimer) return;
        clearTimeout(settleTimer);
        settleTimer = null;
        settling.forEach(clearInline);
        settling = [];
        options.onIdle();
    };

    const cancel = () => {
        release();
        if (!gesture) return;
        clearInline(gesture.view);
        clearInline(gesture.neighbor);
        const hadNeighbor = Boolean(gesture.neighbor);
        gesture = null;
        if (hadNeighbor) options.onIdle();
    };

    const settle = (els: HTMLElement[], ms: number, apply: () => void) => {
        for (const el of els) el.classList.remove('is-swiping');
        void els[0]?.offsetWidth;
        for (const el of els) el.classList.add('is-settling');
        settling = els;
        apply();
        settleTimer = setTimeout(finishSettle, ms);
    };

    const onStart = (e: TouchEvent) => {
        finishSettle();
        cancel();
        if (e.touches.length !== 1) return;
        const { clientX: x, clientY: y } = e.touches[0];
        const width = window.innerWidth || 360;
        if (x < EDGE_X || x > width - EDGE_X || y > window.innerHeight - EDGE_BOTTOM || y < EDGE_TOP) return;
        if (!options.canStart()) return;
        if ((e.target as HTMLElement).closest(NO_SWIPE_SELECTOR)) return;

        gesture = {
            startX: x,
            startY: y,
            x,
            y,
            startedAt: performance.now(),
            width,
            view: null,
            neighbor: null,
            direction: 0,
            target: { mode: 'edge' }
        };
        if (e.target) track(e.target);
    };

    const turn = (g: Gesture, direction: -1 | 1) => {
        clearInline(g.neighbor);
        g.neighbor = null;
        g.direction = direction;
        g.target = options.resolveTarget(direction === 1);
        if (g.target.mode !== 'main') return;
        options.onPeek(g.target.tab);
        g.neighbor = options.getView(g.target.tab);
        if (g.neighbor) {
            g.neighbor.classList.add('is-swiping');
            g.neighbor.style.zIndex = '12';
        }
    };

    const onMove = (e: TouchEvent) => {
        const g = gesture;
        if (!g) return;
        if (e.touches.length !== 1) {
            cancel();
            return;
        }
        const { clientX: x, clientY: y } = e.touches[0];
        g.x = x;
        g.y = y;
        const dx = x - g.startX;
        const dy = y - g.startY;

        if (!g.view) {
            if (Math.abs(dx) <= 10 && Math.abs(dy) <= 10) return;
            if (Math.abs(dy) > Math.abs(dx) * 1.15) {
                cancel();
                return;
            }
            g.view = options.getActiveView();
            if (!g.view) {
                cancel();
                return;
            }
            g.view.classList.add('is-swiping');
        }

        if (e.cancelable) e.preventDefault();
        const direction = dx < 0 ? 1 : -1;
        if (direction !== g.direction) turn(g, direction);

        if (g.neighbor) {
            const shift = direction === 1 ? clamp(dx, -g.width, 0) : clamp(dx, 0, g.width);
            const progress = Math.min(1, Math.abs(shift) / g.width);
            place(g.view, shift, 1 - progress * 0.25);
            place(g.neighbor, shift + direction * g.width, 0.72 + progress * 0.28);
        } else if (g.target.mode === 'sub') {
            const shift = clamp(dx * 0.34, -56, 56);
            place(g.view, shift, 1 - Math.abs(shift) / 260);
        } else {
            place(g.view, clamp(dx * 0.14, -22, 22));
        }
    };

    const onEnd = () => {
        const g = gesture;
        if (!g?.view) {
            cancel();
            return;
        }
        gesture = null;
        release();

        const { view, neighbor, target, width } = g;
        const dx = g.x - g.startX;
        const distance = Math.abs(dx);
        const elapsed = Math.max(16, performance.now() - g.startedAt);
        const velocity = distance / elapsed;
        const horizontal = Math.abs(g.y - g.startY) < distance * 0.95;
        const goNext = g.direction === 1;
        const exitX = goNext ? -width : width;

        if (target.mode === 'main' && neighbor) {
            const committed =
                horizontal && (distance > width * 0.22 || (elapsed <= 450 && distance > 36 && velocity > 0.36));
            settle([view, neighbor], committed ? 230 : 220, () => {
                place(view, committed ? exitX : 0, committed ? 0 : 1);
                place(neighbor, committed ? 0 : -exitX, committed ? 1 : 0);
            });
            if (committed) options.onCommitMain(target.tab, goNext);
            return;
        }

        if (target.mode === 'sub' && horizontal) {
            const threshold = Math.max(46, width * 0.13);
            if (distance > threshold || (elapsed <= 450 && distance > 32 && velocity > 0.35)) {
                options.onCommitSub(goNext);
            }
        }
        settle([view], 200, () => place(view, 0, 1));
    };

    root.addEventListener('touchstart', onStart, { passive: true });

    return () => {
        root.removeEventListener('touchstart', onStart);
        finishSettle();
        cancel();
    };
}
