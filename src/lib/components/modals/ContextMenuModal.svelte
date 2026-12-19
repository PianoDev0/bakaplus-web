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

    let backdropDown = false;
</script>

{#if app.contextMenu}
    {@const ctx = app.contextMenu}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9300]"
        onpointerdown={(e) => { backdropDown = e.target === e.currentTarget; }}
        onclick={(e) => {
            if (e.target === e.currentTarget && (backdropDown || e.detail === 0)) {
                backdropDown = false;
                app.closeContextMenu();
            }
        }}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={() => app.closeContextMenu()}
            role="dialog"
            aria-modal="true"
            aria-label={ctx.title}
            tabindex="-1"
            class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} p-5 pb-[calc(var(--sab)+1.25rem)] sm:pb-5 rounded-t-[28px] sm:rounded-[28px] flex flex-col gap-3 max-h-[82dvh] overflow-y-auto no-scrollbar"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => { if (e.key === 'Escape') app.closeContextMenu(); }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>

            <div class="px-1">
                <h3 class="text-[15px] font-black tracking-tight truncate">{ctx.title}</h3>
                {#if ctx.subtitle}
                    <p class="text-[11.5px] font-semibold truncate mt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">{ctx.subtitle}</p>
                {/if}
            </div>

            <div class="space-y-1.5">
                {#each ctx.items as item}
                    {@const rowClass =
                        item.tone === 'danger'
                            ? app.lightMode
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                              : 'bg-rose-500/12 hover:bg-rose-500/20 text-rose-300'
                            : item.tone === 'primary'
                              ? app.lightMode
                                ? 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                                : 'bg-blue-500/15 hover:bg-blue-500/25 text-blue-200'
                              : item.tone === 'success'
                                ? app.lightMode
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300'
                                : app.lightMode
                                  ? 'bg-white hover:bg-slate-50 text-zinc-900'
                                  : 'bg-white/[0.07] hover:bg-white/15 text-white'}
                    <button
                        type="button"
                        onclick={() => {
                            const run = item.onSelect;
                            app.closeContextMenu();
                            void run();
                        }}
                        class="w-full px-3.5 py-3 rounded-xl flex items-center gap-3 text-left transition-colors active:scale-[0.98] {rowClass}"
                    >
                        <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 {app.lightMode ? 'bg-black/[0.04]' : 'bg-white/[0.06]'}">
                            {#if item.icon === 'copy'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                            {:else if item.icon === 'check'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                            {:else if item.icon === 'filter'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
                            {:else if item.icon === 'calc'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/></svg>
                            {:else if item.icon === 'profile'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            {:else if item.icon === 'chat'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                            {:else if item.icon === 'refresh'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                            {:else if item.icon === 'trash'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            {:else if item.icon === 'plus'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            {:else if item.icon === 'bus'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
                            {:else if item.icon === 'settings'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                            {:else}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
                            {/if}
                        </span>
                        <div class="min-w-0 flex-1">
                            <span class="block text-[13.5px] font-bold leading-tight truncate">{item.label}</span>
                            {#if item.sublabel}
                                <span class="block text-[11px] opacity-65 truncate mt-0.5">{item.sublabel}</span>
                            {/if}
                        </div>
                    </button>
                {/each}
            </div>
        </div>
    </div>
{/if}
