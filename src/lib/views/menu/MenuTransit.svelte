<script lang="ts">
    import { onDestroy, untrack } from 'svelte';
    import { app, API_BASE } from '$lib/store.svelte';
    import { haptic, waapiFade, waapiSlideIn } from '$lib/animationEngine';
    import {
        shortStop,
        formatTransitTime as formatTime,
        getCountdownInfo,
        legDurationMin,
        buildTransitTriggerKey
    } from '$lib/utils/transit';

    let hasStops = $derived(Boolean(app.transitConfig.fromStop?.id && app.transitConfig.toStop?.id));
    let subView = $state<'connections' | 'settings'>(
        app.transitConfig.fromStop?.id && app.transitConfig.toStop?.id ? 'connections' : 'settings'
    );
    let expandedConnIndex = $state<number | null>(null);

    let stopQueries = $state<Record<'from' | 'to', string>>({
        from: app.transitConfig.fromStop?.name || '',
        to: app.transitConfig.toStop?.name || ''
    });
    let stopResults = $state<Record<'from' | 'to', any[]>>({ from: [], to: [] });
    let searchingStop = $state<Record<'from' | 'to', boolean>>({ from: false, to: false });
    let stopSearchTimers: Record<'from' | 'to', ReturnType<typeof setTimeout> | null> = { from: null, to: null };
    let syncedTransitKey = `${app.centralUser?.id || ''}|${app.transitConfig.fromStop?.id || ''}|${app.transitConfig.toStop?.id || ''}`;

    $effect(() => {
        const key = `${app.centralUser?.id || ''}|${app.transitConfig.fromStop?.id || ''}|${app.transitConfig.toStop?.id || ''}`;
        if (key !== syncedTransitKey) {
            syncedTransitKey = key;
            stopQueries = {
                from: app.transitConfig.fromStop?.name || '',
                to: app.transitConfig.toStop?.name || ''
            };
            stopResults = { from: [], to: [] };
        }
    });

    let wasTransitOpen = false;
    $effect(() => {
        const isOpen = app.activeTab === 'menu' && app.menuView === 'transit';
        const stopPair = hasStops;
        if (isOpen && !wasTransitOpen && stopPair) {
            wasTransitOpen = true;
            untrack(() => {
                app.tickTransitClock(false);
                void app.fetchTransitConnections();
            });
        } else if (!isOpen) {
            wasTransitOpen = false;
        }
    });

    onDestroy(() => {
        if (stopSearchTimers.from) clearTimeout(stopSearchTimers.from);
        if (stopSearchTimers.to) clearTimeout(stopSearchTimers.to);
    });

    function searchTransitStops(kind: 'from' | 'to', q: string) {
        if (stopSearchTimers[kind]) clearTimeout(stopSearchTimers[kind]!);
        const clean = q.trim();
        if (clean.length < 2) {
            stopResults[kind] = [];
            return;
        }
        stopSearchTimers[kind] = setTimeout(async () => {
            const token = app.getSessionToken();
            if (!token) return;
            searchingStop[kind] = true;
            try {
                const res = await fetch(`${API_BASE}/api/transit/stops?q=${encodeURIComponent(clean)}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                const data = await res.json().catch(() => ({}));
                stopResults[kind] = Array.isArray(data.stops) ? data.stops : [];
            } catch {
                stopResults[kind] = [];
            } finally {
                searchingStop[kind] = false;
            }
        }, 240);
    }

    function selectTransitStop(kind: 'from' | 'to', stop: { id: string; name: string }) {
        haptic('tick');
        if (kind === 'from') app.transitConfig.fromStop = { id: stop.id, name: stop.name };
        else app.transitConfig.toStop = { id: stop.id, name: stop.name };
        stopQueries[kind] = stop.name;
        stopResults[kind] = [];
        if (app.transitConfig.fromStop && app.transitConfig.toStop) {
            app.transitConfig.enabled = true;
            app.saveSettings();
            void app.fetchTransitConnections(true);
        } else {
            app.saveSettings();
        }
    }

    function clearTransitStop(kind: 'from' | 'to') {
        haptic('tick');
        if (kind === 'from') app.transitConfig.fromStop = null;
        else app.transitConfig.toStop = null;
        stopQueries[kind] = '';
        stopResults[kind] = [];
        app.transitConfig.enabled = false;
        app.transitConnections = [];
        app.saveSettings();
    }

    function swapTransitStops() {
        haptic('tick');
        const oldFrom = app.transitConfig.fromStop;
        const oldTo = app.transitConfig.toStop;
        app.transitConfig.fromStop = oldTo;
        app.transitConfig.toStop = oldFrom;
        stopQueries = { from: oldTo?.name || '', to: oldFrom?.name || '' };
        stopResults = { from: [], to: [] };
        expandedConnIndex = null;
        app.saveSettings();
        if (app.transitConfig.fromStop && app.transitConfig.toStop) {
            void app.fetchTransitConnections(true);
        }
    }

    function applyTransitUpdate(refreshConnections = true) {
        expandedConnIndex = null;
        app.saveSettings();
        if (refreshConnections && hasStops) void app.fetchTransitConnections(true);
    }

    function stepMinuteSetting(key: 'morningBufferMinutes' | 'lunchMinutes', delta: number, max: number) {
        haptic('tick');
        app.transitConfig[key] = Math.max(0, Math.min(max, Number(app.transitConfig[key] || 0) + delta));
        applyTransitUpdate(true);
    }

    function applyMondayEndToAll() {
        haptic('tick');
        const mon = app.transitConfig.customEndTimes['1'] || '13:30';
        for (const k of ['1', '2', '3', '4', '5']) app.transitConfig.customEndTimes[k] = mon;
        applyTransitUpdate(true);
    }

    const transitDayRows = [
        { key: '1', label: 'Pondělí', short: 'Po' },
        { key: '2', label: 'Úterý', short: 'Út' },
        { key: '3', label: 'Středa', short: 'St' },
        { key: '4', label: 'Čtvrtek', short: 'Čt' },
        { key: '5', label: 'Pátek', short: 'Pá' }
    ];

    const isMorning = $derived(app.transitMode === 'morning');
    const activeFromStop = $derived(isMorning ? app.transitConfig.toStop : app.transitConfig.fromStop);
    const activeToStop = $derived(isMorning ? app.transitConfig.fromStop : app.transitConfig.toStop);
    const visibleConnections = $derived(app.getUpcomingTransitConnections());

    const activeFilterTags = $derived.by(() => {
        const tags: string[] = [];
        if (app.transitConfig.maxTransfers === 0) tags.push('Přímý');
        else if (app.transitConfig.maxTransfers > 0) tags.push(`Max. ${app.transitConfig.maxTransfers} přest.`);
        if (app.transitConfig.transportModes === 'bus') tags.push('Autobus');
        else if (app.transitConfig.transportModes === 'train') tags.push('Vlak');
        else if (app.transitConfig.transportModes === 'mhd') tags.push('MHD');
        return tags;
    });

    const triggerKey = $derived.by(() => {
        const cfg = app.transitConfig;
        if (!cfg.fromStop?.id || !cfg.toStop?.id) return '';
        const target = app.computeTransitDepartureTarget(app.transitMode);
        return buildTransitTriggerKey(cfg, app.transitMode, target.iso);
    });

    $effect(() => {
        if (!triggerKey || subView !== 'connections') return;
        untrack(() => { void app.fetchTransitConnections(); });
    });

    let cardClass = $derived(app.lightMode ? 'bg-white rounded-2xl shadow-xs ring-1 ring-inset ring-slate-200/90' : 'surface-card rounded-2xl');
    let subTileClass = $derived(app.lightMode ? 'bg-slate-50 ring-1 ring-inset ring-slate-200/80' : 'bg-black/25 ring-1 ring-inset ring-white/[0.07]');
    let inputClass = $derived(
        app.lightMode
            ? 'bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white'
            : 'bg-black/25 border border-white/10 text-white placeholder:text-white/30 focus:border-sky-500'
    );
</script>

{#snippet stopSearchField(kind: 'from' | 'to', id: string, label: string, placeholder: string, dotColor: string)}
    <div class="relative {stopResults[kind].length > 0 ? 'z-20' : ''}">
        <span class="absolute -left-5 top-[34px] w-3 h-3 rounded-full {dotColor}"></span>
        <label for={id} class="block text-[11.5px] font-bold mb-1.5 {app.lightMode ? 'text-slate-600' : 'text-white/65'}">{label}</label>
        <div class="relative">
            <input
                {id}
                type="text"
                bind:value={stopQueries[kind]}
                oninput={(e) => searchTransitStops(kind, e.currentTarget.value)}
                {placeholder}
                class="w-full rounded-xl pl-3.5 pr-10 py-3 text-[13px] font-bold outline-none transition-colors {inputClass}"
            />
            {#if searchingStop[kind]}
                <span class="absolute right-3 top-1/2 -translate-y-1/2 {kind === 'from' ? 'text-sky-400' : 'text-emerald-400'}">
                    <svg class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"></path></svg>
                </span>
            {:else if stopQueries[kind]}
                <button
                    type="button"
                    aria-label="Vymazat {label.toLowerCase()}"
                    onclick={() => clearTransitStop(kind)}
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-xs {app.lightMode ? 'text-slate-400 hover:bg-slate-200' : 'text-white/40 hover:bg-white/10'}"
                >✕</button>
            {/if}

            {#if stopResults[kind].length > 0}
                <div class="absolute top-full left-0 right-0 mt-1.5 rounded-xl max-h-56 overflow-y-auto z-50 p-1.5 shadow-2xl border {app.lightMode ? 'bg-white border-slate-200' : 'bg-[#18181d] border-white/12'}">
                    {#each stopResults[kind] as stop (stop.id)}
                        <button
                            type="button"
                            onclick={() => selectTransitStop(kind, stop)}
                            class="w-full text-left px-3 py-2.5 rounded-lg flex flex-col gap-0.5 transition-colors {app.lightMode ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'}"
                        >
                            <div class="flex items-center justify-between gap-2 w-full">
                                <span class="text-[13px] font-bold truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">{stop.name}</span>
                                {#if stop.country}
                                    <span class="shrink-0 text-[9.5px] font-black px-1.5 py-0.5 rounded {stop.country === 'SK' ? 'bg-sky-500/15 text-sky-400' : (app.lightMode ? 'bg-slate-100 text-slate-500' : 'bg-white/10 text-white/50')}">{stop.country}</span>
                                {/if}
                            </div>
                            {#if stop.area}
                                <span class="text-[10.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/45'}">{stop.area}</span>
                            {/if}
                        </button>
                    {/each}
                </div>
            {/if}
        </div>
    </div>
{/snippet}

{#snippet optionPills(options: Array<{ value: any; label: string }>, current: any, onSelect: (val: any) => void, gridClass: string, btnSize = 'btn-xs')}
    <div class={gridClass}>
        {#each options as opt (opt.value)}
            <button
                type="button"
                onclick={() => { haptic('tick'); onSelect(opt.value); }}
                class="btn {btnSize} {current === opt.value ? 'btn-soft-sky' : 'btn-secondary'}"
            >
                {opt.label}
            </button>
        {/each}
    </div>
{/snippet}

<div class="space-y-4 pb-24 mt-2" in:waapiFade>
    <div class="flex items-center justify-between gap-3 px-1">
        <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 icon-squircle mu-icon shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>
            </div>
            <div class="min-w-0">
                <h2 class="text-base sm:text-lg font-black truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">Spoje ze školy</h2>
                <p class="text-[11px] font-semibold truncate {app.lightMode ? 'text-slate-500' : 'text-white/45'}">Autobusy, vlaky a MHD v ČR i SK</p>
            </div>
        </div>

        <div class="seg-group shrink-0">
            <button
                type="button"
                onclick={() => { haptic('tick'); subView = 'connections'; if (hasStops) void app.fetchTransitConnections(); }}
                class="seg-btn px-3 min-h-[1.875rem] py-1 {subView === 'connections' ? 'is-active' : ''}"
            >Odjezdy</button>
            <button
                type="button"
                onclick={() => { haptic('tick'); subView = 'settings'; }}
                class="seg-btn px-3 min-h-[1.875rem] py-1 {subView === 'settings' ? 'is-active' : ''}"
            >Nastavení</button>
        </div>
    </div>

    {#if subView === 'connections'}
        <div class="space-y-3" in:waapiSlideIn={{ direction: -1 }}>
            {#if !hasStops}
                <div class="{cardClass} p-6 text-center space-y-4">
                    <div class="w-14 h-14 mx-auto icon-squircle bg-sky-500/15 text-sky-400 ring-1 ring-inset ring-sky-500/25 flex items-center justify-center">
                        <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
                    </div>
                    <div class="space-y-1">
                        <h3 class="text-base font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Nastav si zastávky</h3>
                        <p class="text-[12.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/55'} max-w-xs mx-auto">Vyber zastávku u školy a doma a aplikace ti automaticky pohlídá další spoje podle rozvrhu.</p>
                    </div>
                    <button type="button" onclick={() => { haptic('tick'); subView = 'settings'; }} class="btn btn-primary w-full sm:w-auto px-5">Nastavit spoje</button>
                </div>
            {:else}
                <div class="{cardClass} p-3.5 sm:p-4 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <div class="min-w-0 flex-1">
                            <span class="text-[10.5px] font-bold uppercase tracking-wider {app.lightMode ? 'text-slate-400' : 'text-white/40'} block">{isMorning ? 'Směr do školy' : 'Směr domů'}</span>
                            <p class="text-[13px] font-black leading-snug break-words {app.lightMode ? 'text-slate-900' : 'text-white'}">{shortStop(activeFromStop?.name || '')} → {shortStop(activeToStop?.name || '')}</p>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" title="Prohodit zastávky" aria-label="Prohodit zastávky" onclick={swapTransitStops} class="btn btn-secondary btn-icon font-black text-sm">⇄</button>
                            <button type="button" aria-label="Aktualizovat spoje" onclick={() => { haptic('tick'); expandedConnIndex = null; void app.fetchTransitConnections(true); }} class="btn btn-soft-sky btn-icon">
                                <svg class={app.transitLoading ? 'animate-spin' : ''} xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                            </button>
                        </div>
                    </div>

                    <div class="seg-group">
                        {#each [
                            ...(app.transitConfig.morningEnabled ? [{ id: 'morning' as const, label: 'Do školy' }] : []),
                            { id: 'after_school' as const, label: 'Po škole' },
                            { id: 'now' as const, label: 'Teď' }
                        ] as tab (tab.id)}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); expandedConnIndex = null; app.transitModeManual = true; app.transitMode = tab.id; }}
                                class="seg-btn {app.transitMode === tab.id ? 'is-active' : ''}"
                            >{tab.label}</button>
                        {/each}
                    </div>

                    {#if app.transitContextLabel || activeFilterTags.length > 0}
                        <div class="flex items-center justify-between gap-2 flex-wrap px-0.5">
                            {#if app.transitContextLabel}
                                <span class="text-[11.5px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/55'}">{app.transitContextLabel}</span>
                            {/if}
                            {#if activeFilterTags.length > 0}
                                <div class="flex items-center gap-1 flex-wrap">
                                    {#each activeFilterTags as tag}
                                        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold {app.lightMode ? 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200' : 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-500/25'}">{tag}</span>
                                    {/each}
                                </div>
                            {/if}
                        </div>
                    {/if}
                </div>

                {#if app.transitLoading && visibleConnections.length === 0}
                    <div class="space-y-2.5">
                        {#each Array(3) as _}
                            <div class="{cardClass} p-4 space-y-2.5">
                                <div class="flex justify-between items-center"><div class="h-4 w-32 rounded-full skeleton border-0"></div><div class="h-3.5 w-16 rounded-full skeleton border-0"></div></div>
                                <div class="h-3 w-3/4 rounded-full skeleton border-0 opacity-60"></div>
                            </div>
                        {/each}
                    </div>
                {:else if visibleConnections.length > 0}
                    <div class="space-y-2.5">
                        {#each visibleConnections as conn, i (`${conn.firstBoardTime || conn.startTime || ''}|${conn.endTime || ''}|${i}`)}
                            {@const transitLegs = (conn.legs || []).filter((l: any) => !l.isWalk)}
                            {@const allLegs = conn.legs || []}
                            {@const isExpanded = expandedConnIndex === i}
                            {@const countdown = getCountdownInfo(conn.firstBoardTime || conn.startTime, app.transitNowMs)}
                            <div class="{cardClass} overflow-hidden transition-colors {isExpanded ? (app.lightMode ? 'ring-sky-500/40' : 'ring-sky-400/40') : ''}">
                                <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onclick={() => { haptic('tick'); expandedConnIndex = isExpanded ? null : i; }}
                                    class="w-full p-3.5 sm:p-4 text-left space-y-2 transition-colors {app.lightMode ? 'hover:bg-black/[0.02]' : 'hover:bg-white/[0.02]'}"
                                >
                                    <div class="flex items-center justify-between gap-2">
                                        <div class="flex items-center gap-2 flex-wrap">
                                            <span class="text-[15px] font-black tracking-tight {app.lightMode ? 'text-slate-900' : 'text-white'}">{formatTime(conn.firstBoardTime || conn.startTime)} → {formatTime(conn.endTime)}</span>
                                            <span class="text-[11.5px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{conn.durationMin} min{conn.transfers > 0 ? ` · ${conn.transfers} přest.` : ' · přímý'}</span>
                                        </div>
                                        <div class="flex items-center gap-1.5 shrink-0">
                                            <span class="text-[12px] font-bold {countdown.departed ? (app.lightMode ? 'text-slate-400' : 'text-white/40') : (app.lightMode ? 'text-emerald-600' : 'text-emerald-400')}">{countdown.text}</span>
                                            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="transition-transform duration-150 {app.lightMode ? 'text-slate-400' : 'text-white/40'} {isExpanded ? 'rotate-180' : ''}"><polyline points="6 9 12 15 18 9" /></svg>
                                        </div>
                                    </div>

                                    <div class="space-y-1.5 pt-0.5">
                                        {#each transitLegs as leg}
                                            <div class="flex items-start justify-between gap-2 text-[12px]">
                                                <div class="flex items-start gap-2 min-w-0 flex-1">
                                                    <span class="px-2 py-0.5 rounded-md text-[10.5px] font-black shrink-0 mt-0.5 {app.lightMode ? 'bg-sky-500/15 text-sky-700' : 'bg-sky-500/20 text-sky-300'}">{leg.line}</span>
                                                    <span class="font-semibold leading-snug break-words {app.lightMode ? 'text-slate-700' : 'text-white/85'}">{shortStop(leg.from)} → {shortStop(leg.to)}</span>
                                                </div>
                                                <span class="shrink-0 font-mono text-[11px] pt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                                    {formatTime(leg.startTime)}–{formatTime(leg.endTime)}{#if leg.delayMin > 0}<span class="text-amber-400 font-sans font-bold ml-1">+{leg.delayMin}m</span>{/if}
                                                </span>
                                            </div>
                                        {/each}
                                    </div>
                                </button>

                                {#if isExpanded}
                                    <div class="px-3.5 sm:px-4 pb-4 pt-2.5 border-t {app.lightMode ? 'border-slate-100 bg-slate-50/70' : 'border-white/[0.06] bg-white/[0.02]'} space-y-2.5">
                                        {#each allLegs as leg}
                                            {#if leg.isWalk}
                                                <div class="flex items-start gap-2.5 text-[11.5px] px-2.5 py-2 rounded-xl {app.lightMode ? 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200/80' : 'bg-white/[0.04] text-white/65'}">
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
                                                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold {app.lightMode ? 'bg-black/5 text-slate-600' : 'bg-white/10 text-white/75'}">St. {leg.track}</span>
                                                                {/if}
                                                                {#if leg.delayMin > 0}
                                                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/15 text-amber-400">+{leg.delayMin} min</span>
                                                                {/if}
                                                            </div>
                                                            <p class="text-[12.5px] font-bold leading-snug break-words {app.lightMode ? 'text-slate-900' : 'text-white'}">{shortStop(leg.from)}</p>
                                                        </div>
                                                    </div>

                                                    <div class="flex items-center gap-1.5 flex-wrap text-[11px] {app.lightMode ? 'text-slate-600' : 'text-white/60'}">
                                                        <span class="px-1.5 py-0.5 rounded text-[10px] font-black {app.lightMode ? 'bg-sky-500/15 text-sky-700' : 'bg-sky-500/20 text-sky-300'}">{leg.line}</span>
                                                        {#if leg.headsign}<span class="font-semibold break-words">Směr {leg.headsign}</span><span class="opacity-50">·</span>{/if}
                                                        <span>{legDurationMin(leg.startTime, leg.endTime)} min</span>
                                                        {#if stops.length > 0}<span class="opacity-50">·</span><span>{stops.length + 1} zast.</span>{/if}
                                                        {#if leg.agencyName}<span class="opacity-50">·</span><span class="break-words">{leg.agencyName}</span>{/if}
                                                    </div>

                                                    {#if stops.length > 0}
                                                        <div class="space-y-1.5 py-0.5">
                                                            {#each stops as stop}
                                                                <div class="relative flex items-start gap-2 text-[11.5px]">
                                                                    <span class="absolute -left-[13px] top-1.5 w-1.5 h-1.5 rounded-full bg-sky-400/75"></span>
                                                                    <span class="font-mono text-[11px] shrink-0 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{formatTime(stop.time)}</span>
                                                                    <span class="leading-snug break-words {app.lightMode ? 'text-slate-700' : 'text-white/80'}">{shortStop(stop.name)}</span>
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
                                                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold {app.lightMode ? 'bg-black/5 text-slate-600' : 'bg-white/10 text-white/75'}">St. {leg.toTrack}</span>
                                                                {/if}
                                                            </div>
                                                            <p class="text-[12.5px] font-bold leading-snug break-words {app.lightMode ? 'text-slate-900' : 'text-white'}">{shortStop(leg.to)}</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            {/if}
                                        {/each}
                                    </div>
                                {/if}
                            </div>
                        {/each}
                    </div>
                {:else}
                    <div class="{cardClass} p-6 text-center space-y-3">
                        <p class="text-[13px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/60'}">{app.transitError || 'V zvoleném čase a filtrech nebyly nalezeny žádné spoje.'}</p>
                        <button type="button" onclick={() => { haptic('tick'); subView = 'settings'; }} class="btn btn-secondary btn-sm">Upravit filtry nebo čas</button>
                    </div>
                {/if}

                <div class="flex items-center justify-between gap-2 pt-1">
                    <button type="button" onclick={() => { haptic('tick'); subView = 'settings'; }} class="btn btn-secondary btn-sm">Upravit nastavení spojů</button>
                    {#if app.transitIdosUrl}
                        <button type="button" data-native-click aria-label="Zobrazit na webu" title="Zobrazit na webu" onclick={() => app.openExternalUrl(app.transitIdosUrl)} class="btn btn-soft-sky btn-sm px-2.5">
                            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                        </button>
                    {/if}
                </div>
            {/if}
        </div>
    {:else}
        <div class="space-y-4" in:waapiSlideIn={{ direction: 1 }}>
            {#if !app.transitConfig.enabled}
                <div class="{cardClass} px-4 py-3 flex items-center justify-between gap-3">
                    <p class="text-[12px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/65'}">Widget spojů na Přehledu je vypnutý</p>
                    <button type="button" onclick={() => { haptic('tick'); app.openSettingsSection('widgets'); }} class="btn btn-xs btn-soft-sky shrink-0">Správa widgetů</button>
                </div>
            {/if}

            <div class="{cardClass} p-4 space-y-3.5 relative {stopResults.from.length > 0 || stopResults.to.length > 0 ? 'z-30' : ''}">
                <div class="flex items-center justify-between gap-2">
                    <div>
                        <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Trasa a zastávky</h3>
                        <p class="text-[11px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Vyber nástupní zastávku u školy a doma</p>
                    </div>
                    <button type="button" onclick={swapTransitStops} class="btn btn-secondary btn-xs">⇄ Prohodit</button>
                </div>

                <div class="relative pl-5 space-y-3">
                    <div class="absolute left-[7px] top-8 bottom-8 w-0.5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/15'}"></div>
                    {@render stopSearchField('from', 'transit-school-stop', 'Zastávka u školy', 'Např. Praha, Florenc nebo Olomouc, hl. n.', `bg-sky-500 ring-4 ${app.lightMode ? 'ring-sky-500/15' : 'ring-sky-500/20'}`)}
                    {@render stopSearchField('to', 'transit-home-stop', 'Zastávka doma', 'Např. Praha, Hlavní nádraží', `bg-emerald-500 ring-4 ${app.lightMode ? 'ring-emerald-500/15' : 'ring-emerald-500/20'}`)}
                </div>
            </div>

            <div class="{cardClass} p-4 space-y-3">
                <div>
                    <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Výchozí chování na Přehledu</h3>
                    <p class="text-[11px] font-medium mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Které spoje se mají ukazovat automaticky po otevření aplikace</p>
                </div>
                {@render optionPills(
                    [{ value: 'auto', label: 'Automaticky' }, { value: 'morning', label: 'Do školy' }, { value: 'after_school', label: 'Po škole' }, { value: 'now', label: 'Odjezdy teď' }],
                    app.transitConfig.defaultMode,
                    (v) => { app.transitConfig.defaultMode = v; app.transitModeManual = false; app.syncAutoTransitMode(); applyTransitUpdate(true); },
                    'grid grid-cols-2 sm:grid-cols-4 gap-1.5',
                    'btn-sm'
                )}
                {#if app.transitConfig.defaultMode === 'auto' && app.transitConfig.morningEnabled}
                    <div class="{subTileClass} rounded-xl p-3 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11.5px] font-bold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">Přepnout na zítřek (po konci školy)</span>
                            <span class="text-[11.5px] font-black text-sky-400">+{app.transitConfig.eveningSwitchMinutes} min</span>
                        </div>
                        {@render optionPills(
                            [30, 60, 90, 120].map((v) => ({ value: v, label: `+${v}m` })),
                            app.transitConfig.eveningSwitchMinutes,
                            (v) => { app.transitConfig.eveningSwitchMinutes = v; app.transitModeManual = false; app.syncAutoTransitMode(); applyTransitUpdate(true); },
                            'grid grid-cols-4 gap-1.5'
                        )}
                    </div>
                {/if}
            </div>

            <div class="{cardClass} p-4 space-y-3.5">
                <div class="flex items-center justify-between gap-3">
                    <div class="pr-2">
                        <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Ranní spoje do školy</h3>
                        <p class="text-[11px] font-medium mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Hledá příjezd před začátkem 1. hodiny (doma → u školy)</p>
                    </div>
                    <button
                        type="button"
                        aria-label="Přepnout ranní spoj do školy"
                        onclick={() => {
                            haptic('tick');
                            app.transitConfig.morningEnabled = !app.transitConfig.morningEnabled;
                            app.transitModeManual = false;
                            app.syncAutoTransitMode();
                            applyTransitUpdate(true);
                        }}
                        class="toggle-switch toggle-switch-sm {app.transitConfig.morningEnabled ? 'is-on' : ''}"
                    ><div class="toggle-thumb"></div></button>
                </div>

                {#if app.transitConfig.morningEnabled}
                    <div class="{subTileClass} rounded-xl p-3 space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <div>
                                <p class="text-[12px] font-bold {app.lightMode ? 'text-slate-800' : 'text-white/85'}">Rezerva před 1. hodinou</p>
                                <p class="text-[10.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/45'}">Kolik minut před zvoněním chceš dorazit</p>
                            </div>
                            <div class="flex items-center gap-1 shrink-0">
                                <button type="button" onclick={() => stepMinuteSetting('morningBufferMinutes', -5, 90)} class="btn btn-secondary btn-xs w-8 min-w-0 px-0 text-sm font-black">−</button>
                                <span class="w-12 text-center text-[12.5px] font-black text-sky-400">{app.transitConfig.morningBufferMinutes}m</span>
                                <button type="button" onclick={() => stepMinuteSetting('morningBufferMinutes', 5, 90)} class="btn btn-secondary btn-xs w-8 min-w-0 px-0 text-sm font-black">+</button>
                            </div>
                        </div>
                        {@render optionPills(
                            [5, 10, 15, 20, 30].map((v) => ({ value: v, label: `${v} min` })),
                            app.transitConfig.morningBufferMinutes,
                            (v) => { app.transitConfig.morningBufferMinutes = v; applyTransitUpdate(true); },
                            'grid grid-cols-5 gap-1.5'
                        )}
                    </div>

                    <div class="{subTileClass} rounded-xl p-3 space-y-2">
                        <div class="flex items-center justify-between gap-3">
                            <div>
                                <p class="text-[12px] font-bold {app.lightMode ? 'text-slate-800' : 'text-white/85'}">Záložní začátek</p>
                                <p class="text-[10.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/45'}">Když v rozvrhu není načtena 1. hodina</p>
                            </div>
                            <input type="time" bind:value={app.transitConfig.morningFallbackTime} onchange={() => applyTransitUpdate(true)} class="px-3 py-2 rounded-xl text-[13px] font-black outline-none {inputClass}" />
                        </div>
                        {@render optionPills(
                            ['07:30', '08:00', '08:55'].map((v) => ({ value: v, label: v })),
                            app.transitConfig.morningFallbackTime,
                            (v) => { app.transitConfig.morningFallbackTime = v; applyTransitUpdate(true); },
                            'grid grid-cols-3 gap-1.5'
                        )}
                    </div>
                {/if}
            </div>

            <div class="{cardClass} p-4 space-y-3.5">
                <div class="flex items-center justify-between gap-3">
                    <div class="pr-2">
                        <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Brát konec vyučování z rozvrhu</h3>
                        <p class="text-[11px] font-medium mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Automaticky podle poslední hodiny, jinak pevné časy níže</p>
                    </div>
                    <button
                        type="button"
                        aria-label="Přepnout automatický konec z rozvrhu"
                        onclick={() => { haptic('tick'); app.transitConfig.useTimetableEnd = !app.transitConfig.useTimetableEnd; applyTransitUpdate(true); }}
                        class="toggle-switch toggle-switch-sm {app.transitConfig.useTimetableEnd ? 'is-on' : ''}"
                    ><div class="toggle-thumb"></div></button>
                </div>

                <div class="{subTileClass} rounded-xl p-3 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <p class="text-[12px] font-bold {app.lightMode ? 'text-slate-800' : 'text-white/85'}">Čas na oběd a přesun</p>
                            <p class="text-[10.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/45'}">Přičte se po poslední hodině</p>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick={() => stepMinuteSetting('lunchMinutes', -5, 180)} class="btn btn-secondary btn-xs w-8 min-w-0 px-0 text-sm font-black">−</button>
                            <span class="w-12 text-center text-[12.5px] font-black text-sky-400">{app.transitConfig.lunchMinutes}m</span>
                            <button type="button" onclick={() => stepMinuteSetting('lunchMinutes', 5, 180)} class="btn btn-secondary btn-xs w-8 min-w-0 px-0 text-sm font-black">+</button>
                        </div>
                    </div>
                    {@render optionPills(
                        [0, 10, 20, 25, 30, 45].map((v) => ({ value: v, label: v === 0 ? 'Bez oběda' : `${v}m` })),
                        app.transitConfig.lunchMinutes,
                        (v) => { app.transitConfig.lunchMinutes = v; applyTransitUpdate(true); },
                        'grid grid-cols-3 sm:grid-cols-6 gap-1.5'
                    )}
                </div>

                <div class="{subTileClass} rounded-xl p-3 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div class="pr-2">
                            <p class="text-[12px] font-bold {app.lightMode ? 'text-slate-800' : 'text-white/90'}">Oběd před odpoledkou (automaticky)</p>
                            <p class="text-[10.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/45'}">Když máš v rozvrhu obědovou pauzu před odpoledními hodinami (≥ 30 min), nepřičte se po škole čas na oběd.</p>
                        </div>
                        <button
                            type="button"
                            aria-label="Přepnout oběd před odpoledkou"
                            onclick={() => { haptic('tick'); app.transitConfig.skipLunchOnAfternoon = !app.transitConfig.skipLunchOnAfternoon; applyTransitUpdate(true); }}
                            class="toggle-switch toggle-switch-sm {app.transitConfig.skipLunchOnAfternoon ? 'is-on' : ''}"
                        ><div class="toggle-thumb"></div></button>
                    </div>

                    <div class="space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/65'}">Přesun na zastávku (když nejíš po škole)</span>
                            <span class="text-[11px] font-black text-sky-400">{app.transitConfig.afternoonBufferMinutes} min</span>
                        </div>
                        {@render optionPills(
                            [0, 5, 10, 15].map((v) => ({ value: v, label: `${v} min` })),
                            app.transitConfig.afternoonBufferMinutes,
                            (v) => { app.transitConfig.afternoonBufferMinutes = v; applyTransitUpdate(true); },
                            'grid grid-cols-4 gap-1.5'
                        )}
                    </div>

                    <div class="space-y-1.5">
                        <span class="block text-[11px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/65'}">Dny bez oběda po škole</span>
                        <div class="grid grid-cols-5 gap-1.5">
                            {#each transitDayRows as d (d.key)}
                                {@const active = (app.transitConfig.noLunchDays || []).includes(d.key)}
                                <button
                                    type="button"
                                    onclick={() => {
                                        haptic('tick');
                                        const cur = app.transitConfig.noLunchDays || [];
                                        app.transitConfig.noLunchDays = cur.includes(d.key) ? cur.filter((x) => x !== d.key) : [...cur, d.key];
                                        applyTransitUpdate(true);
                                    }}
                                    class="btn btn-xs {active ? 'btn-soft-sky' : 'btn-secondary'}"
                                >{d.short}</button>
                            {/each}
                        </div>
                    </div>
                </div>

                <div class="space-y-2 pt-0.5">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[11.5px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/65'}">
                            {app.transitConfig.useTimetableEnd ? 'Záložní časy konce (bez rozvrhu)' : 'Konec školy podle dne'}
                        </span>
                        <button type="button" onclick={applyMondayEndToAll} class="text-[11px] font-bold text-sky-400 hover:underline">Použít Po na vše</button>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {#each transitDayRows as d (d.key)}
                            <div class="{subTileClass} rounded-xl px-3.5 py-2 flex items-center justify-between gap-3">
                                <span class="text-[12.5px] font-bold {app.lightMode ? 'text-slate-700' : 'text-white/85'}">{d.label}</span>
                                <input type="time" bind:value={app.transitConfig.customEndTimes[d.key]} onchange={() => applyTransitUpdate(true)} class="px-2.5 py-1.5 rounded-lg text-[13px] font-black outline-none {inputClass}" />
                            </div>
                        {/each}
                    </div>
                </div>
            </div>

            <div class="{cardClass} p-4 space-y-3.5">
                <div>
                    <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Filtry a zobrazení spojů</h3>
                    <p class="text-[11px] font-medium mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Přizpůsob si přestupy, dopravní prostředky a počet výsledků</p>
                </div>

                <div class="space-y-2">
                    <span class="block text-[11.5px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/65'}">Maximální počet přestupů</span>
                    {@render optionPills(
                        [{ value: -1, label: 'Libovolně' }, { value: 0, label: 'Jen přímé' }, { value: 1, label: 'Max. 1' }, { value: 2, label: 'Max. 2' }],
                        app.transitConfig.maxTransfers,
                        (v) => { app.transitConfig.maxTransfers = v; applyTransitUpdate(true); },
                        'grid grid-cols-2 sm:grid-cols-4 gap-1.5',
                        'btn-sm'
                    )}
                </div>

                <div class="space-y-2">
                    <span class="block text-[11.5px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/65'}">Typ dopravy</span>
                    {@render optionPills(
                        [{ value: 'all', label: 'Vše' }, { value: 'bus', label: 'Autobus' }, { value: 'train', label: 'Vlak' }, { value: 'mhd', label: 'MHD' }],
                        app.transitConfig.transportModes,
                        (v) => { app.transitConfig.transportModes = v; applyTransitUpdate(true); },
                        'grid grid-cols-2 sm:grid-cols-4 gap-1.5',
                        'btn-sm'
                    )}
                </div>

                <div class="flex items-center justify-between gap-3 pt-1">
                    <span class="text-[12px] font-bold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">Počet zobrazených spojů</span>
                    <div class="flex items-center gap-1.5">
                        {#each [3, 4, 6, 8] as cnt}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); app.transitConfig.maxResults = cnt; applyTransitUpdate(true); }}
                                class="btn btn-xs w-9 min-w-0 px-0 {app.transitConfig.maxResults === cnt ? 'btn-soft-sky' : 'btn-secondary'}"
                            >{cnt}</button>
                        {/each}
                    </div>
                </div>
            </div>

            {#if hasStops}
                <button type="button" onclick={() => { haptic('tick'); subView = 'connections'; void app.fetchTransitConnections(true); }} class="btn btn-primary btn-lg w-full">
                    Zobrazit odjezdy spojů →
                </button>
            {/if}
        </div>
    {/if}
</div>
