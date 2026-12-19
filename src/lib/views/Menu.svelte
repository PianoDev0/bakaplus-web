<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { DID_YOU_KNOW_TIPS } from '$lib/data/tips';

    import { haptic } from '$lib/animationEngine';
    import { LazyViews, type ViewSource } from '$lib/navigation/lazyViews.svelte';

    interface MenuItem {
        id: string;
        title: string;
        subtitle: string;
        badge?: string;
        getSubtitle?: () => string;
        icon: string;
        tintDark: string;
        tintLight: string;
        visible?: () => boolean;
        prefetch?: () => void;
    }

    const menuItems: MenuItem[] = [
        {
            id: 'komens',
            title: 'Komens',
            subtitle: 'Zprávy a komunikace',
            icon: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z',
            tintDark: 'bg-blue-500/18 text-blue-300',
            tintLight: 'bg-blue-100 text-blue-700',
            visible: () => app.hasLinkedSchoolAccount
        },
        {
            id: 'history',
            title: 'Učivo',
            subtitle: 'Zápisy z hodin',
            icon: 'M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
            tintDark: 'bg-violet-500/18 text-violet-300',
            tintLight: 'bg-violet-100 text-violet-700',
            visible: () => app.hasLinkedSchoolAccount,
            prefetch: () => app.fetchHistory()
        },
        {
            id: 'absence',
            title: 'Absence',
            subtitle: 'Přehled docházky',
            icon: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
            tintDark: 'bg-amber-500/18 text-amber-300',
            tintLight: 'bg-amber-100 text-amber-700',
            visible: () => app.hasLinkedSchoolAccount
        },
        {
            id: 'measures',
            title: 'Opatření',
            subtitle: 'Pochvaly a postihy',
            icon: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
            tintDark: 'bg-emerald-500/18 text-emerald-300',
            tintLight: 'bg-emerald-100 text-emerald-700',
            visible: () => app.hasLinkedSchoolAccount
        },
        {
            id: 'omluvenky',
            title: 'Omluvenky',
            subtitle: 'Nová a historie',
            icon: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
            tintDark: 'bg-teal-500/18 text-teal-300',
            tintLight: 'bg-teal-100 text-teal-700',
            visible: () => app.hasLinkedSchoolAccount && app.canExcuse
        },
        {
            id: 'strava',
            title: 'Jídelna',
            subtitle: 'Strava.cz',
            getSubtitle: () => (app.isStravaLinked
                ? (app.stravaSource === 'edupage' && app.edupageCanteenAvailable ? 'EduPage / Strava.cz' : 'Strava.cz · připojeno')
                : (app.edupageCanteenAvailable ? 'EduPage · dostupné' : (app.isActiveAccountEdupage ? 'EduPage / Strava.cz' : 'Připojit Strava.cz'))),
            icon: 'M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z',
            tintDark: 'bg-orange-500/18 text-orange-300',
            tintLight: 'bg-orange-100 text-orange-700',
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
            icon: 'M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z',
            tintDark: 'bg-sky-500/18 text-sky-300',
            tintLight: 'bg-sky-100 text-sky-700',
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
            icon: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z',
            tintDark: 'bg-blue-500/20 text-blue-300',
            tintLight: 'bg-blue-100 text-blue-700',
            visible: () => app.showChatInMenu
        }
    ];

    let items = $derived(menuItems.filter((item) => !item.visible || item.visible()));

    const menuSubViews: Record<string, ViewSource> = {
        settings: { loader: () => import('./menu/MenuSettings.svelte') },
        komens: { loader: () => import('./menu/MenuKomens.svelte') },
        history: { loader: () => import('./menu/MenuHistory.svelte') },
        absence: { loader: () => import('./menu/MenuAbsence.svelte') },
        measures: { loader: () => import('./menu/MenuMeasures.svelte') },
        omluvenky: { loader: () => import('./menu/MenuOmluvenky.svelte') },
        transit: { loader: () => import('./menu/MenuTransit.svelte') },
        strava: { loader: () => import('./menu/StravaView.svelte') },
        chat: { loader: () => import('./Chat.svelte') }
    };

    const lazy = new LazyViews({
        views: menuSubViews,
        active: () => app.menuView,
        warm: () => {
            const list = ['settings', 'komens', 'absence', 'history', 'measures', 'transit', 'strava'];
            if (app.canExcuse) list.push('omluvenky');
            if (app.showChatInMenu) list.push('chat');
            return list;
        },
        initial: 'main',
        enabled: () => app.activeTab === 'menu'
    });

    function selectMenu(view: string, prefetch?: () => void) {
        if (app.pendingTab === 'menu' && app.pendingMenuView === view) return;
        haptic('tick');
        app.switchTab('menu', view, true);
        if (prefetch) prefetch();
    }

    function layerClass(view: string): string {
        return app.menuView === view ? 'menu-layer-active' : '';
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
            transform 0.16s cubic-bezier(0.22, 1, 0.36, 1),
            visibility 0s linear 0.16s;
        visibility: hidden;
    }
    .menu-layer-main {
        transform: translate3d(-14px, 0, 0);
    }
    .menu-layer-active {
        opacity: 1;
        pointer-events: auto;
        z-index: 20;
        visibility: inherit;
        transition-delay: 0s;
        transform: translate3d(0, 0, 0);
    }
</style>

