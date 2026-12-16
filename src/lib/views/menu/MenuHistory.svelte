<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { waapiFade, waapiExpandIn, haptic } from '$lib/animationEngine';

    function toggleHistorySubject(subj: string) {
        haptic('tick');
        app.expandedHistorySubject = app.expandedHistorySubject === subj ? null : subj;
    }
</script>

{#if app.loadingHistory && Object.keys(app.teachingHistory).length === 0}
    <div class="space-y-3 pt-2">
        {#each Array(4) as _}
        <div class="w-full h-[76px] rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} flex justify-between items-center px-5 border-0 ring-1 ring-inset ring-white/5">
            <div class="flex flex-col gap-2 w-3/4">
                <div class="h-4 w-1/2 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                <div class="h-3 w-1/3 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'} opacity-50"></div>
            </div>
            <div class="w-10 h-10 rounded-lg {app.lightMode ? 'bg-black/10' : 'bg-white/10'} shrink-0"></div>
        </div>
        {/each}
    </div>
{:else if Object.keys(app.teachingHistory).length === 0}
    <div class="text-center py-16 opacity-70 mt-4 flex flex-col items-center" in:waapiFade>
        <div class="w-16 h-16 rounded-full {app.lightMode ? 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-400 ring-indigo-500/20'} flex items-center justify-center mb-4 ring-1 ring-inset shadow-inner">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
        </div>
        <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádné zápisy</h3>
        <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Učitelé do systému ještě nezapsali probírané učivo.</p>
    </div>
{:else}
    <div class="space-y-3 mt-2 no-blur-list" in:waapiFade>
        {#each Object.entries(app.teachingHistory) as [subj, hours] (subj)}
            {@const n = subj.toLowerCase()}
            {@const iconStyle =
                (n.includes('mat') || n.includes('fyz')) ? { bg: 'bg-blue-500/10', text: 'text-blue-500', ring: 'ring-blue-500/20', icon: 'calculator' } :
                (n.includes('čes') || n.includes('lit') || n.includes('jazyk')) ? { bg: 'bg-red-500/10', text: 'text-red-500', ring: 'ring-red-500/20', icon: 'book' } :
                (n.includes('děj') || n.includes('his')) ? { bg: 'bg-amber-500/10', text: 'text-amber-500', ring: 'ring-amber-500/20', icon: 'history' } :
                (n.includes('ang') || n.includes('něm') || n.includes('rus') || n.includes('fra') || n.includes('špa')) ? { bg: 'bg-green-500/10', text: 'text-green-500', ring: 'ring-green-500/20', icon: 'globe' } :
                (n.includes('bio') || n.includes('přír') || n.includes('pří') || n.includes('che')) ? { bg: 'bg-emerald-500/10', text: 'text-emerald-500', ring: 'ring-emerald-500/20', icon: 'leaf' } :
                (n.includes('inf') || n.includes('výp') || n.includes('it')) ? { bg: 'bg-purple-500/10', text: 'text-purple-500', ring: 'ring-purple-500/20', icon: 'code' } :
                (n.includes('tě') || n.includes('tv') || n.includes('spor')) ? { bg: 'bg-orange-500/10', text: 'text-orange-500', ring: 'ring-orange-500/20', icon: 'activity' } :
                (n.includes('zem')) ? { bg: 'bg-cyan-500/10', text: 'text-cyan-500', ring: 'ring-cyan-500/20', icon: 'map' } :
                { bg: 'bg-indigo-500/10', text: 'text-indigo-500', ring: 'ring-indigo-500/20', icon: 'book' }
            }

            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} overflow-hidden {app.expandedHistorySubject === subj ? 'ring-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.2)]' : ''} transition-colors duration-200 relative">

                <button onclick={() => toggleHistorySubject(subj)} class="w-full p-4 text-left flex justify-between items-center active:bg-black/5 transition-colors relative z-10">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-lg {iconStyle.bg} {iconStyle.text} flex items-center justify-center ring-1 ring-inset {iconStyle.ring} shadow-inner shrink-0">
                            {#if iconStyle.icon === 'calculator'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>
                            {:else if iconStyle.icon === 'history'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>
                            {:else if iconStyle.icon === 'globe'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
                            {:else if iconStyle.icon === 'leaf'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19.2 2.96c.5 1.06 1.06 2.17 1.06 4.04 0 5-4 9-9 9Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6"/></svg>
                            {:else if iconStyle.icon === 'code'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                            {:else if iconStyle.icon === 'activity'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                            {:else if iconStyle.icon === 'map'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" x2="9" y1="3" y2="18"/><line x1="15" x2="15" y1="6" y2="21"/></svg>
                            {:else}
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                            {/if}
                        </div>
                        <div>
                            <h3 class="text-[clamp(15px,4vw,18px)] font-black tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{subj}</h3>
                            <p class="text-[clamp(12px,3vw,14px)] font-bold mt-0.5 {app.lightMode ? 'text-black/50' : 'text-white/40'}">{hours.length} {hours.length === 1 ? 'hodina' : hours.length > 1 && hours.length < 5 ? 'hodiny' : 'hodin'}</p>
                        </div>
                    </div>
                    <div class="w-7 h-7 rounded-full {app.lightMode ? 'bg-black/5 text-black/60' : 'bg-white/5 text-white/60'} flex items-center justify-center">
                        <svg class="transition-transform duration-300 {app.expandedHistorySubject === subj ? 'rotate-180' : ''}" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="6 9 12 15 18 9"/>
                        </svg>
                    </div>
                </button>

                {#if app.expandedHistorySubject === subj}
                    <div in:waapiExpandIn class="px-3 pb-3 border-t {app.lightMode ? 'border-black/5' : 'border-white/5'} pt-3 space-y-2.5 relative z-10">
                        {#each hours as h}
                            <div class="w-full rounded-xl {app.lightMode ? 'bg-black/[0.03] ring-black/5' : 'bg-white/[0.03] ring-white/5'} ring-1 ring-inset p-3.5 flex flex-col gap-2 transition-colors text-left relative overflow-hidden group">
                                <div class="flex items-center gap-1.5">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="{app.lightMode ? 'text-indigo-600' : 'text-indigo-400'}"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                                    <span class="text-[clamp(11px,2.5vw,12px)] font-semibold {app.lightMode ? 'text-indigo-600' : 'text-indigo-400'}">{new Date(h.date).toLocaleDateString('cs-CZ')}</span>
                                </div>
                                <p class="text-[clamp(13px,3.5vw,15px)] font-bold {app.lightMode ? 'text-black' : 'text-white'} leading-relaxed">{h.theme}</p>
                            </div>
                        {/each}
                    </div>
                {/if}
            </div>
        {/each}
    </div>
{/if}
