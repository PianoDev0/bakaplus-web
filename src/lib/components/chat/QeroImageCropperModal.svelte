<script lang="ts">
    import { app } from '$lib/store.svelte';
    import type { QeroUploadType } from '$lib/qero/types';
    import { haptic, waapiFade, waapiFadeOut, waapiSheetIn, waapiSheetOut } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';

    let {
        file = null,
        fileType = 'PROFILE_PICTURE' as QeroUploadType,
        onCancel,
        onConfirm
    }: {
        file: File | null;
        fileType: QeroUploadType;
        onCancel: () => void;
        onConfirm: (croppedFile: File) => void | Promise<void>;
    } = $props();

    const targetWidth = $derived(fileType === 'BANNER' ? 1280 : 512);
    const targetHeight = $derived(fileType === 'BANNER' ? 480 : 512);
    const frameWidth = $derived(fileType === 'BANNER' ? 288 : 240);
    const frameHeight = $derived(Math.round((frameWidth * targetHeight) / targetWidth));

    let imgUrl = $state<string>('');
    let imgEl = $state<HTMLImageElement | null>(null);
    let naturalW = $state(0);
    let naturalH = $state(0);

    let zoom = $state(1);
    let offsetX = $state(0);
    let offsetY = $state(0);
    let exporting = $state(false);

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startOffX = 0;
    let startOffY = 0;
    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    const baseScale = $derived.by(() => {
        if (!naturalW || !naturalH) return 1;
        return Math.max(frameWidth / naturalW, frameHeight / naturalH);
    });

    function clampOffsets(nx: number, ny: number, z: number): { x: number; y: number } {
        if (!naturalW || !naturalH) return { x: 0, y: 0 };
        const scale = baseScale * z;
        const drawnW = naturalW * scale;
        const drawnH = naturalH * scale;
        const maxX = Math.max(0, (drawnW - frameWidth) / 2);
        const maxY = Math.max(0, (drawnH - frameHeight) / 2);
        return {
            x: Math.max(-maxX, Math.min(maxX, nx)),
            y: Math.max(-maxY, Math.min(maxY, ny))
        };
    }

    $effect(() => {
        if (!file) {
            if (imgUrl) URL.revokeObjectURL(imgUrl);
            imgUrl = '';
            naturalW = 0;
            naturalH = 0;
            return;
        }
        const url = URL.createObjectURL(file);
        imgUrl = url;
        zoom = 1;
        offsetX = 0;
        offsetY = 0;
        return () => {
            URL.revokeObjectURL(url);
        };
    });

    function handleImageLoad(e: Event) {
        const el = e.currentTarget as HTMLImageElement;
        imgEl = el;
        naturalW = el.naturalWidth;
        naturalH = el.naturalHeight;
        offsetX = 0;
        offsetY = 0;
    }

    function updateZoom(nextZoom: number) {
        const clampedZoom = Math.max(1, Math.min(4, nextZoom));
        zoom = clampedZoom;
        const clamped = clampOffsets(offsetX, offsetY, clampedZoom);
        offsetX = clamped.x;
        offsetY = clamped.y;
    }

    function onTouchStart(e: TouchEvent) {
        if (e.touches.length === 2) {
            dragging = false;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchStartDist = Math.hypot(dx, dy);
            pinchStartZoom = zoom;
            return;
        }
        if (e.touches.length === 1) {
            dragging = true;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            startOffX = offsetX;
            startOffY = offsetY;
        }
    }

    function onTouchMove(e: TouchEvent) {
        if (e.touches.length === 2 && pinchStartDist > 0) {
            e.preventDefault();
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            updateZoom(pinchStartZoom * (dist / pinchStartDist));
            return;
        }
        if (!dragging || e.touches.length !== 1) return;
        e.preventDefault();
        const clamped = clampOffsets(
            startOffX + (e.touches[0].clientX - startX),
            startOffY + (e.touches[0].clientY - startY),
            zoom
        );
        offsetX = clamped.x;
        offsetY = clamped.y;
    }

    function onTouchEnd() {
        dragging = false;
        pinchStartDist = 0;
    }

    function onPointerDown(e: PointerEvent) {
        if (e.pointerType === 'touch') return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startOffX = offsetX;
        startOffY = offsetY;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }

    function onPointerMove(e: PointerEvent) {
        if (!dragging || e.pointerType === 'touch') return;
        const clamped = clampOffsets(
            startOffX + (e.clientX - startX),
            startOffY + (e.clientY - startY),
            zoom
        );
        offsetX = clamped.x;
        offsetY = clamped.y;
    }

    function onPointerUp(e: PointerEvent) {
        if (e.pointerType === 'touch') return;
        dragging = false;
    }

    async function handleConfirm() {
        if (!imgEl || !naturalW || !naturalH || exporting) return;
        exporting = true;
        haptic('light');
        try {
            const canvas = document.createElement('canvas');
            canvas.width = targetWidth;
            canvas.height = targetHeight;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas není dostupný.');

            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, targetWidth, targetHeight);

            const scale = baseScale * zoom;
            const ratioX = targetWidth / frameWidth;
            const ratioY = targetHeight / frameHeight;
            const drawW = naturalW * scale * ratioX;
            const drawH = naturalH * scale * ratioY;
            const drawX = (targetWidth - drawW) / 2 + offsetX * ratioX;
            const drawY = (targetHeight - drawH) / 2 + offsetY * ratioY;

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);

            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
            );
            if (!blob) throw new Error('Nepodařilo se vytvořit oříznutý obrázek.');

            const outFile = new File([blob], `${fileType.toLowerCase()}.jpg`, {
                type: 'image/jpeg'
            });
            await onConfirm(outFile);
        } finally {
            exporting = false;
        }
    }

    const titleText = $derived(
        fileType === 'BANNER'
            ? 'Oříznout banner'
            : fileType === 'CHAT_ICON'
              ? 'Oříznout ikonu kanálu'
              : 'Oříznout profilovku'
    );
