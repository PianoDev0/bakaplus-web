<script lang="ts">
    import { onMount } from 'svelte';
    import type { Snippet } from 'svelte';
    import { app, type SubSection as Section } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { warmMainView } from '$lib/navigation/lazyViews.svelte';

    interface SubTab {
        id: string;
        label: string;
        icon: string;
    }

    const ICON_GRID =
        '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>';
    const ICON_CLOCK = '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>';

    const subTabConfig: Record<Section, SubTab[]> = {
        marks: [
            { id: 'subjects', label: 'Předměty', icon: ICON_GRID },
            { id: 'recent', label: 'Nové', icon: ICON_CLOCK },
            {
                id: 'certificates',
                label: 'Výpis',
                icon: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>'
            }
        ],
        homeworks: [
            {
                id: 'all',
                label: 'Vše',
                icon: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>'
            },
            { id: 'pending', label: 'Čeká', icon: ICON_CLOCK },
            {
                id: 'done',
                label: 'Hotovo',
                icon: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'
            },
            {
                id: 'history',
                label: 'Archiv',
                icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'
            }
        ],
        komens: [
            {
                id: 'received',
                label: 'Přijaté',
                icon: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'
            },
            {
                id: 'sent',
                label: 'Odeslané',
                icon: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>'
            },
            {
                id: 'noticeboard',
                label: 'Nástěnka',
                icon: '<path d="M12 17v5"/><path d="M9 10.5V9a3 3 0 0 1 6 0v1.5a4 4 0 0 0 2.5 3.7A1.5 1.5 0 0 1 17 17H7a1.5 1.5 0 0 1-.5-2.8A4 4 0 0 0 9 10.5z"/>'
            }
        ],
        omluvenky: [
            {
                id: 'new',
                label: 'Nová',
                icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>'
            },
            {
                id: 'history',
                label: 'Archiv',
                icon: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>'
            }
        ],
        absence: [
            { id: 'history', label: 'Záznamy', icon: ICON_CLOCK },
            { id: 'subjects', label: 'Předměty', icon: ICON_GRID }
        ]
    };

    let section = $derived(app.subSection);

    let hasSubMenu = $derived(
        section !== null &&
        (section !== 'omluvenky' || app.canExcuse) &&
        (app.hasLinkedSchoolAccount || (section !== 'marks' && section !== 'homeworks'))
    );

    let displaySection = $state<Section>('marks');
    $effect(() => {
        if (section) displaySection = section;
    });

    let displayTabs = $derived(subTabConfig[displaySection]);

    let displayActiveSubTab = $derived(app.getPendingSubTab(displaySection));

    let isSubNavVisible = $derived(hasSubMenu && section !== null && !app.isKeyboardOpen);
    let activeMainTab = $derived(app.pendingTab);
    let isChatActive = $derived(app.showChatInNavbar && activeMainTab === 'chat');
    let hideInChatThread = $derived(app.isChatViewOpen && Boolean(qero.activeChat));
    let chatBadge = $derived(app.isChatAccessible ? qero.unreadTotal + qero.incomingCount : 0);
    let activeSubTab = $derived(displayActiveSubTab);
    let activeIndex = $derived(Math.max(0, displayTabs.findIndex((t) => t.id === activeSubTab)));
    let tabCount = $derived(Math.max(1, displayTabs.length));

    let activeClass = $derived(app.lightMode ? 'text-zinc-950' : 'text-white');
    let idleClass = $derived(
        app.lightMode
            ? 'text-zinc-500 [@media(hover:hover)]:hover:text-zinc-800'
            : 'text-zinc-400 [@media(hover:hover)]:hover:text-white'
    );

    const navBtnBase =
        'relative p-1.5 flex-1 md:flex-none flex flex-col xl:flex-row items-center justify-center xl:justify-start gap-1.5 xl:gap-3 md:min-h-[58px] xl:min-h-[44px] md:px-1.5 xl:px-3.5 md:py-2 md:rounded-2xl xl:rounded-xl transition-[transform,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 touch-manipulation [-webkit-tap-highlight-color:transparent]';
    let navActive = $derived(
        app.lightMode
            ? 'text-zinc-950 scale-105 md:scale-100 md:bg-zinc-900/[0.08] md:ring-1 md:ring-inset md:ring-zinc-900/[0.12]'
            : 'text-white scale-105 md:scale-100 md:bg-white/[0.11] md:text-white md:ring-1 md:ring-inset md:ring-white/[0.16]'
    );
    let navIdle = $derived(
        app.lightMode
            ? 'text-zinc-400 [@media(hover:hover)]:hover:text-zinc-700 md:[@media(hover:hover)]:hover:bg-zinc-900/[0.05]'
            : 'text-zinc-500 [@media(hover:hover)]:hover:text-zinc-200 md:[@media(hover:hover)]:hover:bg-white/[0.06]'
    );

    type ActivePress = {
        pointerId: number;
        el: HTMLElement;
        action: () => void;
        startX: number;
        startY: number;
        startTime: number;
        cancelled: boolean;
    };

    let activePress: ActivePress | null = null;

    function clearActivePress() {
        if (activePress) {
            delete activePress.el.dataset.pressed;
            activePress = null;
        }
    }

    onMount(() => {
        const onWindowPointerMove = (e: PointerEvent) => {
            if (!activePress || e.pointerId !== activePress.pointerId || activePress.cancelled) return;
            const dx = e.clientX - activePress.startX;
            const dy = e.clientY - activePress.startY;
            const upward = activePress.startY - e.clientY;
            if (upward > 16 || Math.hypot(dx, dy) > 28) {
                activePress.cancelled = true;
                delete activePress.el.dataset.pressed;
            }
        };

        const onWindowPointerUp = (e: PointerEvent) => {
            if (!activePress || e.pointerId !== activePress.pointerId) return;
            const pressState = activePress;
            activePress = null;
            const el = pressState.el;
            setTimeout(() => {
                if (el.dataset.pressed) delete el.dataset.pressed;
            }, 35);

            if (pressState.cancelled) return;
            const dx = e.clientX - pressState.startX;
            const dy = e.clientY - pressState.startY;
            const upward = pressState.startY - e.clientY;
            const elapsed = performance.now() - pressState.startTime;
            const rect = el.getBoundingClientRect();
            const insideTarget =
                e.clientX >= rect.left - 20 &&
                e.clientX <= rect.right + 20 &&
                e.clientY >= rect.top - 20 &&
                e.clientY <= rect.bottom + 20;

            if (upward <= 16 && Math.hypot(dx, dy) <= 28 && elapsed < 650 && insideTarget) {
                pressState.action();
            }
        };

        const onWindowPointerCancel = (e: PointerEvent) => {
            if (activePress && e.pointerId === activePress.pointerId) {
                clearActivePress();
            }
        };

        window.addEventListener('pointermove', onWindowPointerMove, { passive: true, capture: true });
        window.addEventListener('pointerup', onWindowPointerUp, { passive: true, capture: true });
        window.addEventListener('pointercancel', onWindowPointerCancel, { passive: true, capture: true });
        return () => {
            clearActivePress();
            window.removeEventListener('pointermove', onWindowPointerMove, true);
            window.removeEventListener('pointerup', onWindowPointerUp, true);
            window.removeEventListener('pointercancel', onWindowPointerCancel, true);
        };
    });

    function press(action: () => void, mode: 'instant' | 'bottom-nav' = 'bottom-nav', preloadTab?: string) {
        return {
            onpointerdown: (e: PointerEvent) => {
                if (preloadTab) warmMainView(preloadTab);
                if (e.button !== 0 || !e.isPrimary) return;
                const el = e.currentTarget as HTMLElement | null;
                if (!el) return;

                if (mode === 'instant' || e.pointerType === 'mouse') {
                    if (mode === 'instant' && e.pointerType !== 'mouse' && typeof window !== 'undefined') {
                        if (e.clientX < 8 || e.clientX > window.innerWidth - 8) return;
                    }
                    action();
                    return;
                }

                if (typeof window !== 'undefined') {
                    if (
                        window.innerHeight - e.clientY < 6 ||
                        e.clientX < 8 ||
                        e.clientX > window.innerWidth - 8
                    ) {
                        clearActivePress();
                        return;
                    }
                    if (window.innerHeight - e.clientY >= 34) {
                        clearActivePress();
                        el.dataset.pressed = 'true';
                        setTimeout(() => {
                            if (el.dataset.pressed) delete el.dataset.pressed;
                        }, 60);
                        action();
                        return;
                    }
                }

                clearActivePress();
                el.dataset.pressed = 'true';
                activePress = {
                    pointerId: e.pointerId,
                    el,
                    action,
                    startX: e.clientX,
                    startY: e.clientY,
                    startTime: performance.now(),
                    cancelled: false
                };
            },
            onclick: (e: MouseEvent) => {
                if (e.detail === 0) action();
            }
        };
    }

    function selectSubTab(type: Section, tab: string) {
        if (displayActiveSubTab === tab) return;
        app.switchSubTab(type, tab, false);
    }

    function selectMainTab(tab: string) {
        if (app.pendingTab === tab) return;
        app.switchTab(tab, 'main', false);
    }