<div class="w-full h-full relative overflow-hidden">
    <div class="menu-layer menu-layer-main {layerClass('main')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+4.85rem)] md:pb-6">
        <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
        <div class="px-3 w-full max-w-4xl mx-auto flex-1">
            <div class="flex flex-col w-full pb-1 space-y-3">
                {#if app.loading && !app.data}
                    <div class="skeleton-group flex flex-col flex-1 w-full gap-3">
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
                                    onpointerdown={() => { lazy.mount(item.id); }}
                                    onclick={() => selectMenu(item.id, item.prefetch)}
                                    class="surface-card surface-card-interactive rounded-xl p-3 sm:p-3.5 flex flex-col justify-center text-left ring-1 ring-inset group min-h-[84px] overflow-hidden touch-manipulation [-webkit-tap-highlight-color:transparent]"
                                >
                                    <div class="w-9 h-9 icon-squircle flex items-center justify-center mb-2 shrink-0 transition-transform [@media(hover:hover)]:group-hover:scale-105 {app.lightMode ? item.tintLight : item.tintDark}">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                            <path d={item.icon}/>
                                        </svg>
                                    </div>
                                    <div class="w-full">
                                        <div class="flex items-center gap-1.5 min-w-0 mb-0.5">
                                            <h3 class="font-black text-[13.5px] sm:text-[14.5px] leading-tight truncate text-white/90">{item.title}</h3>
                                            {#if item.badge}
                                                <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider {app.lightMode ? 'bg-zinc-900/[0.07] text-zinc-600 ring-zinc-900/12' : 'bg-white/10 text-white/60 ring-white/15'} ring-1 ring-inset shrink-0">{item.badge}</span>
                                            {/if}
                                        </div>
                                        <p class="text-[11px] sm:text-[11.5px] font-semibold text-white/50 leading-tight truncate">{item.getSubtitle ? item.getSubtitle() : item.subtitle}</p>
                                    </div>
                                </button>
                            {/each}
                        </div>

                        <div class="shrink-0 flex flex-col">
                            <h2 class="text-[13px] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'} px-1 mb-1.5 shrink-0">Aplikace</h2>
                            <button
                                onpointerdown={() => { lazy.mount('settings'); }}
                                onclick={() => selectMenu('settings')}
                                class="w-full surface-card surface-card-interactive rounded-xl p-3 sm:p-3.5 text-left ring-1 ring-inset group flex items-center gap-3 overflow-hidden shrink-0 touch-manipulation [-webkit-tap-highlight-color:transparent]"
                            >
                                <div class="w-9 h-9 icon-squircle mu-icon transition-transform [@media(hover:hover)]:group-hover:scale-105">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                        <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>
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
                                    class="mt-2 w-full surface-card surface-card-interactive rounded-xl p-3 sm:p-3.5 text-left ring-1 ring-inset ring-blue-500/25 group flex items-center gap-3 overflow-hidden shrink-0 touch-manipulation [-webkit-tap-highlight-color:transparent]"
                                >
                                    <div class="w-9 h-9 icon-squircle {app.lightMode ? 'bg-blue-100 text-blue-700' : 'bg-blue-500/18 text-blue-300'} flex items-center justify-center shrink-0">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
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
                                            <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider {app.lightMode ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/15 text-amber-400'} shrink-0">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"/></svg>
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
                                                    class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold {app.lightMode ? 'bg-amber-100 text-amber-800 hover:bg-amber-200/80' : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'} transition-colors"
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

    <div class="menu-layer {layerClass('settings')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)] md:pb-6">
        <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
        <div class="px-3 w-full max-w-4xl mx-auto flex-1">
            {#if lazy.has('settings') && lazy.component('settings')}
                {@const SettingsComp = lazy.component('settings')!}
                <SettingsComp />
            {/if}
        </div>
    </div>

    {#if app.hasLinkedSchoolAccount}
        <div class="menu-layer {layerClass('komens')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)] md:pb-24">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if lazy.has('komens') && lazy.component('komens')}
                    {@const KomensComp = lazy.component('komens')!}
                    <KomensComp />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('history')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)] md:pb-6">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if lazy.has('history') && lazy.component('history')}
                    {@const HistoryComp = lazy.component('history')!}
                    <HistoryComp />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('absence')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)] md:pb-24">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if lazy.has('absence') && lazy.component('absence')}
                    {@const AbsenceComp = lazy.component('absence')!}
                    <AbsenceComp />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('measures')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)] md:pb-6">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if lazy.has('measures') && lazy.component('measures')}
                    {@const MeasuresComp = lazy.component('measures')!}
                    <MeasuresComp />
                {/if}
            </div>
        </div>

        {#if app.canExcuse}
            <div class="menu-layer {layerClass('omluvenky')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)] md:pb-24">
                <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
                <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                    {#if lazy.has('omluvenky') && lazy.component('omluvenky')}
                        {@const OmluvenkyComp = lazy.component('omluvenky')!}
                        <OmluvenkyComp />
                    {/if}
                </div>
            </div>
        {/if}
    {/if}

    {#if !app.isGuest}
        <div class="menu-layer {layerClass('transit')} flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+6.5rem)] md:pb-6">
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);"></div>
            <div class="px-3 w-full max-w-4xl mx-auto flex-1">
                {#if lazy.has('transit') && lazy.component('transit')}
                    {@const TransitComp = lazy.component('transit')!}
                    <TransitComp />
                {/if}
            </div>
        </div>

        <div class="menu-layer {layerClass('strava')}">
            {#if lazy.has('strava') && lazy.component('strava')}
                {@const StravaComp = lazy.component('strava')!}
                <StravaComp />
            {/if}
        </div>
    {/if}

    {#if app.showChatInMenu}
        <div class="menu-layer {layerClass('chat')}">
            {#if lazy.has('chat') && lazy.component('chat')}
                {@const ChatComp = lazy.component('chat')!}
                <ChatComp />
            {/if}
        </div>
    {/if}
</div>
