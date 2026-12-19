export type SwipeTarget = { mode: 'main'; tab: string; index: number } | { mode: 'sub' | 'edge' };

interface TabSwipeOptions {
    getTrack: () => HTMLElement | null;
    getActiveIndex: () => number;
    canStart: () => boolean;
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
    baseIndex: number;
    track: HTMLElement | null;
    direction: -1 | 0 | 1;
    target: SwipeTarget;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function setTrackTransform(track: HTMLElement, index: number, offsetPx = 0) {
    track.style.transform =
        offsetPx === 0
            ? `translate3d(${-index * 100}%, 0, 0)`
            : `translate3d(calc(${-index * 100}% + ${offsetPx.toFixed(1)}px), 0, 0)`;
}

export function attachTabSwipe(root: HTMLElement, options: TabSwipeOptions): () => void {
    let gesture: Gesture | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let settlingTrack: HTMLElement | null = null;
    let touchTarget: EventTarget | null = null;

    const release = () => {
        touchTarget?.removeEventListener('touchmove', onMove as EventListener);
        touchTarget?.removeEventListener('touchend', onEnd);
        touchTarget?.removeEventListener('touchcancel', cancel);
        touchTarget = null;
    };

    const trackEvents = (target: EventTarget) => {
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
        if (settlingTrack) {
            settlingTrack.classList.remove('is-settling');
            setTrackTransform(settlingTrack, options.getActiveIndex());
            settlingTrack = null;
        }
        options.onIdle();
    };

    const cancel = () => {
        release();
        if (!gesture) return;
        const g = gesture;
        gesture = null;
        if (g.track) {
            g.track.classList.remove('is-swiping');
            setTrackTransform(g.track, g.baseIndex);
        }
        if (g.target.mode === 'main') options.onIdle();
    };

    const onStart = (e: TouchEvent) => {
        finishSettle();
        cancel();
        if (e.touches.length !== 1) return;
        const { clientX: x, clientY: y } = e.touches[0];
        const viewportW = window.innerWidth || 360;
        if (x < EDGE_X || x > viewportW - EDGE_X || y > window.innerHeight - EDGE_BOTTOM || y < EDGE_TOP) return;
        if (!options.canStart()) return;
        if ((e.target as HTMLElement).closest(NO_SWIPE_SELECTOR)) return;

        gesture = {
            startX: x,
            startY: y,
            x,
            y,
            startedAt: performance.now(),
            width: root.clientWidth || viewportW,
            baseIndex: options.getActiveIndex(),
            track: null,
            direction: 0,
            target: { mode: 'edge' }
        };
        if (e.target) trackEvents(e.target);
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

        if (!g.track) {
            if (Math.abs(dx) <= 10 && Math.abs(dy) <= 10) return;
            if (Math.abs(dy) > Math.abs(dx) * 1.15) {
                cancel();
                return;
            }
            const track = options.getTrack();
            if (!track) {
                cancel();
                return;
            }
            g.track = track;
            track.classList.add('is-swiping');
        }

        if (e.cancelable) e.preventDefault();
        const direction: -1 | 1 = dx < 0 ? 1 : -1;
        if (direction !== g.direction) {
            g.direction = direction;
            g.target = options.resolveTarget(direction === 1);
            if (g.target.mode === 'main') {
                options.onPeek(g.target.tab);
            }
        }

        if (g.target.mode === 'main') {
            const shift = direction === 1 ? clamp(dx, -g.width, 0) : clamp(dx, 0, g.width);
            setTrackTransform(g.track, g.baseIndex, shift);
        } else if (g.target.mode === 'sub') {
            setTrackTransform(g.track, g.baseIndex, clamp(dx * 0.28, -48, 48));
        } else {
            setTrackTransform(g.track, g.baseIndex, clamp(dx * 0.14, -22, 22));
        }
    };

    const onEnd = () => {
        const g = gesture;
        if (!g?.track) {
            cancel();
            return;
        }
        gesture = null;
        release();

        const { track, target, width, baseIndex } = g;
        const dx = g.x - g.startX;
        const distance = Math.abs(dx);
        const elapsed = Math.max(16, performance.now() - g.startedAt);
        const velocity = distance / elapsed;
        const horizontal = Math.abs(g.y - g.startY) < distance * 0.95;
        const goNext = g.direction === 1;

        track.classList.remove('is-swiping');
        void track.offsetWidth;
        track.classList.add('is-settling');
        settlingTrack = track;

        if (target.mode === 'main') {
            const committed =
                horizontal && (distance > width * 0.22 || (elapsed <= 450 && distance > 36 && velocity > 0.36));
            if (committed) {
                setTrackTransform(track, target.index);
                options.onCommitMain(target.tab, goNext);
            } else {
                setTrackTransform(track, baseIndex);
            }
        } else {
            if (target.mode === 'sub' && horizontal) {
                const threshold = Math.max(46, width * 0.13);
                if (distance > threshold || (elapsed <= 450 && distance > 32 && velocity > 0.35)) {
                    options.onCommitSub(goNext);
                }
            }
            setTrackTransform(track, baseIndex);
        }

        settleTimer = setTimeout(finishSettle, 290);
    };

    root.addEventListener('touchstart', onStart, { passive: true });

    return () => {
        root.removeEventListener('touchstart', onStart);
        finishSettle();
        cancel();
    };
}
