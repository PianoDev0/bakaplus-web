<script lang="ts">
    import { tick, untrack } from 'svelte';
    import { app } from '$lib/store.svelte';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
    import {
        shortStop,
        formatTransitTime as formatTime,
        getCountdownInfo,
        legDurationMin,
        buildTransitTriggerKey
    } from '$lib/utils/transit';

    let {
        swipeToDismiss
    }: {
        swipeToDismiss?: (node: HTMLElement, onClose: () => void) => any;
    } = $props();

    function maybeSwipe(node: HTMLElement, onClose: () => void) {
        return swipeToDismiss ? swipeToDismiss(node, onClose) : undefined;
    }

    let expandedConnKey = $state<string | null>(null);
    let earlierConnections = $state<any[]>([]);
    let laterConnections = $state<any[]>([]);
    let loadingEarlier = $state(false);
    let loadingLater = $state(false);
    let noMoreEarlier = $state(false);
    let noMoreLater = $state(false);
    let listSeq = 0;
    let listScrollEl = $state<HTMLDivElement | null>(null);
    let dragOffsetY = $state(0);
    let isPullingVertical = $state(false);

    function resetLoadedLists() {
        listSeq++;
        earlierConnections = [];
        laterConnections = [];
        loadingEarlier = false;
        loadingLater = false;
        noMoreEarlier = false;
        noMoreLater = false;
        expandedConnKey = null;
        dragOffsetY = 0;
        isPullingVertical = false;
    }

    function closeModal() {
        resetLoadedLists();
        app.showTransitModal = false;
    }

    const triggerKey = $derived.by(() => {
        const cfg = app.transitConfig;
        if (!cfg.enabled || !cfg.fromStop?.id || !cfg.toStop?.id) return '';
        const target = app.computeTransitDepartureTarget(app.transitMode);
        return buildTransitTriggerKey(cfg, app.transitMode, target.iso);
    });

    const isMorning = $derived(app.transitMode === 'morning');
    const activeFromStop = $derived(isMorning ? app.transitConfig.toStop : app.transitConfig.fromStop);
    const activeToStop = $derived(isMorning ? app.transitConfig.fromStop : app.transitConfig.toStop);
    const baseConnections = $derived(app.getUpcomingTransitConnections());

    function connBoardTs(conn: any): number {
        const ts = new Date(conn?.firstBoardTime || conn?.startTime || '').getTime();
        return isNaN(ts) ? 0 : ts;
    }

    function getConnKey(conn: any): string {
        const lines = Array.isArray(conn?.legs)
            ? conn.legs.map((l: any) => l?.line || '').filter(Boolean).join(',')
            : '';
        return `${conn?.firstBoardTime || conn?.startTime || ''}|${conn?.endTime || ''}|${lines}`;
    }

    const allConnections = $derived.by(() => {
        const merged = new Map<string, any>();
        for (const c of earlierConnections) {
            merged.set(getConnKey(c), c);
        }
        for (const c of baseConnections) {
            merged.set(getConnKey(c), c);
        }
        for (const c of laterConnections) {
            merged.set(getConnKey(c), c);
        }
        return Array.from(merged.values()).sort((a, b) => connBoardTs(a) - connBoardTs(b));
    });

    const activeIdosUrl = $derived(app.transitIdosUrl);
    const isInitialLoading = $derived(app.transitLoading && allConnections.length === 0);

    const canGoEarlier = $derived.by(() => {
        if (noMoreEarlier) return false;
        const first = allConnections[0];
        const firstTs = first ? connBoardTs(first) : 0;
        return firstTs > Date.now() + 2 * 60_000;
    });

    async function loadEarlierConnections() {
        if (loadingEarlier || noMoreEarlier || allConnections.length === 0) return;
        const firstTs = connBoardTs(allConnections[0]);
        const minNowMs = Date.now();
        if (firstTs <= minNowMs + 2 * 60_000) {
            noMoreEarlier = true;
            app.addToast('Žádné dřívější spoje už dnes nejedou', 'info');
            return;
        }

        const seq = ++listSeq;
        const limit = Math.max(4, Number(app.transitConfig.maxResults ?? 4));
        const queryStartMs = Math.max(minNowMs, firstTs - 90 * 60_000);
        const existingKeys = new Set(allConnections.map(getConnKey));
        const prevTop = listScrollEl?.scrollTop || 0;
        const prevHeight = listScrollEl?.scrollHeight || 0;

        loadingEarlier = true;
        haptic('tick');
        const res = await app.fetchTransitConnectionsAt(
            new Date(queryStartMs).toISOString(),
            false,
            Math.max(8, limit * 2)
        );
        if (seq !== listSeq) return;
        loadingEarlier = false;

        if (!res.ok) {
            app.addToast(res.error || 'Dřívější spoje se nepodařilo načíst.', 'error');
            return;
        }

        const strictEarlier = res.connections
            .filter((c: any) => {
                const ts = connBoardTs(c);
                return ts > 0 && ts < firstTs && !existingKeys.has(getConnKey(c));
            })
            .sort((a: any, b: any) => connBoardTs(a) - connBoardTs(b));

        const slice = strictEarlier.slice(-limit);
        if (slice.length === 0) {
            noMoreEarlier = true;
            app.addToast('Žádné dřívější spoje před tímto spojem', 'info');
            return;
        }

        earlierConnections = [...slice, ...earlierConnections];
        await tick();
        if (listScrollEl && prevTop > 16) {
            listScrollEl.scrollTop = prevTop + (listScrollEl.scrollHeight - prevHeight);
        }
    }

    async function loadLaterConnections() {
        if (loadingLater || noMoreLater || allConnections.length === 0) return;
        const lastTs = connBoardTs(allConnections[allConnections.length - 1]);
        const queryMs = Math.max(Date.now(), lastTs + 60_000);
        const limit = Math.max(5, Number(app.transitConfig.maxResults ?? 4) + 1);
        const existingKeys = new Set(allConnections.map(getConnKey));
        const seq = ++listSeq;

        loadingLater = true;
        haptic('tick');
        const res = await app.fetchTransitConnectionsAt(new Date(queryMs).toISOString(), false, limit);
        if (seq !== listSeq) return;
        loadingLater = false;

        if (!res.ok) {
            app.addToast(res.error || 'Další spoje se nepodařilo načíst.', 'error');
            return;
        }

        const nextItems = res.connections
            .filter((c: any) => {
                const ts = connBoardTs(c);
                return ts >= lastTs && !existingKeys.has(getConnKey(c));
            })
            .sort((a: any, b: any) => connBoardTs(a) - connBoardTs(b));

        if (nextItems.length === 0) {
            noMoreLater = true;
            app.addToast('Další spoje už dnes nejedou', 'info');
            return;
        }

        laterConnections = [...laterConnections, ...nextItems];
    }

    function handleListScroll() {
        if (!listScrollEl || loadingLater || noMoreLater || laterConnections.length === 0 || allConnections.length >= 24) return;
        if (listScrollEl.scrollTop + listScrollEl.clientHeight >= listScrollEl.scrollHeight - 48) {
            void loadLaterConnections();
        }
    }

    function verticalListPull(node: HTMLElement) {
        let startX = 0;
        let startY = 0;
        let startTime = 0;
        let mode: 'none' | 'pull' | 'scroll' = 'none';
        let pullDir: -1 | 1 = 1;
        let lastRawDy = 0;

        function onTouchStart(e: TouchEvent) {
            if (e.touches.length !== 1 || loadingEarlier || loadingLater) return;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            startTime = performance.now();
            mode = 'none';
            lastRawDy = 0;
            dragOffsetY = 0;
            isPullingVertical = false;
        }

        function onTouchMove(e: TouchEvent) {
            if (e.touches.length !== 1 || mode === 'scroll') return;
            const dx = e.touches[0].clientX - startX;
            const dy = e.touches[0].clientY - startY;

            if (mode === 'none') {
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                if (Math.abs(dx) > Math.abs(dy)) {
                    mode = 'scroll';
                    return;
                }
                const atTop = node.scrollTop <= 2;
                const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 2;
                if (dy > 0 && atTop) {
                    mode = 'pull';
                    pullDir = 1;
                } else if (dy < 0 && atBottom) {
                    mode = 'pull';
                    pullDir = -1;
                } else {
                    mode = 'scroll';
                    return;
                }
            }

            if (mode === 'pull') {
                if (e.cancelable) e.preventDefault();
                e.stopPropagation();
                isPullingVertical = true;
                const clampedDy = pullDir > 0 ? Math.max(0, dy) : Math.min(0, dy);
                lastRawDy = clampedDy;
                const blocked = (clampedDy > 0 && !canGoEarlier) || (clampedDy < 0 && noMoreLater);
                const damped = clampedDy * (blocked ? 0.16 : 0.42);
                dragOffsetY = Math.max(-88, Math.min(88, damped));
            }
        }

        function onTouchEnd(e: TouchEvent) {
            if (mode !== 'pull') {
                mode = 'none';
                isPullingVertical = false;
                dragOffsetY = 0;
                return;
            }
            e.stopPropagation();
            const touch = e.changedTouches[0];
            const rawDy = touch ? (pullDir > 0 ? Math.max(0, touch.clientY - startY) : Math.min(0, touch.clientY - startY)) : lastRawDy;
            const elapsed = Math.max(16, performance.now() - startTime);
            const velocity = Math.abs(rawDy) / elapsed;
            mode = 'none';
            isPullingVertical = false;
            dragOffsetY = 0;

            if (Math.abs(rawDy) > 54 || (Math.abs(rawDy) > 26 && velocity > 0.35)) {
                if (rawDy > 0) {
                    void loadEarlierConnections();
                } else {
                    void loadLaterConnections();
                }
            }
        }

        function onTouchCancel() {
            mode = 'none';
            isPullingVertical = false;
            dragOffsetY = 0;
        }

        node.addEventListener('touchstart', onTouchStart, { passive: true });
        node.addEventListener('touchmove', onTouchMove, { passive: false });
        node.addEventListener('touchend', onTouchEnd, { passive: true });
        node.addEventListener('touchcancel', onTouchCancel, { passive: true });

        return {
            destroy() {
                node.removeEventListener('touchstart', onTouchStart);
                node.removeEventListener('touchmove', onTouchMove);
                node.removeEventListener('touchend', onTouchEnd);
                node.removeEventListener('touchcancel', onTouchCancel);
            }
        };
    }

    $effect(() => {
        if (!triggerKey) return;
        untrack(() => {
            void app.fetchTransitConnections();
        });
    });

    $effect(() => {
        if (app.showTransitModal) {
            untrack(() => {
                app.tickTransitClock(true);
            });
        } else {
            untrack(() => {
                resetLoadedLists();
            });
        }
    });
