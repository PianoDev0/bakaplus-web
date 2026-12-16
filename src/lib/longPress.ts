import { haptic } from '$lib/animationEngine';

export type LongPressHandler = (() => void) | null | undefined;

export function longPress(node: HTMLElement, handler: LongPressHandler) {
    let activeHandler: LongPressHandler = handler;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let startX = 0;
    let startY = 0;
    let suppressClickUntil = 0;
    let lastTriggerTs = 0;

    function cancel() {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
    }

    function trigger() {
        if (!activeHandler) return;
        const now = performance.now();
        lastTriggerTs = now;
        suppressClickUntil = now + 600;
        try {
            window.getSelection?.()?.removeAllRanges();
        } catch {}
        haptic('medium');
        activeHandler();
    }

    function onTouchStart(e: TouchEvent) {
        if (!activeHandler || e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        cancel();
        timer = setTimeout(() => {
            timer = null;
            trigger();
        }, 380);
    }

    function onTouchMove(e: TouchEvent) {
        if (!timer || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
            cancel();
        }
    }

    function onTouchEnd() {
        cancel();
    }

    function onClickCapture(e: MouseEvent) {
        if (performance.now() < suppressClickUntil) {
            e.preventDefault();
            e.stopPropagation();
            suppressClickUntil = 0;
        }
    }

    function onContextMenu(e: MouseEvent) {
        if (!activeHandler) return;
        e.preventDefault();
        cancel();
        if (performance.now() - lastTriggerTs < 700) {
            return;
        }
        trigger();
    }

    node.addEventListener('touchstart', onTouchStart, { passive: true });
    node.addEventListener('touchmove', onTouchMove, { passive: true });
    node.addEventListener('touchend', onTouchEnd, { passive: true });
    node.addEventListener('touchcancel', onTouchEnd, { passive: true });
    node.addEventListener('click', onClickCapture, true);
    node.addEventListener('contextmenu', onContextMenu);

    return {
        update(newHandler: LongPressHandler) {
            activeHandler = newHandler;
            if (!activeHandler) cancel();
        },
        destroy() {
            cancel();
            node.removeEventListener('touchstart', onTouchStart);
            node.removeEventListener('touchmove', onTouchMove);
            node.removeEventListener('touchend', onTouchEnd);
            node.removeEventListener('touchcancel', onTouchEnd);
            node.removeEventListener('click', onClickCapture, true);
            node.removeEventListener('contextmenu', onContextMenu);
        }
    };
}