</script>

{#if file && imgUrl}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9500]"
        onclick={onCancel}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={onCancel}
            role="dialog"
            aria-modal="true"
            aria-label={titleText}
            tabindex="-1"
            class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} p-5 pb-[calc(var(--sab)+1.25rem)] sm:pb-5 rounded-t-[28px] sm:rounded-[28px] flex flex-col gap-4"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => { if (e.key === 'Escape') onCancel(); }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>
            <div class="flex items-center justify-between gap-2">
                <div>
                    <h3 class="text-base font-black tracking-tight">{titleText}</h3>
                    <p class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">
                        Výstup {targetWidth} × {targetHeight} px · prstem posuň a přibliž
                    </p>
                </div>
                <button
                    type="button"
                    aria-label="Zavřít"
                    onclick={onCancel}
                    class="w-10 h-10 rounded-xl text-lg flex items-center justify-center active:scale-95 transition-transform {app.lightMode ? 'bg-black/5 text-zinc-600' : 'bg-white/10 text-white/75'}"
                >
                    ×
                </button>
            </div>

            <div class="flex items-center justify-center py-1">
                <div
                    role="application"
                    aria-label="Oblast ořezu"
                    class="relative overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ring-2 ring-indigo-500 shadow-lg bg-black {fileType === 'PROFILE_PICTURE' ? 'rounded-3xl' : 'rounded-2xl'}"
                    style="width: {frameWidth}px; height: {frameHeight}px;"
                    ontouchstart={onTouchStart}
                    ontouchmove={onTouchMove}
                    ontouchend={onTouchEnd}
                    onpointerdown={onPointerDown}
                    onpointermove={onPointerMove}
                    onpointerup={onPointerUp}
                    onpointercancel={onPointerUp}
                >
                    <img
                        src={imgUrl}
                        alt="Náhled ořezu"
                        onload={handleImageLoad}
                        draggable="false"
                        class="absolute top-1/2 left-1/2 max-w-none pointer-events-none select-none"
                        style="width: {naturalW * baseScale * zoom}px; height: {naturalH * baseScale * zoom}px; transform: translate(-50%, -50%) translate3d({offsetX}px, {offsetY}px, 0);"
                    />
                    <div class="absolute inset-0 pointer-events-none border border-white/25 {fileType === 'PROFILE_PICTURE' ? 'rounded-3xl' : 'rounded-2xl'}"></div>
                </div>
            </div>

            <div class="flex items-center gap-3 px-1 min-h-[44px]">
                <span class="text-[12px] font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">1×</span>
                <input
                    type="range"
                    min="1"
                    max="4"
                    step="0.02"
                    value={zoom}
                    oninput={(e) => updateZoom(Number((e.currentTarget as HTMLInputElement).value))}
                    class="flex-1 h-7 accent-indigo-600 cursor-pointer"
                />
                <span class="text-[12px] font-mono font-bold w-10 text-right {app.lightMode ? 'text-zinc-600' : 'text-white/65'}">
                    {zoom.toFixed(1)}×
                </span>
            </div>

            <div class="grid grid-cols-2 gap-3">
                <button
                    type="button"
                    disabled={exporting}
                    onclick={onCancel}
                    class="min-h-[46px] py-3 rounded-xl text-[14px] font-bold active:scale-95 transition-transform {app.lightMode ? 'bg-black/5 text-zinc-700' : 'bg-white/10 text-white/85'}"
                >
                    Zrušit
                </button>
                <button
                    type="button"
                    disabled={exporting || !naturalW}
                    onclick={handleConfirm}
                    class="min-h-[46px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 transition-transform text-white text-[14px] font-black disabled:opacity-45"
                >
                    {exporting ? 'Ořezávám…' : 'Použít a nahrát'}
                </button>
            </div>
        </div>
    </div>
{/if}