</script>

{#if app.showTransitModal && app.transitConfig.enabled && app.transitConfig.fromStop && app.transitConfig.toStop}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9000]"
        onclick={closeModal}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:maybeSwipe={closeModal}
            role="dialog"
            aria-modal="true"
            aria-label="Odjezdy autobusu"
            tabindex="-1"
            class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-3.5 rounded-t-[28px] sm:rounded-[28px] max-h-[82vh] transform-gpu"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => {
                if (e.key === 'Escape') closeModal();
            }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>

            <div class="flex items-start justify-between gap-3 shrink-0">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-inset ring-sky-500/25 flex items-center justify-center shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
                    </div>
                    <div class="min-w-0">
                        <h2 class="text-lg sm:text-xl font-black tracking-tight leading-tight">{isMorning ? 'Ranní spoje do školy' : 'Další spoje'}</h2>
                        <p class="text-[12px] font-semibold leading-snug break-words mt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                            {shortStop(activeFromStop?.name || '')} → {shortStop(activeToStop?.name || '')}
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    aria-label="Zavřít"
                    onclick={closeModal}
                    class="w-9 h-9 {app.lightMode
                        ? 'bg-black/5 text-zinc-500 hover:bg-black/10 hover:text-zinc-900'
                        : 'bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'} rounded-lg flex items-center justify-center shrink-0 transition-colors"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
            </div>

            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
                <div class="seg-group">
                    {#if app.transitConfig.morningEnabled}
                        <button
                            type="button"
                            onclick={() => { haptic('tick'); resetLoadedLists(); app.transitModeManual = true; app.transitMode = 'morning'; }}
                            class="seg-btn sm:flex-initial px-3.5 {app.transitMode === 'morning' ? 'is-active' : ''}"
                        >
                            Do školy
                        </button>
                    {/if}
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); resetLoadedLists(); app.transitModeManual = true; app.transitMode = 'after_school'; }}
                        class="seg-btn sm:flex-initial px-3.5 {app.transitMode === 'after_school' ? 'is-active' : ''}"
                    >
                        Po škole
                    </button>
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); resetLoadedLists(); app.transitModeManual = true; app.transitMode = 'now'; }}
                        class="seg-btn sm:flex-initial px-3.5 {app.transitMode === 'now' ? 'is-active' : ''}"
                    >
                        Teď
                    </button>
                </div>

                {#if app.transitContextLabel}
                    <span class="text-[11.5px] font-semibold px-1 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">
                        {app.transitContextLabel}
                    </span>
                {/if}
            </div>

            <div
                bind:this={listScrollEl}
                data-no-swipe
                use:verticalListPull
                onscroll={handleListScroll}
                class="relative flex-auto min-h-0 overflow-y-auto overscroll-y-contain no-scrollbar pr-0.5 touch-pan-y"
            >
                {#if isPullingVertical && Math.abs(dragOffsetY) > 10}
                    <div class="pointer-events-none absolute inset-x-0 {dragOffsetY > 0 ? 'top-1.5' : 'bottom-1.5'} flex justify-center z-20">
                        <span class="px-3 py-1 rounded-full text-[11px] font-black shadow-sm {app.lightMode ? 'bg-sky-600 text-white' : 'bg-sky-500 text-white'}">
                            {#if dragOffsetY > 0}
                                {!canGoEarlier ? 'Nejdřívější spoje' : (dragOffsetY > 22 ? '↑ Uvolni pro dřívější' : '↓ Táhni pro dřívější')}
                            {:else}
                                {noMoreLater ? 'Žádné další spoje' : (dragOffsetY < -22 ? '↓ Uvolni pro další spoje' : '↑ Táhni pro další spoje')}
                            {/if}
                        </span>
                    </div>
                {/if}
                <div
                    class="space-y-2.5 {isPullingVertical ? '' : 'transition-transform duration-200 ease-out'}"
                    style="transform: translate3d(0, {dragOffsetY}px, 0);"
                >
                {#if isInitialLoading}
                    {#each Array(3) as _}
                        <div class="p-3.5 rounded-xl {app.lightMode ? 'bg-white ring-black/[0.07]' : 'bg-black/25 ring-white/[0.07]'} ring-1 ring-inset space-y-2.5">
                            <div class="flex justify-between items-center">
                                <div class="h-4 w-32 rounded-full skeleton border-0"></div>
                                <div class="h-3.5 w-16 rounded-full skeleton border-0"></div>
                            </div>
                            <div class="h-3 w-3/4 rounded-full skeleton border-0 opacity-60"></div>
                        </div>
                    {/each}
                {:else if allConnections.length > 0}
                    {#if canGoEarlier || loadingEarlier}
                        <button
                            type="button"
                            disabled={loadingEarlier}
                            onclick={() => void loadEarlierConnections()}
                            class="w-full py-1.5 px-3 rounded-xl text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 {app.lightMode
                                ? 'bg-black/[0.04] hover:bg-black/[0.08] text-zinc-600'
                                : 'bg-white/[0.05] hover:bg-white/[0.1] text-white/70'}"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
                            <span>{loadingEarlier ? 'Hledám předchozí...' : 'Předchozí spoje'}</span>
                        </button>
                    {/if}
                    {#each allConnections as conn (`${getConnKey(conn)}`)}
                        {@const connKey = getConnKey(conn)}
                        {@const transitLegs = (conn.legs || []).filter((l: any) => !l.isWalk)}
                        {@const allLegs = conn.legs || []}
                        {@const isExpanded = expandedConnKey === connKey}
                        {@const countdown = getCountdownInfo(conn.firstBoardTime || conn.startTime, app.transitNowMs)}
                        <div class="rounded-xl {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-black/25 ring-white/[0.07]'} ring-1 ring-inset overflow-hidden transition-colors {isExpanded ? (app.lightMode ? 'ring-sky-500/40' : 'ring-sky-400/35') : ''}">
                            <button
                                type="button"
                                aria-expanded={isExpanded}
                                onclick={() => {
                                    haptic('tick');
                                    expandedConnKey = isExpanded ? null : connKey;
                                }}
                                class="w-full p-3.5 text-left space-y-2 transition-colors {app.lightMode ? 'hover:bg-black/[0.02]' : 'hover:bg-white/[0.02]'}"
                            >
                                <div class="flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-2 flex-wrap">
                                        <span class="text-[15px] font-black tracking-tight">
                                            {formatTime(conn.firstBoardTime || conn.startTime)} → {formatTime(conn.endTime)}
                                        </span>
                                        <span class="text-[11.5px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">
                                            {conn.durationMin} min{conn.transfers > 0 ? ` · ${conn.transfers} přest.` : ' · přímý'}
                                        </span>
                                    </div>
                                    <div class="flex items-center gap-1.5 shrink-0">
                                        <span class="text-[12px] font-bold {countdown.departed ? (app.lightMode ? 'text-zinc-400' : 'text-white/40') : (app.lightMode ? 'text-emerald-600' : 'text-emerald-400')}">
                                            {countdown.text}
                                        </span>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="transition-transform duration-150 {app.lightMode ? 'text-zinc-400' : 'text-white/40'} {isExpanded ? 'rotate-180' : ''}">
                                            <polyline points="6 9 12 15 18 9" />
                                        </svg>
                                    </div>
                                </div>

                                <div class="space-y-1.5 pt-0.5">
                                    {#each transitLegs as leg}
                                        <div class="flex items-start justify-between gap-2 text-[12px]">
                                            <div class="flex items-start gap-2 min-w-0 flex-1">
                                                <span class="px-2 py-0.5 rounded-md text-[10.5px] font-black shrink-0 mt-0.5 {app.lightMode ? 'bg-sky-500/15 text-sky-700' : 'bg-sky-500/20 text-sky-300'}">{leg.line}</span>
                                                <span class="font-semibold leading-snug break-words {app.lightMode ? 'text-zinc-700' : 'text-white/85'}">
                                                    {shortStop(leg.from)} → {shortStop(leg.to)}
                                                </span>
                                            </div>
                                            <span class="shrink-0 font-mono text-[11px] pt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">
                                                {formatTime(leg.startTime)}–{formatTime(leg.endTime)}{#if leg.delayMin > 0}<span class="text-amber-400 font-sans font-bold ml-1">+{leg.delayMin}m</span>{/if}
                                            </span>
                                        </div>
                                    {/each}
                                </div>
                            </button>

                            {#if isExpanded}
                                <div class="px-3.5 pb-3.5 pt-2.5 border-t {app.lightMode ? 'border-black/5 bg-black/[0.02]' : 'border-white/[0.06] bg-white/[0.02]'} space-y-2.5">
                                    {#each allLegs as leg}
                                        {#if leg.isWalk}
                                            <div class="flex items-start gap-2.5 text-[11.5px] px-2 py-1.5 rounded-lg {app.lightMode ? 'bg-black/[0.04] text-zinc-600' : 'bg-white/[0.04] text-white/65'}">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" class="shrink-0 mt-0.5 opacity-70"><circle cx="13" cy="4" r="2"/><path d="m7 21 3-4 2-6-3-2-3 4"/><path d="m14 11 4 3 1 7"/><path d="M11 7h3l2 3"/></svg>
                                                <div class="min-w-0 leading-snug break-words">
                                                    <span class="font-bold">Přesun pěšky · {legDurationMin(leg.startTime, leg.endTime)} min{leg.distanceM ? ` · ${leg.distanceM} m` : ''}</span>
                                                    <span class="opacity-75 block">{shortStop(leg.from)} → {shortStop(leg.to)}</span>
                                                </div>
                                            </div>
                                        {:else}
                                            {@const stops = Array.isArray(leg.intermediateStops) ? leg.intermediateStops : []}
                                            <div class="relative pl-4 space-y-2">
                                                <div class="absolute left-[5px] top-2 bottom-2 w-0.5 bg-sky-500/40 rounded-full"></div>

                                                <div class="relative flex items-start justify-between gap-2">
                                                    <span class="absolute -left-4 top-1.5 w-2.5 h-2.5 rounded-full bg-sky-500 ring-2 {app.lightMode ? 'ring-white' : 'ring-[#16161b]'}"></span>
                                                    <div class="min-w-0 flex-1">
                                                        <div class="flex items-center gap-1.5 flex-wrap">
                                                            <span class="text-[12.5px] font-black font-mono">{formatTime(leg.startTime)}</span>
                                                            {#if leg.track}
                                                                <span class="px-1.5 py-0.5 rounded text-[10px] font-bold {app.lightMode ? 'bg-black/5 text-zinc-600' : 'bg-white/10 text-white/75'}">St. {leg.track}</span>
                                                            {/if}
                                                            {#if leg.delayMin > 0}
                                                                <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/15 text-amber-400">+{leg.delayMin} min</span>
                                                            {/if}
                                                        </div>
                                                        <p class="text-[12.5px] font-bold leading-snug break-words {app.lightMode ? 'text-zinc-900' : 'text-white'}">{shortStop(leg.from)}</p>
                                                    </div>
                                                </div>

                                                <div class="flex items-center gap-1.5 flex-wrap text-[11px] {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">
                                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-black {app.lightMode ? 'bg-sky-500/15 text-sky-700' : 'bg-sky-500/20 text-sky-300'}">{leg.line}</span>
                                                    {#if leg.headsign}
                                                        <span class="font-semibold break-words">Směr {leg.headsign}</span>
                                                        <span class="opacity-50">·</span>
                                                    {/if}
                                                    <span>{legDurationMin(leg.startTime, leg.endTime)} min</span>
                                                    {#if stops.length > 0}
                                                        <span class="opacity-50">·</span>
                                                        <span>{stops.length + 1} zast.</span>
                                                    {/if}
                                                    {#if leg.agencyName}
                                                        <span class="opacity-50">·</span>
                                                        <span class="break-words">{leg.agencyName}</span>
                                                    {/if}
                                                </div>

                                                {#if stops.length > 0}
                                                    <div class="space-y-1.5 py-0.5">
                                                        {#each stops as stop}
                                                            <div class="relative flex items-start gap-2 text-[11.5px]">
                                                                <span class="absolute -left-[13px] top-1.5 w-1.5 h-1.5 rounded-full bg-sky-400/75"></span>
                                                                <span class="font-mono text-[11px] shrink-0 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">{formatTime(stop.time)}</span>
                                                                <span class="leading-snug break-words {app.lightMode ? 'text-zinc-700' : 'text-white/80'}">{shortStop(stop.name)}</span>
                                                            </div>
                                                        {/each}
                                                    </div>
                                                {/if}

                                                <div class="relative flex items-start gap-2">
                                                    <span class="absolute -left-4 top-1.5 w-2.5 h-2.5 rounded-full border-2 border-sky-500 {app.lightMode ? 'bg-white' : 'bg-[#16161b]'}"></span>
                                                    <div class="min-w-0 flex-1">
                                                        <div class="flex items-center gap-1.5 flex-wrap">
                                                            <span class="text-[12.5px] font-black font-mono">{formatTime(leg.endTime)}</span>
                                                            {#if leg.toTrack}
                                                                <span class="px-1.5 py-0.5 rounded text-[10px] font-bold {app.lightMode ? 'bg-black/5 text-zinc-600' : 'bg-white/10 text-white/75'}">St. {leg.toTrack}</span>
                                                            {/if}
                                                        </div>
                                                        <p class="text-[12.5px] font-bold leading-snug break-words {app.lightMode ? 'text-zinc-900' : 'text-white'}">{shortStop(leg.to)}</p>
                                                    </div>
                                                </div>
                                            </div>
                                        {/if}
                                    {/each}
                                </div>
                            {/if}
                        </div>
                    {/each}
                {:else}
                    <div class="p-5 rounded-xl text-center {app.lightMode ? 'bg-white ring-black/[0.07]' : 'bg-black/25 ring-white/[0.07]'} ring-1 ring-inset">
                        <p class="text-[13px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/60'}">
                            {app.transitError || 'V zvoleném čase nebyly nalezeny žádné spoje.'}
                        </p>
                    </div>
                {/if}
                {#if allConnections.length > 0 && !noMoreLater}
                    <button
                        type="button"
                        disabled={loadingLater}
                        onclick={() => void loadLaterConnections()}
                        class="w-full py-2 px-3 rounded-xl text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 {app.lightMode
                            ? 'bg-black/[0.04] hover:bg-black/[0.08] text-zinc-600'
                            : 'bg-white/[0.05] hover:bg-white/[0.1] text-white/70'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        <span>{loadingLater ? 'Hledám další spoje...' : 'Další spoje'}</span>
                    </button>
                {/if}
                </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-2 border-t {app.lightMode ? 'border-black/5' : 'border-white/10'} shrink-0">
                <div class="flex items-center gap-2">
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); resetLoadedLists(); app.fetchTransitConnections(true); }}
                        class="btn btn-secondary btn-sm"
                    >
                        {app.transitLoading ? 'Hledám...' : 'Aktualizovat'}
                    </button>
                    <button
                        type="button"
                        onclick={() => { haptic('light'); closeModal(); app.switchTab('menu', 'transit'); }}
                        class="btn btn-secondary btn-sm"
                    >
                        Nastavit zastávky
                    </button>
                </div>

                {#if activeIdosUrl}
                    <button
                        type="button"
                        aria-label="Zobrazit na webu"
                        title="Zobrazit na webu"
                        onclick={() => app.openExternalUrl(activeIdosUrl)}
                        class="btn btn-soft-sky btn-sm px-2.5"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                    </button>
                {/if}
            </div>
        </div>
    </div>
{/if}
