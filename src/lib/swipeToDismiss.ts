import { haptic } from '$lib/animationEngine';

export function swipeToDismiss(node: HTMLElement, onClose: () => void) {
    let startY = 0;
    let startX = 0;
    let currentDy = 0;
    let startTime = 0;
    let isDragging = false;
    let canDrag = false;
    let closeFn = onClose;

    function getScrollableAncestor(el: HTMLElement | null): HTMLElement | null {
        while (el) {
            const style = window.getComputedStyle(el);
            if (
                (style.overflowY === 'auto' || style.overflowY === 'scroll' || el.tagName === 'TEXTAREA') &&
                el.scrollHeight > el.clientHeight + 1
            ) {
                return el;
            }
            if (el === node) break;
            el = el.parentElement;
        }
        return null;
    }

    function onTouchStart(e: TouchEvent) {
        if (e.touches.length !== 1) return;
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (target.closest('input[type="range"], [data-no-swipe], [role="application"]')) return;
        if (typeof window !== 'undefined' && window.getSelection?.()?.toString()) return;

        const scrollable = getScrollableAncestor(target);
        if (scrollable && scrollable.scrollTop > 2) {
            canDrag = false;
            return;
        }

        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        currentDy = 0;
        startTime = performance.now();
        isDragging = false;
        canDrag = true;
    }

    function onTouchMove(e: TouchEvent) {
        if (!canDrag || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - startY;
        const dx = e.touches[0].clientX - startX;

        if (!isDragging) {
            if (Math.abs(dx) < 6 && Math.abs(dy) < 6) {
                return;
            }
            if (dy < 6 || Math.abs(dx) > Math.abs(dy) * 0.9) {
                canDrag = false;
                return;
            }
            isDragging = true;
            if (typeof node.getAnimations === 'function') {
                node.getAnimations().forEach((a) => a.cancel());
            }
            const backdrop = node.parentElement;
            if (backdrop && typeof backdrop.getAnimations === 'function') {
                backdrop.getAnimations().forEach((a) => a.cancel());
            }
            node.style.transition = 'none';
        }

        currentDy = Math.max(0, dy);
        if (e.cancelable) e.preventDefault();
        node.style.transform = `translate3d(0, ${currentDy}px, 0)`;

        const backdrop = node.parentElement;
        if (backdrop) {
            const progress = Math.min(1, currentDy / 320);
            backdrop.style.opacity = String(1 - progress * 0.65);
        }
    }

    function onTouchEnd() {
        if (!isDragging) {
            canDrag = false;
            return;
        }
        isDragging = false;
        canDrag = false;

        const elapsed = Math.max(1, performance.now() - startTime);
        const velocity = currentDy / elapsed;
        const backdrop = node.parentElement;

        if (currentDy > 85 || (currentDy > 38 && velocity > 0.45)) {
            haptic('light');
            node.dataset.swipedOut = 'true';
            if (backdrop) backdrop.dataset.swipedOut = 'true';
            const fromDy = currentDy;
            const anim = node.animate(
                [
                    { transform: `translate3d(0, ${fromDy}px, 0)`, opacity: '1' },
                    { transform: 'translate3d(0, 100%, 0)', opacity: '0' }
                ],
                { duration: 150, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
            );
            if (backdrop) {
                backdrop.animate(
                    [
                        { opacity: backdrop.style.opacity || '1' },
                        { opacity: '0' }
                    ],
                    { duration: 150, easing: 'ease-out', fill: 'forwards' }
                );
            }
            anim.onfinish = () => {
                closeFn();
            };
        } else {
            const fromDy = currentDy;
            if (typeof node.animate === 'function' && fromDy > 0) {
                const anim = node.animate(
                    [
                        { transform: `translate3d(0, ${fromDy}px, 0)` },
                        { transform: 'translate3d(0, 0, 0)' }
                    ],
                    { duration: 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
                );
                anim.onfinish = () => {
                    node.style.transform = '';
                    if (backdrop) backdrop.style.opacity = '';
                    try {
                        anim.cancel();
                    } catch {}
                };
            } else {
                node.style.transform = '';
                if (backdrop) backdrop.style.opacity = '';
            }
        }
        currentDy = 0;
    }

    node.addEventListener('touchstart', onTouchStart, { passive: true });
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    node.addEventListener('touchend', onTouchEnd, { passive: true });
    node.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return {
        update(newClose: () => void) {
            closeFn = newClose;
        },
        destroy() {
            node.removeEventListener('touchstart', onTouchStart);
            node.removeEventListener('touchmove', onTouchMove);
            node.removeEventListener('touchend', onTouchEnd);
            node.removeEventListener('touchcancel', onTouchEnd);
        }
    };
}
