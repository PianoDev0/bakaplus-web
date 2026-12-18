<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { haptic } from '$lib/animationEngine';

    interface Props {
        showLogout?: boolean;
    }

    let { showLogout = false }: Props = $props();

    const hideInChatThread = $derived(app.isChatViewOpen && Boolean(qero.activeChat));
    const isMenuSub = $derived(app.pendingTab === 'menu' && app.pendingMenuView !== 'main');
</script>

<header class="{hideInChatThread ? (app.isKeyboardOpen ? 'hidden' : 'hidden md:block') : ''} fixed top-0 left-0 right-0 z-[5500] pointer-events-auto bg-[var(--app-bar-bg)]/97 border-b border-[var(--app-border)] shadow-[var(--app-bar-shadow-top)]" style="padding-top: max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem));">
    <div class="header-inner w-full h-[52px] px-3 sm:px-4 md:px-5 flex items-center justify-between gap-2 max-w-4xl md:max-w-none mx-auto relative">
        <div class="relative flex items-center min-w-0 z-10 flex-1 sm:flex-initial">
            <button
                aria-label="Zpět"
                aria-hidden={!isMenuSub}
                tabindex={isMenuSub ? 0 : -1}
                onclick={() => { haptic('tick'); app.switchTab('menu', 'main'); }}
                class="btn btn-secondary h-[38px] min-h-0 px-3 text-xs font-black shrink-0 absolute left-0 top-1/2 -translate-y-1/2 transition-opacity duration-150 {isMenuSub ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'}"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                <span>Zpět</span>
            </button>
            <button
                aria-hidden={isMenuSub}
                tabindex={isMenuSub ? -1 : 0}
                onclick={() => { haptic('light'); app.showAccountSwitcher = true; }}
                class="btn btn-secondary h-[38px] min-h-0 px-2.5 justify-start {showLogout ? 'max-w-[calc(100vw-115px)]' : 'max-w-[calc(100vw-84px)]'} sm:max-w-[220px] text-left group shrink-0 transition-opacity duration-150 {isMenuSub ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}"
            >
                <div class="w-6 h-6 icon-squircle mu-icon">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                </div>
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1">
                        <span class="text-[12.5px] font-black truncate leading-tight {app.lightMode ? 'text-zinc-900' : 'text-white/95'} {app.isNameBlurred ? 'blur-sm select-none' : ''}"
                              role="button"
                              tabindex="0"
                              onkeydown={(e) => { if(e.key === 'Enter' && app.isNameBlurred) { e.stopPropagation(); haptic('tick'); app.isNameBlurred = false; } }}
                              onclick={(e) => { if(app.isNameBlurred) { e.stopPropagation(); haptic('tick'); app.isNameBlurred = false; } }}>
                            {app.cleanName || 'Student'}
                        </span>
                        {#if app.isGuest}
                            <span class="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 shrink-0">HOST</span>
                        {/if}
                        <span class="text-[8px] {app.lightMode ? 'text-black/30 group-hover:text-black/60' : 'text-white/30 group-hover:text-white/60'}">▾</span>
                    </div>
                </div>
            </button>
        </div>

        <div class="absolute left-1/2 -translate-x-1/2 hidden sm:flex items-center justify-center pointer-events-none">
            <div class="flex items-center gap-1.5 shrink-0">
                <span class="font-black text-[17px] sm:text-[18px] tracking-tight {app.lightMode ? 'text-zinc-900' : 'text-white'}">Student</span>
                <span class="flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] uppercase tracking-wider font-black leading-none bg-red-500 text-white shadow-md shadow-red-500/40">
                    PLUS
                </span>
            </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0 z-10">
            <button
                disabled={app.isReloading || app.reloadCooldown}
                aria-label="Aktualizovat"
                onclick={() => { haptic('light'); app.handleReload(); }}
                class="btn btn-secondary btn-icon relative before:absolute before:-inset-1 before:content-['']"
            >
                <svg class="{(app.isReloading || app.isResumeRefreshing) ? 'animate-spin' : ''}" xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            </button>
            {#if showLogout}
                <button
                    aria-label="Opustit demo"
                    onclick={() => { haptic('medium'); app.logoutCentralAccount('Odhlášeno ze Student+'); }}
                    class="btn btn-secondary btn-icon relative before:absolute before:-inset-1 before:content-[''] hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30 text-[var(--app-text-muted)]"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                </button>
            {/if}
        </div>
    </div>
</header>

<style>
    @media (max-height: 520px) {
        .header-inner {
            padding-left: max(0.75rem, env(safe-area-inset-left, 0px));
            padding-right: max(0.75rem, env(safe-area-inset-right, 0px));
        }
    }
</style>
