<script lang="ts">
    import { onMount } from 'svelte';
    import type { Snippet } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';

    type Section = 'marks' | 'homeworks' | 'komens' | 'omluvenky' | 'absence';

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

    let section = $derived<Section | null>(
        app.activeTab === 'marks' ? 'marks' :
        app.activeTab === 'homeworks' ? 'homeworks' :
        app.activeTab === 'menu' && app.menuView === 'komens' ? 'komens' :
        app.activeTab === 'menu' && app.menuView === 'omluvenky' ? 'omluvenky' :
        app.activeTab === 'menu' && app.menuView === 'absence' ? 'absence' : null
    );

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

    let displayActiveSubTab = $derived(
        displaySection === 'marks' ? app.marksTab :
        displaySection === 'homeworks' ? app.homeworksTab :
        displaySection === 'komens' ? app.komensTab :
        displaySection === 'omluvenky' ? app.omluvenkyTab :
        app.absenceTab
    );

    let activeMainTab = $derived(app.activeTab);
    let isChatActive = $derived(app.showChatInNavbar && activeMainTab === 'chat');
    let hideInChatThread = $derived(app.isChatViewOpen && Boolean(qero.activeChat));
    let chatBadge = $derived(app.isChatAccessible ? qero.unreadTotal + qero.incomingCount : 0);
    let activeSubTab = $derived(displayActiveSubTab);
    let activeIndex = $derived(Math.max(0, displayTabs.findIndex((t) => t.id === activeSubTab)));
    let tabCount = $derived(Math.max(1, displayTabs.length));

    let activeClass = $derived(app.lightMode ? 'text-indigo-600' : 'text-white');
    let idleClass = $derived(
        app.lightMode
            ? 'text-slate-500 [@media(hover:hover)]:hover:text-slate-800'
            : 'text-zinc-400 [@media(hover:hover)]:hover:text-white'
    );

    const navBtnBase =
        'relative p-1.5 flex-1 flex flex-col items-center justify-center gap-1.5 transition-[transform,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 touch-manipulation [-webkit-tap-highlight-color:transparent]';
    const navActive = 'text-indigo-500 scale-105';
    let navIdle = $derived(
        app.lightMode
            ? 'text-slate-400 [@media(hover:hover)]:hover:text-slate-600'
            : 'text-zinc-500 [@media(hover:hover)]:hover:text-zinc-300'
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

    function press(action: () => void, mode: 'instant' | 'bottom-nav' = 'bottom-nav') {
        return {
            onpointerdown: (e: PointerEvent) => {
                if (e.button !== 0 || !e.isPrimary) return;
                const el = e.currentTarget as HTMLElement | null;
                if (!el) return;

                if (mode === 'instant' || e.pointerType === 'mouse') {
                    if (mode === 'instant' && e.pointerType !== 'mouse' && typeof window !== 'undefined') {
                        if (e.clientX < 14 || e.clientX > window.innerWidth - 14) return;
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
        if (app.activeTab === tab) return;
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
        {...press(() => selectMainTab(id))}
        aria-current={isActive ? 'page' : undefined}
        class="{navBtnBase} {isActive ? navActive : navIdle}"
    >
        <div class="relative">
            {@render iconRender(isActive)}
            {#if badgeCount > 0}
                <span class="absolute -top-0.5 -right-0.5 w-2 h-2 bg-indigo-500 rounded-full border-2 border-[var(--app-bg)]"></span>
            {/if}
        </div>
        <span class="text-[10px] font-black tracking-wider leading-none mt-0.5">{label}</span>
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
    aria-hidden={!hasSubMenu || !section || app.isKeyboardOpen}
    class="fixed left-0 right-0 z-[4500] flex justify-center pointer-events-none transition-[opacity,transform] duration-[140ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform {hasSubMenu && section && !app.isKeyboardOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}"
    style="bottom: calc(var(--sab) + 5.5rem);"
>
    <div class="{hasSubMenu && section && !app.isKeyboardOpen ? 'pointer-events-auto' : 'pointer-events-none'} w-[95vw] max-w-[28rem] rounded-[1.5rem] border {app.lightMode ? 'bg-[#e5e9f2] border-slate-300/80' : (app.amoledMode ? 'bg-[#121216] border-white/12' : 'bg-[var(--app-surface-sub)] border-white/15')}">
        <div class="p-1.5">
            <div role="tablist" class="relative w-full flex items-stretch">
                <div
                    class="absolute inset-y-0 left-0 pointer-events-none transition-transform duration-[200ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    style="width: calc(100% / {tabCount}); transform: translate3d({activeIndex * 100}%, 0, 0);"
                >
                    <div class="w-full h-full rounded-[1.125rem] border {app.lightMode ? 'bg-white border-slate-900/[0.06]' : (app.amoledMode ? 'bg-[#222227] border-white/15' : 'bg-[var(--app-surface-active)] border-white/20')}"></div>
                </div>

                {#each displayTabs as t (t.id)}
                    {@render subBtn(t.label, activeSubTab === t.id, () => selectSubTab(displaySection, t.id), t.icon)}
                {/each}
            </div>
        </div>
    </div>
</div>

<nav
    class="fixed bottom-0 left-0 right-0 pointer-events-auto {app.isKeyboardOpen ? 'hidden' : hideInChatThread ? 'hidden md:flex' : 'flex'} items-center justify-around z-[5000] min-h-[4.5rem] bg-[var(--app-bar-bg)] border-t border-[var(--app-border)]"
    style="padding-bottom: calc(max(var(--sab), 0.35rem) + 0.35rem); padding-top: 0.25rem;"
>
    {@render navBtn('dashboard', 'Přehled', 0, dashboardSvg)}
    {@render navBtn('marks', 'Známky', app.newMarksCount, marksSvg)}

    {#if app.showChatInNavbar}
    <button
        type="button"
        data-subnav-btn
        {...press(() => selectMainTab('chat'), 'instant')}
        aria-current={isChatActive ? 'page' : undefined}
        aria-label="Chat"
        class="relative flex-1 flex flex-col items-center justify-center -mt-3 transition-transform duration-150 active:scale-95 touch-manipulation [-webkit-tap-highlight-color:transparent]"
    >
        <div
            class="relative w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-[transform,background-color,color] duration-150 {isChatActive
                ? 'bg-indigo-600 text-white shadow-indigo-600/35 ring-2 ring-indigo-400/50 scale-105'
                : app.lightMode
                  ? 'bg-white text-indigo-600 ring-1 ring-inset ring-slate-200 shadow-slate-900/10 hover:bg-indigo-50'
                  : 'bg-[#1c1c24] text-indigo-400 ring-1 ring-inset ring-white/15 shadow-black/50 hover:bg-[#242430]'}"
        >
            <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill={isChatActive ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={isChatActive ? '1.8' : '2.2'} stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            {#if chatBadge > 0}
                <span class="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-[var(--app-bg)] shadow-xs">
                    {chatBadge > 99 ? '99+' : chatBadge}
                </span>
            {/if}
        </div>
        <span class="text-[10px] font-black tracking-wider leading-none mt-1 {isChatActive ? 'text-indigo-500' : navIdle}">Chat</span>
    </button>
    {/if}

    {@render navBtn('homeworks', 'Úkoly', app.uncompletedHomeworks.length, homeworksSvg)}
    {@render navBtn('menu', 'Menu', (app.data?.unreadMessages || 0) + (app.showChatInMenu ? chatBadge : 0), menuSvg)}
</nav>
