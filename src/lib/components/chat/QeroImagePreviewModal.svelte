<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import {
        MODAL_BACKDROP_CLASS,
        modalSheetClass,
        modalHandleClass,
        modalCloseBtnClass
    } from '$lib/modalStyles';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';

    const preview = $derived(qero.imagePreview);

    function close() {
        haptic('tick');
        qero.closeImagePreview();
    }
</script>

{#if preview}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9400]"
        onclick={close}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={close}
            role="dialog"
            aria-modal="true"
            aria-label={preview.title}
            tabindex="-1"
            class="w-full {preview.kind === 'banner' ? 'max-w-lg' : 'max-w-sm'} {modalSheetClass(app.lightMode, app.amoledMode)} p-5 pt-3 pb-[calc(var(--sab)+1.25rem)] sm:p-6 rounded-t-[28px] sm:rounded-[28px] space-y-4"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => {
                if (e.key === 'Escape') close();
            }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class={modalHandleClass(app.lightMode)}></div>

            <div class="flex items-center justify-between gap-3">
                <div class="min-w-0">
                    <h3 class="text-[16px] font-black truncate {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                        {preview.title}
                    </h3>
                    <p class="text-[11.5px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">
                        {preview.kind === 'banner' ? 'Náhled banneru' : 'Náhled profilovky'}
                    </p>
                </div>
                <button
                    type="button"
                    aria-label="Zavřít náhled"
                    onclick={close}
                    class={modalCloseBtnClass(app.lightMode)}
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                    </svg>
                </button>
            </div>

            <div class="flex items-center justify-center">
                {#if preview.kind === 'banner'}
                    <div class="w-full aspect-[8/3] rounded-2xl overflow-hidden bg-black/20 ring-1 ring-inset {app.lightMode ? 'ring-black/10' : 'ring-white/10'}">
                        <img
                            src={preview.url}
                            alt={preview.title}
                            class="w-full h-full object-cover"
                        />
                    </div>
                {:else}
                    <div class="w-full max-w-[300px] aspect-square rounded-3xl overflow-hidden bg-black/20 ring-1 ring-inset {app.lightMode ? 'ring-black/10' : 'ring-white/10'} shadow-lg">
                        <img
                            src={preview.url}
                            alt={preview.title}
                            class="w-full h-full object-cover"
                        />
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}
