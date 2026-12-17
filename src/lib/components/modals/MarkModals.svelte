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
</script>

{#if app.selectedMark}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.selectedMark = null} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.selectedMark = null} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-3.5 rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>
            <div class="flex justify-between items-start">
                <div class="flex-1 pr-4 text-left">
                    <h2 class="text-xl sm:text-2xl font-black tracking-tight break-words {app.lightMode ? 'text-zinc-900' : 'text-white'}">{app.selectedMark.subjectName}</h2>
                    <p class="{app.lightMode ? 'text-zinc-500' : 'text-white/40'} text-[12px] sm:text-[13px] font-bold mt-1 flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                        {app.selectedMark.date ? new Date(app.selectedMark.date).toLocaleDateString('cs-CZ') : 'Dnes'}
                    </p>
                </div>
                <div class="flex items-center gap-2.5 shrink-0">
                    <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-xl {app.getMarkColor(app.selectedMark.grade, app.selectedMark.isPoints)} flex items-center justify-center text-2xl sm:text-3xl font-black shadow-sm {app.lightMode ? 'bg-white ring-black/[0.08]' : 'bg-white/5 ring-white/10'} ring-1 ring-inset">
                        {app.selectedMark.isPoints ? app.selectedMark.grade + '%' : app.selectedMark.grade}
                    </div>
                    <button aria-label="Zavřít" onclick={() => app.selectedMark = null} class="w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
            </div>

            <div class="{app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-black/30 ring-white/[0.07]'} rounded-xl p-4 ring-1 ring-inset text-left">
                <span class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-400' : 'text-white/50'} block mb-1">Název známky</span>
                <p class="text-[14px] sm:text-[15px] font-bold {app.lightMode ? 'text-zinc-900' : 'text-white'} leading-snug">{app.selectedMark.caption || app.selectedMark.desc || 'Bez názvu'}</p>
            </div>

            {#if app.selectedMark.theme && app.selectedMark.theme !== (app.selectedMark.caption || app.selectedMark.desc)}
                <div class="{app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-white/[0.04] ring-white/10'} rounded-xl p-4 ring-1 ring-inset text-left">
                    <span class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-400' : 'text-white/50'} mb-1 flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        Popis / Téma
                    </span>
                    <p class="text-[13px] font-medium {app.lightMode ? 'text-zinc-700' : 'text-white/90'} leading-relaxed break-words">{app.selectedMark.theme}</p>
                </div>
            {/if}

            <div class="flex items-center gap-4 {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-white/5 ring-white/10'} p-4 rounded-xl ring-1 ring-inset">
                <div class="flex-1 text-left">
                    <span class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-400' : 'text-white/50'} block mb-0.5">Váha známky</span>
                    <span class="text-[13px] font-bold {app.lightMode ? 'text-zinc-700' : 'text-white/70'}">
                        {app.selectedMark.isPoints ? `Bodová (Max ${app.selectedMark.maxPoints || '—'})` : `Původní: ${app.selectedMark.weight ?? 1}`}
                    </span>
                </div>
                {#if !app.selectedMark.isPoints}
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">Vlastní váha:</span>
                        <input type="number" min="1" max="10" value={app.customWeights[`${app.selectedMark.subjectName}_${app.selectedMark.desc}_${app.selectedMark.date}`] ?? app.selectedMark.weight ?? 1} oninput={(e) => app.setCustomWeight(app.selectedMark, Number(e.currentTarget.value))} class="w-14 {app.lightMode ? 'bg-zinc-100 text-zinc-900 ring-black/15' : 'bg-black/40 text-white ring-white/20'} p-2 rounded-lg text-center font-black ring-1 ring-inset outline-none focus:ring-2 focus:ring-blue-500 transition-colors text-sm" />
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}

{#if app.selectedCertificate}
    {@const avgNum = parseFloat(String(app.selectedCertificate.average).replace(',', '.'))}
    {@const isHonors = (app.selectedCertificate.achievement && app.selectedCertificate.achievement.toLowerCase().includes('vyznam')) || (!isNaN(avgNum) && avgNum <= 1.5)}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.selectedCertificate = null} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.selectedCertificate = null} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col h-[85vh] sm:max-h-[82vh] rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-2"></div>

            <div class="flex justify-between items-start mb-3 sticky top-0 z-10 pb-3 border-b {app.lightMode ? 'border-black/5' : 'border-white/5'} shrink-0">
                <div class="text-left">
                    <div class="flex items-center gap-2">
                        <h2 class="text-xl sm:text-2xl font-black tracking-tight">
                            <span class="uppercase">{String(app.selectedCertificate.grade).replace(/\.$/, '').trim()}.</span> ročník
                        </h2>
                        {#if app.selectedCertificate.schoolYear}
                            <span class="text-xs font-bold {app.lightMode ? 'text-zinc-500 bg-black/5' : 'text-white/40 bg-white/5'} px-2 py-0.5 rounded-md">
                                {app.selectedCertificate.schoolYear}
                            </span>
                        {/if}
                    </div>
                    <div class="flex items-center gap-2 mt-1">
                        <span class="text-xs font-medium {app.lightMode ? 'text-zinc-600' : 'text-white/50'}">{String(app.selectedCertificate.semester).replace(/\./g, '')}. pololetí</span>
                        <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                        <span class="text-xs font-bold {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">Průměr: <span class="font-black {isHonors ? 'text-amber-500' : 'text-blue-400'}">{app.selectedCertificate.average}</span></span>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button onclick={() => app.downloadCertificate()} class="h-9 px-3 rounded-lg {app.lightMode ? 'bg-blue-500/10 text-blue-700 hover:bg-blue-500/20' : 'bg-blue-500/20 text-blue-300 hover:bg-blue-500/30'} flex items-center gap-1.5 text-xs font-bold transition-transform active:scale-95" aria-label="Uložit výpis na papír" title="Stáhnout výpis">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        <span class="hidden sm:inline">Stáhnout výpis</span>
                    </button>
                    <button aria-label="Zavřít" onclick={() => app.selectedCertificate = null} class="w-9 h-9 rounded-lg {app.lightMode ? 'bg-black/5 text-black/60 hover:bg-black/10' : 'bg-white/5 text-white/60 hover:bg-white/10'} flex items-center justify-center transition-colors">✕</button>
                </div>
            </div>

            {#if isHonors || app.selectedCertificate.achievement}
            <div class="mb-3 shrink-0">
                <div class="w-full py-2 px-3 rounded-xl {isHonors ? (app.lightMode ? 'bg-amber-500/15 text-amber-800 ring-amber-500/30' : 'bg-amber-500/15 text-amber-300 ring-amber-500/30') : (app.lightMode ? 'bg-blue-500/10 text-blue-800 ring-blue-500/20' : 'bg-blue-500/10 text-blue-300 ring-blue-500/20')} ring-1 ring-inset flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                    <span class="text-xs font-bold">{app.selectedCertificate.achievement || 'Prospěl s vyznamenáním'}</span>
                </div>
            </div>
            {/if}

            <div class="overflow-y-auto no-scrollbar pb-6 overscroll-contain flex-1 p-0.5">
                <div class="flex flex-col gap-1.5">
                    {#each app.selectedCertificate.marks as m}
                        <div class="flex justify-between items-center {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-white/[0.04] ring-white/10'} rounded-xl py-2 px-3 ring-1 ring-inset">
                            <span class="text-[13px] sm:text-[14px] font-bold {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate pr-3">{m.subjectName || m.subject || m.subjectAbbrev}</span>
                            <div class="w-8 h-8 rounded-lg {app.lightMode ? 'bg-black/5' : 'bg-white/5'} ring-1 ring-inset {app.lightMode ? 'ring-black/10' : 'ring-white/10'} flex items-center justify-center shrink-0">
                                <span class="text-[15px] font-black {app.getMarkColor(m.grade)}">{m.grade}</span>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>
        </div>
    </div>
{/if}
