<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { waapiFade } from '$lib/animationEngine';
</script>

{#if !app.data?.measures || app.data.measures.length === 0}
    <div class="text-center py-12 opacity-75 mt-2 flex flex-col items-center" in:waapiFade>
        <div class="w-14 h-14 rounded-full {app.lightMode ? 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-400 ring-white/10'} flex items-center justify-center mb-3 ring-1 ring-inset shadow-inner">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 7V2"/><path d="M15 7V2"/><path d="M12 7v5"/><path d="M5 22V7"/><path d="M19 22V7"/></svg>
        </div>
        <h3 class="text-sm font-bold {app.lightMode ? 'text-black' : 'text-white'}">Žádná opatření</h3>
        <p class="text-xs font-medium mt-1 max-w-[220px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">V systému se nenacházejí žádná výchovná opatření ani pochvaly.</p>
    </div>
{:else}
    <div class="space-y-2.5 mt-1 no-blur-list" in:waapiFade>
        {#each app.data.measures as measure}
            {@const isPraise = (measure.TypeId || '').toLowerCase().startsWith('p') || (measure.TypeLabel || '').toLowerCase().includes('pochval')}
            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-xs ring-1 ring-inset ring-slate-200/80 text-slate-900' : 'surface-card rounded-xl text-white'} p-3.5 sm:p-4 overflow-hidden transition-colors duration-200 relative {isPraise ? (app.lightMode ? 'ring-indigo-500/25 bg-indigo-50/40' : 'ring-indigo-500/20 bg-indigo-500/[0.03]') : (app.lightMode ? 'ring-red-500/25 bg-red-50/40' : 'ring-red-500/20 bg-red-500/[0.03]')}">
                <div class="flex items-center justify-between gap-2.5 mb-2">
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded-md {isPraise ? (app.lightMode ? 'bg-indigo-500/10 text-indigo-600 ring-1 ring-inset ring-indigo-500/20' : 'bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/30') : (app.lightMode ? 'bg-red-500/10 text-red-600 ring-1 ring-inset ring-red-500/20' : 'bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-500/30')} flex items-center gap-1 shrink-0">
                        {#if isPraise}
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                        {:else}
                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                        {/if}
                        {measure.TypeLabel}
                    </span>
                    <span class="text-[10.5px] font-medium {app.lightMode ? 'text-black/45' : 'text-white/45'} flex items-center gap-1 shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                        {new Date(measure.Date).toLocaleDateString('cs-CZ')}
                    </span>
                </div>
                <div class="text-[12.5px] sm:text-[13px] font-medium leading-relaxed {app.lightMode ? 'text-zinc-800' : 'text-zinc-200'} break-words [&>p]:mb-1 [&>p:last-child]:mb-0">
                    {@html measure.Text}
                </div>
            </div>
        {/each}
    </div>
{/if}
