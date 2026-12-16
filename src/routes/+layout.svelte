<script lang="ts">
    import '../app.css';
    import { onMount } from 'svelte';
    import AndroidAppBanner from '$lib/components/AndroidAppBanner.svelte';

    let { children } = $props();

    onMount(() => {
        if (
            typeof window !== 'undefined' &&
            'serviceWorker' in navigator &&
            (window.location.protocol === 'https:' ||
                window.location.hostname === 'localhost' ||
                window.location.hostname === '127.0.0.1')
        ) {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
        }

        let activeBtn: HTMLElement | null = null;
        let activePointerId = -1;
        let startX = 0;
        let startY = 0;
        let moved = false;
        let firedOnDown = false;
        let inFastClick = false;
        let suppressClickUntil = 0;
        let pressTimer: ReturnType<typeof setTimeout> | null = null;

        const clearPressTimer = () => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
        };

        const clearPressed = () => {
            clearPressTimer();
            if (activeBtn) {
                delete activeBtn.dataset.pressed;
                activeBtn = null;
            }
            activePointerId = -1;
        };

        const triggerFastClick = (target: HTMLElement) => {
            inFastClick = true;
            suppressClickUntil = performance.now() + 420;
            try {
                target.click();
            } finally {
                inFastClick = false;
            }
        };

        const onPointerDown = (e: PointerEvent) => {
            if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
            if (!e.isPrimary) return;

            const rawTarget = e.target as HTMLElement | null;
            if (!rawTarget || typeof rawTarget.closest !== 'function') return;

            const btn = rawTarget.closest('button:not(:disabled), [role="button"]') as HTMLElement | null;
            if (!btn) return;
            if (btn.hasAttribute('data-subnav-btn')) return;

            clearPressed();
            activeBtn = btn;
            activePointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            moved = false;
            firedOnDown = false;

            const isInScrollContainer = Boolean(btn.closest('#timetable-wrapper, .overflow-x-auto, .overflow-y-auto'));
            if (isInScrollContainer) {
                pressTimer = setTimeout(() => {
                    pressTimer = null;
                    if (!moved && activeBtn === btn) {
                        btn.dataset.pressed = 'true';
                    }
                }, 65);
            } else {
                btn.dataset.pressed = 'true';
            }

            if (
                btn.closest('header') &&
                !btn.hasAttribute('data-native-click') &&
                btn.tagName === 'BUTTON'
            ) {
                firedOnDown = true;
                triggerFastClick(btn);
                setTimeout(() => {
                    if (btn.dataset.pressed) delete btn.dataset.pressed;
                }, 70);
            }
        };

        const onPointerMove = (e: PointerEvent) => {
            if (!activeBtn || e.pointerId !== activePointerId) return;
            if (Math.abs(e.clientX - startX) > 6 || Math.abs(e.clientY - startY) > 6) {
                moved = true;
                clearPressTimer();
                delete activeBtn.dataset.pressed;
            }
        };

        const onPointerUp = (e: PointerEvent) => {
            if (!activeBtn || e.pointerId !== activePointerId) return;
            const btn = activeBtn;
            const wasMoved = moved;
            const alreadyFired = firedOnDown;

            clearPressTimer();
            setTimeout(() => {
                if (btn.dataset.pressed) delete btn.dataset.pressed;
            }, 45);
            activeBtn = null;
            activePointerId = -1;

            if (alreadyFired || wasMoved) return;
            if (btn.hasAttribute('data-native-click') || btn.tagName === 'A') return;
            if ((btn as HTMLButtonElement).disabled) return;

            triggerFastClick(btn);
        };

        const onPointerCancel = () => {
            clearPressed();
        };

        const onCaptureClick = (e: MouseEvent) => {
            if (inFastClick) return;
            if (e.isTrusted && performance.now() < suppressClickUntil) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
            }
        };

        window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
        window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
        window.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
        window.addEventListener('pointercancel', onPointerCancel, { passive: true, capture: true });
        window.addEventListener('scroll', onPointerCancel, { passive: true, capture: true });
        window.addEventListener('click', onCaptureClick, true);

        return () => {
            clearPressTimer();
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('pointermove', onPointerMove, true);
            window.removeEventListener('pointerup', onPointerUp, true);
            window.removeEventListener('pointercancel', onPointerCancel, true);
            window.removeEventListener('scroll', onPointerCancel, true);
            window.removeEventListener('click', onCaptureClick, true);
        };
    });
</script>

<svelte:head>
    <title>Student+</title>
</svelte:head>

<AndroidAppBanner />
{@render children()}
