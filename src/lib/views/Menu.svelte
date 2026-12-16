<script lang="ts">
    import { onMount } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { DID_YOU_KNOW_TIPS } from '$lib/data/tips';

    import MenuSettings from './menu/MenuSettings.svelte';
    import MenuKomens from './menu/MenuKomens.svelte';
    import MenuHistory from './menu/MenuHistory.svelte';
    import MenuAbsence from './menu/MenuAbsence.svelte';
    import MenuMeasures from './menu/MenuMeasures.svelte';
    import MenuOmluvenky from './menu/MenuOmluvenky.svelte';
    import MenuTransit from './menu/MenuTransit.svelte';
    import StravaView from './menu/StravaView.svelte';
    import ChatView from './Chat.svelte';

    import { haptic } from '$lib/animationEngine';

    interface MenuItem {
        id: string;
        title: string;
        subtitle: string;
        badge?: string;
        getSubtitle?: () => string;
        icon: string;
        tint: string;
        ring: string;
        visible?: () => boolean;
        prefetch?: () => void;
    }

    const menuItems: MenuItem[] = [
        {
            id: 'komens',
            title: 'Komens',
            subtitle: 'Zprávy a komunikace',
            icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
            tint: 'bg-indigo-500/10 ring-indigo-500/20 text-indigo-500',
            ring: 'ring-indigo-500/50',
            visible: () => app.hasLinkedSchoolAccount
        },
        {
            id: 'history',
            title: 'Učivo',
            subtitle: 'Zápisy z hodin',
            icon: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
            tint: 'bg-purple-500/10 ring-purple-500/20 text-purple-500',
            ring: 'ring-purple-500/50',
            visible: () => app.hasLinkedSchoolAccount,
            prefetch: () => app.fetchHistory()
        },
        {
            id: 'absence',
            title: 'Absence',
            subtitle: 'Přehled docházky',
            icon: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
            tint: 'bg-orange-500/10 ring-orange-500/20 text-orange-500',
            ring: 'ring-orange-500/50',
            visible: () => app.hasLinkedSchoolAccount
        },
        {
            id: 'measures',
            title: 'Opatření',
            subtitle: 'Pochvaly a postihy',
            icon: '<path d="M12 22v-5"/><path d="M9 7V2"/><path d="M15 7V2"/><path d="M12 7v5"/><path d="M5 22V7"/><path d="M19 22V7"/>',
            tint: 'bg-yellow-500/10 ring-yellow-500/20 text-yellow-500',
            ring: 'ring-yellow-500/50',
            visible: () => app.hasLinkedSchoolAccount
        },
        {
            id: 'omluvenky',
            title: 'Omluvenky',
            subtitle: 'Nová a historie',
            icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
            tint: 'bg-green-500/10 ring-green-500/20 text-green-500',
            ring: 'ring-green-500/50',
            visible: () => app.hasLinkedSchoolAccount && app.canExcuse
        },
        {
            id: 'strava',
            title: 'Jídelna',
            subtitle: 'Strava.cz',
            getSubtitle: () => (app.isStravaLinked
                ? (app.stravaSource === 'edupage' && app.edupageCanteenAvailable ? 'EduPage / Strava.cz' : 'Strava.cz · připojeno')
                : (app.edupageCanteenAvailable ? 'EduPage · dostupné' : (app.isActiveAccountEdupage ? 'EduPage / Strava.cz' : 'Připojit Strava.cz'))),
            icon: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
            tint: 'bg-pink-500/10 ring-pink-500/20 text-pink-500',
            ring: 'ring-pink-500/50',
            visible: () => !app.isGuest,
            prefetch: () => {
                if (app.isStravaLinked && !app.stravaData) app.fetchStravaMenu();
                else if (!app.isStravaLinked && app.edupageCanteenAvailable && !app.stravaData) app.fetchEdupageCanteenMenu({ switchIfAvailable: true });
            }
        },
        {
            id: 'transit',
            title: 'Spoje',
            subtitle: 'Autobusy, vlaky a MHD',
            getSubtitle: () => (app.transitConfig.fromStop && app.transitConfig.toStop
                ? `${app.transitConfig.fromStop.name} ↔ ${app.transitConfig.toStop.name}`
                : 'Autobusy, vlaky a MHD'),
            icon: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
            tint: 'bg-sky-500/10 ring-sky-500/20 text-sky-400',
            ring: 'ring-sky-500/50',
            visible: () => !app.isGuest,
            prefetch: () => {
                if (app.transitConfig.fromStop?.id && app.transitConfig.toStop?.id) app.fetchTransitConnections();
            }
        },
        {
            id: 'chat',
            title: 'Chat',
            subtitle: 'Qero',
            badge: 'BETA',
            getSubtitle: () => (qero.isAuthenticated
                ? (qero.unreadTotal + qero.incomingCount > 0
                    ? `${qero.unreadTotal + qero.incomingCount} nepřečtených`
                    : 'Qero · připojeno')
                : 'Přihlásit se do Qera'),
            icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
            tint: 'bg-indigo-500/10 ring-indigo-500/20 text-indigo-400',
            ring: 'ring-indigo-500/50',
            visible: () => app.showChatInMenu
        }
    ];

    let items = $derived(menuItems.filter((item) => !item.visible || item.visible()));

    let pendingMenu = $state<string | null>(null);
    let mountedViews = $state<Record<string, boolean>>({ main: true });
    let lastMenuNavAt = 0;

    $effect(() => {
        app.activeTab;
        const v = app.menuView;
        lastMenuNavAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (v && !mountedViews[v]) {
            mountedViews[v] = true;
        }
    });

    onMount(() => {
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        let idleId: number | null = null;
        const scheduleIdle = (cb: () => void) => {
            if (cancelled || typeof window === 'undefined') return;
            const ric = (window as any).requestIdleCallback;
            if (typeof ric === 'function') {
                idleId = ric(() => {
                    idleId = null;
                    if (!cancelled) cb();
                }, { timeout: 260 });
            } else {
                timer = setTimeout(() => {
                    timer = null;
                    if (!cancelled) cb();
                }, 60);
            }
        };
        const viewsToWarm = ['settings', 'komens', 'absence', 'history', 'measures', 'omluvenky', 'transit', 'strava', 'chat'];
        let idx = 0;
        const warmNext = () => {
            if (cancelled || idx >= viewsToWarm.length) return;
            const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (nowMs - lastMenuNavAt < 280) {
                timer = setTimeout(() => {
                    timer = null;
                    scheduleIdle(warmNext);
                }, 280);
                return;
            }
            const nextView = viewsToWarm[idx++];
            if (!mountedViews[nextView]) mountedViews[nextView] = true;
            if (idx < viewsToWarm.length) {
                timer = setTimeout(() => {
                    timer = null;
                    scheduleIdle(warmNext);
                }, 70);
            }
        };
        timer = setTimeout(() => {
            timer = null;
            scheduleIdle(warmNext);
        }, 200);

        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
            const cic = typeof window !== 'undefined' ? (window as any).cancelIdleCallback : null;
            if (idleId !== null && typeof cic === 'function') {
                cic(idleId);
            }
        };
    });

    $effect.pre(() => {
        app.menuView;
        pendingMenu = null;
    });

    function selectMenu(view: string, prefetch?: () => void) {
        if (app.menuView === view) return;
        haptic('tick');
        app.switchTab('menu', view, true);
        if (prefetch) prefetch();
    }

    function cardClass(item: MenuItem, pending: string | null) {
        return pending === item.id ? `scale-[0.98] ${item.ring}` : '';
    }

    function layerClass(view: string): string {
        const active = app.menuView === view ? 'menu-layer-active' : '';
        const mounted = mountedViews[view] ? 'menu-layer-mounted' : '';
        return `${mounted} ${active}`.trim();
    }
