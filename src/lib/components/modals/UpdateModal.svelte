<script lang="ts">
    import { app } from '$lib/store.svelte';
    import {
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
    import { parseChangelog } from '$lib/utils/text';
</script>

{#if app.showUpdateModal}
    {@const changelogEntries = parseChangelog(app.releaseNotes)}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9500]" onclick={() => { if(!app.isUpdating) app.dismissUpdateModal(); }} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => { if(!app.isUpdating) app.dismissUpdateModal(); }} role="presentation" class="relative w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-6 sm:p-8 pb-[calc(var(--sab)+1.5rem)] sm:pb-8 flex flex-col gap-4 text-center rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <button aria-label="Zavřít" onclick={() => app.dismissUpdateModal()} class="absolute top-5 right-5 w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center transition-colors">✕</button>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>
            <h2 class="text-xl sm:text-2xl font-black tracking-tight {app.lightMode ? 'text-zinc-900' : 'text-white'}">Nová verze aplikace</h2>
            {#if !app.isUpdating}
                <p class="text-[13px] sm:text-[14px] font-medium {app.lightMode ? 'text-zinc-600' : 'text-white/70'} leading-relaxed">
                    Je k dispozici nová verze aplikace <strong class="{app.lightMode ? 'text-zinc-900' : 'text-white'}">v{app.newVersion}</strong>. Doporučuji ji nainstalovat pro správné fungování.
                </p>
                {#if changelogEntries.length > 0}
                    <div class="max-h-[32vh] overflow-y-auto no-scrollbar overscroll-contain rounded-2xl p-3.5 text-left space-y-1.5 border {app.lightMode ? 'bg-slate-50 border-slate-200/80 text-slate-700' : 'bg-white/[0.04] border-white/10 text-white/80'}">
                        {#each changelogEntries as entry}
                            {#if entry.kind === 'heading'}
                                <h3 class="text-[11.5px] font-black uppercase tracking-wider text-blue-400 pt-1.5 first:pt-0">{entry.text}</h3>
                            {:else if entry.kind === 'bullet'}
                                <div class="flex items-start gap-2 text-[12.5px] font-semibold leading-snug">
                                    <span class="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                                    <span>{entry.text}</span>
                                </div>
                            {:else}
                                <p class="text-[12.5px] font-medium leading-snug">{entry.text}</p>
                            {/if}
                        {/each}
                    </div>
                {/if}
                <button onclick={() => app.triggerSelfUpdate()} class="btn btn-primary btn-lg w-full mt-1">
                    {app.isApkAvailable ? 'Stáhnout a nainstalovat' : 'Přejít ke stažení'}
                </button>
                <button onclick={() => app.dismissUpdateModal()} class="btn btn-ghost btn-sm mx-auto">
                    Později
                </button>
            {:else}
                <div class="py-5 space-y-4">
                    <div class="flex justify-between items-center px-1">
                        <span class="text-[13px] font-bold text-blue-500">{app.updateStatus}</span>
                        <span class="text-[13px] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'}">{Math.round(app.updateProgress)}%</span>
                    </div>
                    <div class="w-full h-3 {app.lightMode ? 'bg-black/10' : 'bg-white/10'} rounded-full overflow-hidden p-0.5 relative">
                        <div class="h-full bg-blue-500 rounded-full transition-[width] duration-300 ease-out relative" style="width: {app.updateProgress}%">
                            <div class="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent w-full skeleton"></div>
                        </div>
                    </div>
                    <p class="text-[12px] font-medium {app.lightMode ? 'text-zinc-400' : 'text-white/40'} mt-3">Aplikace se během instalace restartuje</p>
                </div>
            {/if}
        </div>
    </div>
{/if}