</script>

{#snippet subBtn(label: string, isActive: boolean, onSelect: () => void, svgPath: string)}
    <button
        role="tab"
        data-subnav-btn
        aria-selected={isActive}
        {...press(onSelect, 'instant')}
        class="relative z-10 flex-1 flex flex-col items-center justify-center py-2.5 gap-1.5 transition-colors duration-100 text-center touch-manipulation [-webkit-tap-highlight-color:transparent] {isActive ? activeClass : idleClass}"
    >
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
            {@html svgPath}
        </svg>
        <span class="text-[11px] font-bold tracking-wide truncate w-full px-1">{label}</span>
    </button>
{/snippet}

{#snippet navBtn(id: string, label: string, badgeCount: number, iconRender: Snippet<[boolean]>)}
    {@const isActive = activeMainTab === id}
    <button
        data-subnav-btn
        {...press(() => selectMainTab(id), 'bottom-nav', id)}
        aria-current={isActive ? 'page' : undefined}
        class="{navBtnBase} {isActive ? navActive : navIdle}"
    >
        <div class="relative shrink-0">
            {@render iconRender(isActive)}
            {#if badgeCount > 0}
                <span class="xl:hidden absolute -top-0.5 -right-0.5 w-2 h-2 bg-blue-500 rounded-full border-2 border-[var(--app-bg)]"></span>
            {/if}
        </div>
        <span class="text-[10px] xl:text-[13.5px] font-black xl:font-bold tracking-wider xl:tracking-normal leading-none mt-0.5 xl:mt-0 truncate">{label}</span>
        {#if badgeCount > 0}
            <span class="hidden xl:inline-flex ml-auto min-w-[20px] h-[20px] px-1.5 rounded-full {app.lightMode ? 'bg-blue-500/12 text-blue-600' : 'bg-blue-500/18 text-blue-400'} text-[10.5px] font-black items-center justify-center shrink-0">
                {badgeCount > 99 ? '99+' : badgeCount}
            </span>
        {/if}
    </button>
{/snippet}

{#snippet dashboardSvg(isActive: boolean)}
    <svg class="w-5 h-5" viewBox="0 0 24 24" fill={isActive ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={isActive ? '0' : '2.2'} stroke-linecap="round" stroke-linejoin="round">
        <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
    </svg>
{/snippet}

{#snippet marksSvg(isActive: boolean)}
    <svg class="w-5 h-5" viewBox="0 0 24 24" fill={isActive ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={isActive ? '0' : '2.2'} stroke-linecap="round" stroke-linejoin="round">
        <rect x="16" y="5" width="4" height="16" rx="1"/><rect x="10" y="10" width="4" height="11" rx="1"/><rect x="4" y="15" width="4" height="6" rx="1"/>
    </svg>
{/snippet}

{#snippet homeworksSvg(isActive: boolean)}
    <svg class="w-5 h-5" viewBox="0 0 24 24">
        <path
            d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"
            fill={isActive ? 'currentColor' : 'none'}
            stroke={isActive ? 'none' : 'currentColor'}
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
        />
        <rect
            x="8"
            y="2"
            width="8"
            height="4"
            rx="1"
            fill={isActive ? 'currentColor' : 'none'}
            stroke={isActive ? 'none' : 'currentColor'}
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
        />
        <path
            d="m9 14 2 2 4-4"
            fill="none"
            stroke={isActive ? 'var(--app-bg)' : 'currentColor'}
            stroke-width={isActive ? '3' : '2.2'}
            stroke-linecap="round"
            stroke-linejoin="round"
        />
    </svg>
{/snippet}

{#snippet menuSvg(isActive: boolean)}
    <svg class="w-5 h-5" viewBox="0 0 24 24">
        <rect x="3" y={isActive ? '5' : '5.4'} width="18" height={isActive ? '3' : '2.2'} rx="1.2" fill="currentColor"/>
        <rect x="3" y={isActive ? '10.5' : '10.9'} width="18" height={isActive ? '3' : '2.2'} rx="1.2" fill="currentColor"/>
        <rect x="3" y={isActive ? '16' : '16.4'} width="18" height={isActive ? '3' : '2.2'} rx="1.2" fill="currentColor"/>
    </svg>
{/snippet}

<div
    data-subnav-shell
    aria-hidden={!isSubNavVisible}
    class="subnav-shell fixed left-0 md:left-[84px] xl:left-[216px] right-0 z-[4500] flex justify-center pointer-events-none"
    class:is-visible={isSubNavVisible}
>
    <div class="{isSubNavVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-[95vw] max-w-[28rem] rounded-[1.5rem] border {app.lightMode ? 'bg-zinc-200/90 border-zinc-300/80' : (app.amoledMode ? 'bg-[#121215] border-white/12' : 'bg-[var(--app-surface-sub)] border-white/15')}">
        <div class="p-1.5">
            <div role="tablist" class="relative w-full flex items-stretch">
                <div
                    data-subnav-pill
                    class="absolute inset-y-0 left-0 pointer-events-none transition-transform duration-[200ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    style="width: calc(100% / {tabCount}); transform: translate3d({activeIndex * 100}%, 0, 0);"
                >
                    <div class="w-full h-full rounded-[1.125rem] border {app.lightMode ? 'bg-white border-zinc-900/[0.08]' : (app.amoledMode ? 'bg-[#26262c] border-white/16' : 'bg-[var(--app-surface-active)] border-white/20')}"></div>
                </div>

                {#each displayTabs as t (t.id)}
                    {@render subBtn(t.label, activeSubTab === t.id, () => selectSubTab(displaySection, t.id), t.icon)}
                {/each}
            </div>
        </div>
    </div>
</div>

<nav
    class="nav-shell fixed bottom-0 left-0 right-0 md:right-auto md:w-[84px] xl:w-[216px] pointer-events-auto {app.isKeyboardOpen ? 'hidden' : hideInChatThread ? 'hidden md:flex' : 'flex'} items-center justify-around md:flex-col md:justify-center xl:justify-start md:items-stretch md:gap-2 xl:gap-1.5 md:px-2 xl:px-3 md:overflow-y-auto md:no-scrollbar z-[5000] min-h-[4.5rem] md:min-h-0 bg-[var(--app-bar-bg)] border-t md:border-t-0 md:border-r border-[var(--app-border)]"
>
    {@render navBtn('dashboard', 'Přehled', 0, dashboardSvg)}
    {@render navBtn('marks', 'Známky', app.newMarksCount, marksSvg)}

    {#if app.showChatInNavbar}
    <button
        type="button"
        data-subnav-btn
        {...press(() => selectMainTab('chat'), 'instant', 'chat')}
        aria-current={isChatActive ? 'page' : undefined}
        aria-label="Chat"
        class="relative flex-1 md:flex-none flex flex-col xl:flex-row items-center justify-center xl:justify-start gap-1 md:gap-1.5 xl:gap-3 -mt-3 md:mt-0 md:min-h-[58px] xl:min-h-[44px] md:px-1.5 xl:px-3.5 md:py-2 md:rounded-2xl xl:rounded-xl transition-[transform,color,background-color] duration-150 active:scale-95 touch-manipulation [-webkit-tap-highlight-color:transparent] {isChatActive ? (app.lightMode ? 'md:bg-zinc-900/[0.08] md:text-zinc-950 md:ring-1 md:ring-inset md:ring-zinc-900/[0.12]' : 'md:bg-white/[0.11] md:text-white md:ring-1 md:ring-inset md:ring-white/[0.16]') : navIdle}"
    >
        <div
            class="relative shrink-0 flex items-center justify-center transition-[transform,background-color,color] duration-150 max-md:w-12 max-md:h-12 max-md:rounded-2xl max-md:shadow-lg {isChatActive
                ? app.lightMode
                  ? 'max-md:bg-zinc-900 max-md:text-white max-md:shadow-zinc-900/25 max-md:ring-2 max-md:ring-zinc-900/20 max-md:scale-105'
                  : 'max-md:bg-white max-md:text-zinc-950 max-md:shadow-white/15 max-md:ring-2 max-md:ring-white/30 max-md:scale-105'
                : app.lightMode
                  ? 'max-md:bg-white max-md:text-zinc-800 max-md:ring-1 max-md:ring-inset max-md:ring-zinc-200 max-md:shadow-zinc-900/10 max-md:hover:bg-zinc-100'
                  : 'max-md:bg-[#1f1f24] max-md:text-white/90 max-md:ring-1 max-md:ring-inset max-md:ring-white/15 max-md:shadow-black/50 max-md:hover:bg-[#2a2a30]'}"
        >
            <svg class="w-[21px] h-[21px] md:w-5 md:h-5" viewBox="0 0 24 24" fill={isChatActive ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={isChatActive ? '1.8' : '2.2'} stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            {#if chatBadge > 0}
                <span class="xl:hidden absolute -top-1.5 -right-1.5 md:-top-1 md:-right-1.5 min-w-[18px] h-[18px] md:min-w-[16px] md:h-[16px] px-1 rounded-full bg-red-500 text-white text-[10px] md:text-[9px] font-black flex items-center justify-center border-2 border-[var(--app-bg)] shadow-xs">
                    {chatBadge > 99 ? '99+' : chatBadge}
                </span>
            {/if}
        </div>
        <span class="text-[10px] xl:text-[13.5px] font-black xl:font-bold tracking-wider xl:tracking-normal leading-none mt-0.5 xl:mt-0 {isChatActive ? (app.lightMode ? 'text-zinc-950 md:text-current' : 'text-white md:text-current') : 'md:text-current'}">Chat</span>
        {#if chatBadge > 0}
            <span class="hidden xl:inline-flex ml-auto min-w-[20px] h-[20px] px-1.5 rounded-full bg-red-500 text-white text-[10.5px] font-black items-center justify-center shrink-0">
                {chatBadge > 99 ? '99+' : chatBadge}
            </span>
        {:else}
            <span class="hidden xl:inline-flex ml-auto px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider {app.lightMode ? 'bg-zinc-900/[0.07] text-zinc-600 ring-zinc-900/12' : 'bg-white/10 text-white/60 ring-white/15'} ring-1 ring-inset shrink-0">BETA</span>
        {/if}
    </button>
    {/if}

    {@render navBtn('homeworks', 'Úkoly', app.uncompletedHomeworks.length, homeworksSvg)}
    {@render navBtn('menu', 'Menu', (app.data?.unreadMessages || 0) + (app.showChatInMenu ? chatBadge : 0), menuSvg)}
</nav>

<style>
    .nav-shell {
        padding-bottom: calc(max(var(--sab), 0.35rem) + 0.35rem);
        padding-top: 0.25rem;
    }
    .subnav-shell {
        bottom: calc(var(--sab) + 5.5rem);
        will-change: transform, opacity;
        backface-visibility: hidden;
        visibility: hidden;
        opacity: 0;
        transform: translate3d(0, 28px, 0);
        transition:
            transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1),
            visibility 0s 0.2s;
    }
    .subnav-shell.is-visible {
        visibility: visible;
        opacity: 1;
        transform: translate3d(0, 0, 0);
        transition-delay: 0s;
    }
    @media (min-width: 768px) {
        .nav-shell {
            top: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 1px);
            padding-top: 1rem;
            padding-bottom: max(var(--sab), 1rem);
            padding-left: max(0.5rem, env(safe-area-inset-left, 0px));
        }
        .subnav-shell {
            bottom: calc(max(var(--sab), 0px) + 1rem);
        }
    }
    @media (min-width: 768px) and (max-height: 520px) {
        .nav-shell {
            justify-content: flex-start;
            gap: 0.25rem;
            padding-top: 0.35rem;
            padding-bottom: max(var(--sab), 0.35rem);
        }
        .nav-shell :global([data-subnav-btn]) {
            min-height: 42px;
            padding-top: 0.25rem;
            padding-bottom: 0.25rem;
            gap: 0.15rem;
        }
        .subnav-shell {
            bottom: calc(max(var(--sab), 0px) + 0.5rem);
        }
    }
</style>