</script>

<style>
    .menu-layer {
        position: absolute;
        inset: 0;
        opacity: 0;
        pointer-events: none;
        z-index: 0;
        transform: translate3d(14px, 0, 0);
        contain: strict;
        backface-visibility: hidden;
        transition:
            opacity 0.14s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .menu-layer-mounted {
        will-change: transform, opacity;
    }
    .menu-layer-main {
        transform: translate3d(-14px, 0, 0);
    }
    .menu-layer-active {
        opacity: 1;
        pointer-events: auto;
        z-index: 20;
        transform: translate3d(0, 0, 0);
    }
</style>

<div class="w-full h-full relative overflow-hidden">
    <div class="menu-layer menu-layer-main {layerClass('main')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+4.85rem)]">
        <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
        <div class="px-3 w-full max-w-4xl mx-auto flex-1">
            <div class="flex flex-col w-full pb-1 space-y-3">
                {#if app.loading && !app.data}
                    <div class="flex flex-col flex-1 w-full gap-3">
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 w-full">
                            {#each Array(6) as _, i (i)}
                                <div class="rounded-xl skeleton surface-card flex flex-col justify-center p-3 sm:p-3.5 border-0 ring-1 ring-inset ring-white/5 min-h-[84px] overflow-hidden text-left">
                                    <div class="w-8 h-8 rounded-lg bg-white/10 mb-2 shrink-0"></div>
                                    <div class="w-full">
                                        <div class="h-3.5 w-2/3 rounded-full bg-white/10 opacity-50 mb-1.5 shrink-0"></div>
                                        <div class="h-2.5 w-4/5 rounded-full bg-white/10 opacity-30 shrink-0"></div>
                                    </div>
                                </div>
                            {/each}
                        </div>
                        <div class="shrink-0 flex flex-col">
                            <div class="h-3 w-20 rounded-full bg-white/10 opacity-30 mb-1.5 ml-1 shrink-0"></div>
                            <div class="w-full h-[58px] rounded-xl skeleton surface-card border-0 ring-1 ring-inset ring-white/5 shrink-0"></div>
                        </div>
                    </div>
                {:else}
                    <div class="flex flex-col flex-1 w-full gap-3">
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 w-full">
                            {#each items as item (item.id)}
                                <button
                                    onclick={() => selectMenu(item.id, item.prefetch)}
                                    class="surface-card surface-card-interactive rounded-xl p-3 sm:p-3.5 flex flex-col justify-center text-left ring-1 ring-inset group min-h-[84px] overflow-hidden touch-manipulation [-webkit-tap-highlight-color:transparent] {cardClass(item, pendingMenu)}"
                                >
                                    <div class="w-8 h-8 rounded-lg ring-1 ring-inset flex items-center justify-center mb-2 shrink-0 transition-transform [@media(hover:hover)]:group-hover:scale-110 {item.tint}">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                                            {@html item.icon}
                                        </svg>
                                    </div>
                                    <div class="w-full">
                                        <div class="flex items-center gap-1.5 min-w-0 mb-0.5">
                                            <h3 class="font-black text-[13.5px] sm:text-[14.5px] leading-tight truncate text-white/90">{item.title}</h3>
                                            {#if item.badge}
                                                <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/30 shrink-0">{item.badge}</span>
                                            {/if}
                                        </div>
                                        <p class="text-[11px] sm:text-[11.5px] font-semibold text-white/50 leading-tight truncate">{item.getSubtitle ? item.getSubtitle() : item.subtitle}</p>
                                    </div>
                                </button>
                            {/each}
                        </div>

                        <div class="shrink-0 flex flex-col">
                            <h2 class="text-[11.5px] font-semibold text-white/40 px-1 mb-1.5 shrink-0">Aplikace</h2>
                            <button
                                onclick={() => selectMenu('settings')}
                                class="w-full surface-card surface-card-interactive rounded-xl p-3 sm:p-3.5 text-left ring-1 ring-inset group flex items-center gap-3 overflow-hidden shrink-0 touch-manipulation [-webkit-tap-highlight-color:transparent] {pendingMenu === 'settings' ? 'scale-[0.98] ring-white/20' : ''}"
                            >
                                <div class="w-8 h-8 bg-white/10 rounded-lg flex items-center justify-center text-white/70 transition-transform [@media(hover:hover)]:group-hover:scale-110 shrink-0">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                                        <circle cx="12" cy="12" r="3"/>
                                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                                    </svg>
                                </div>
                                <div class="flex-1 min-w-0 shrink-0">
                                    <h3 class="font-black text-[13.5px] sm:text-[14.5px] leading-tight mb-0.5 truncate text-white/90">Nastavení</h3>
                                    <p class="text-[11px] font-semibold text-white/50 leading-tight truncate">Předvolby aplikace</p>
                                </div>
                                <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white/30 transition-transform [@media(hover:hover)]:group-hover:translate-x-1 shrink-0">
                                    <polyline points="9 18 15 12 9 6"/>
                                </svg>
                            </button>
                            {#if !app.hasLinkedSchoolAccount}
                                <button
                                    onclick={() => { haptic('light'); app.showLinkBakalariModal = true; }}
                                    class="mt-2 w-full surface-card surface-card-interactive rounded-xl p-3 sm:p-3.5 text-left ring-1 ring-inset ring-blue-500/30 group flex items-center gap-3 overflow-hidden shrink-0 touch-manipulation [-webkit-tap-highlight-color:transparent]"
                                >
                                    <div class="w-8 h-8 bg-blue-500/15 rounded-lg flex items-center justify-center text-blue-400 shrink-0">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                    </div>
                                    <div class="flex-1 min-w-0 shrink-0">
                                        <h3 class="font-black text-[13.5px] sm:text-[14.5px] leading-tight mb-0.5 truncate text-white/90">Připojit Bakaláři / EduPage</h3>
                                        <p class="text-[11px] font-semibold text-white/50 leading-tight truncate">Propojit školní účet se Student+</p>
                                    </div>
                                </button>
                            {/if}
                        </div>

                        {#if !app.hideTips && !app.didYouKnowDismissed}
                            {@const tip = DID_YOU_KNOW_TIPS[app.didYouKnowIndex % DID_YOU_KNOW_TIPS.length] ?? DID_YOU_KNOW_TIPS[0]}
                            {#if tip}
                                <div class="surface-card rounded-xl px-3 py-2.5 ring-1 ring-inset ring-amber-500/20 flex flex-col gap-1.5 shrink-0">
                                    <div class="flex items-center justify-between gap-2">
                                        <div class="flex items-center gap-1.5 min-w-0">
                                            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 shrink-0">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>
                                                Víš, že…?
                                            </span>
                                            <span class="text-[10.5px] font-semibold text-white/45 truncate">
                                                {tip.tag}
                                            </span>
                                        </div>
                                        <div class="flex items-center gap-1.5 shrink-0">
                                            {#if tip.action && tip.actionLabel}
                                                <button
                                                    type="button"
                                                    onclick={() => tip.action && app.runTipAction(tip.action)}
                                                    class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors"
                                                >
                                                    <span>{tip.actionLabel}</span>
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                                                </button>
                                            {/if}
                                            <button
                                                type="button"
                                                onclick={() => app.openTutorial('tips')}
                                                class="px-1.5 py-0.5 text-[10.5px] font-semibold text-white/50 hover:text-white/85 transition-colors"
                                            >
                                                Tipy →
                                            </button>
                                            <button
                                                type="button"
                                                title="Skrýt tipy natrvalo"
                                                aria-label="Skrýt tipy natrvalo"
                                                onclick={() => app.dismissDidYouKnow(true)}
                                                class="w-6 h-6 rounded-md bg-white/[0.06] hover:bg-white/10 text-white/45 hover:text-white flex items-center justify-center transition-colors shrink-0"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                            </button>
                                        </div>
                                    </div>

                                    <div class="min-w-0">
                                        <h3 class="font-bold text-[12.5px] sm:text-[13px] text-white/95 leading-tight truncate">{tip.title}</h3>
                                        <p class="text-[11px] sm:text-[11.5px] text-white/60 leading-snug mt-0.5 line-clamp-2">{tip.body}</p>
                                    </div>
                                </div>
                            {/if}
                        {/if}
                    </div>
                {/if}
            </div>
        </div>
    </div>

    <div class="menu-layer {layerClass('settings')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)]">
        <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
        <div class="px-3 w-full max-w-4xl mx-auto flex-1">
            {#if mountedViews.settings}
                <MenuSettings />
            {/if}
        </div>
    </div>

    {#if app.hasLinkedSchoolAccount}
        <div class="menu-layer {layerClass('komens')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)]">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if mountedViews.komens}
                    <MenuKomens />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('history')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)]">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if mountedViews.history}
                    <MenuHistory />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('absence')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)]">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if mountedViews.absence}
                    <MenuAbsence />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('measures')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)]">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if mountedViews.measures}
                    <MenuMeasures />
                {/if}
            </div>
        </div>

        {#if app.canExcuse}
            <div class="menu-layer {layerClass('omluvenky')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)]">
                <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
                <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                    {#if mountedViews.omluvenky}
                        <MenuOmluvenky />
                    {/if}
                </div>
            </div>
        {/if}
    {/if}

    {#if !app.isGuest}
        <div class="menu-layer {layerClass('transit')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)]">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if mountedViews.transit}
                    <MenuTransit />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('strava')}">
            {#if mountedViews.strava}
                <StravaView />
            {/if}
        </div>
    {/if}

    {#if app.showChatInMenu}
        <div class="menu-layer {layerClass('chat')}">
            {#if mountedViews.chat}
                <ChatView />
            {/if}
        </div>
    {/if}
</div>
