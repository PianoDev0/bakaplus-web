<script lang="ts">
    import { onMount } from 'svelte';
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { haptic } from '$lib/animationEngine';
    import { longPress } from '$lib/longPress';

    let dismissVerifyBanner = $state(false);

    function parseMinutes(tStr: string): number | null {
        if (!tStr) return null;
        const m = String(tStr).trim().match(/^(\d{1,2}):(\d{2})/);
        if (!m) return null;
        return Number(m[1]) * 60 + Number(m[2]);
    }

    function formatBusTime(iso?: string): string {
        if (!iso) return '--:--';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '--:--';
        return d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    }

    const isTransitActive = $derived(
        !app.isGuest && Boolean(app.transitConfig.enabled && app.transitConfig.fromStop && app.transitConfig.toStop)
    );
    const nextBus = $derived(app.getUpcomingTransitConnections()[0] || null);
    let showAvgWidget = $derived(app.dashboardWidgets.average);
    let showHwWidget = $derived(app.dashboardWidgets.homeworks);
    let showPermanentBtn = $derived(app.dashboardWidgets.permanentTimetableBtn);
    let showDownloadBtn = $derived(app.dashboardWidgets.downloadTimetableBtn);
    let visibleStatCount = $derived((showAvgWidget ? 1 : 0) + (showHwWidget ? 1 : 0) + (isTransitActive ? 1 : 0));
    let visibleBtnCount = $derived((showPermanentBtn ? 1 : 0) + (showDownloadBtn ? 1 : 0));
    let showStatsColumn = $derived(visibleStatCount > 0 || visibleBtnCount > 0);

    const showTimetableSkeleton = $derived(
        app.loadingTimetable || (app.loading && (!app.data || !app.displayDays || app.displayDays.length === 0))
    );

    let nowMs = $state(Date.now());
    let slotHeight = $state(0);
    let winHeight = $state(0);
    const nowDate = $derived(new Date(nowMs));
    const todayKey = $derived(app.getLocalDateString(nowDate));
    const nowMinutes = $derived(nowDate.getHours() * 60 + nowDate.getMinutes() + nowDate.getSeconds() / 60);

    $effect(() => {
        if (app.pendingTab === 'dashboard') {
            nowMs = Date.now();
        }
    });

    onMount(() => {
        const syncClock = () => {
            if (app.pendingTab !== 'dashboard') return;
            nowMs = Date.now();
        };
        const onVis = () => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                syncClock();
            }
        };
        syncClock();
        const timer = setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                syncClock();
            }
        }, 15000);
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('focus', syncClock);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('focus', syncClock);
        };
    });

    function formatPeriodLabel(raw: string): string {
        const s = String(raw || '').trim();
        if (!s) return '';
        return /^\d+$/.test(s) ? `${s}.` : s;
    }

    function formatShortClock(tStr: string): string {
        const s = String(tStr || '').trim().slice(0, 5);
        return s.replace(/^0(\d:)/, '$1');
    }

    function getGroupColKey(group: any[], idx: number): string {
        const h = group?.[0];
        if (!h) return `i:${idx}`;
        const bt = String(h.beginTime || '').trim().slice(0, 5);
        if (bt) return `t:${bt}`;
        const rawCap = String(h.caption ?? '').trim();
        if (rawCap) return `c:${rawCap}`;
        return `i:${idx}`;
    }

    type TimetableColumn = {
        key: string;
        label: string;
        beginTime: string;
        endTime: string;
        startMin: number | null;
        endMin: number | null;
        sortOrder: number;
    };

    const timetableGrid = $derived.by(() => {
        const days = app.displayDays || [];
        const colMap = new Map<string, TimetableColumn>();

        for (const day of days) {
            if (day.isHoliday || !Array.isArray(day.groupedHours)) continue;
            day.groupedHours.forEach((group: any[], idx: number) => {
                const h = group?.[0];
                if (!h) return;
                const bt = String(h.beginTime || '').trim().slice(0, 5);
                const et = String(h.endTime || '').trim().slice(0, 5);
                const startMin = parseMinutes(bt);
                const endMin = parseMinutes(et);
                const key = getGroupColKey(group, idx);
                const rawCap = String(h.caption ?? '').trim();
                const fallbackCap = rawCap || (h.hour != null ? String(h.hour) : String(idx));
                const existing = colMap.get(key);
                if (existing) {
                    if (!h.isEmpty && rawCap) existing.label = formatPeriodLabel(rawCap);
                    if (!existing.endTime && et) {
                        existing.endTime = et;
                        existing.endMin = endMin;
                    }
                } else {
                    colMap.set(key, {
                        key,
                        label: formatPeriodLabel(fallbackCap),
                        beginTime: bt,
                        endTime: et,
                        startMin,
                        endMin,
                        sortOrder: startMin ?? 10000 + idx
                    });
                }
            });
        }

        const columns = Array.from(colMap.values()).sort((a, b) => a.sortOrder - b.sortOrder);
        const colIndexMap = new Map(columns.map((c, idx) => [c.key, idx]));
        const rows = days.map((day: any) => {
            if (day.isHoliday || !Array.isArray(day.groupedHours) || day.groupedHours.length === 0) {
                return { day, cells: [] as (any[] | null)[] };
            }
            const cells: (any[] | null)[] = Array(columns.length).fill(null);
            day.groupedHours.forEach((group: any[], idx: number) => {
                const colIdx = colIndexMap.get(getGroupColKey(group, idx));
                if (colIdx !== undefined) {
                    const col = columns[colIdx];
                    cells[colIdx] = group.map((hour: any) => ({
                        ...hour,
                        _startMin: parseMinutes(hour.beginTime),
                        _endMin: parseMinutes(hour.endTime),
                        _hasNotice: Boolean(hour.notice && hour.notice.trim() && hour.notice.trim() !== (hour.theme || '').trim()),
                        _hasCustomTime: Boolean(
                            hour.beginTime &&
                            col?.beginTime &&
                            (String(hour.beginTime).slice(0, 5) !== col.beginTime ||
                                (hour.endTime && col.endTime && String(hour.endTime).slice(0, 5) !== col.endTime))
                        )
                    }));
                }
            });
            return { day, cells };
        });

        return { columns, rows };
    });

    const skeletonColCount = $derived(timetableGrid.columns.length > 0 ? timetableGrid.columns.length : 7);
    const hasGrid = $derived(showTimetableSkeleton || (timetableGrid.columns.length > 0 && timetableGrid.rows.length > 0));
    const gridCols = $derived(showTimetableSkeleton ? skeletonColCount : timetableGrid.columns.length);
    const gridRows = $derived(showTimetableSkeleton ? 5 : timetableGrid.rows.length);

    const isShortLandscape = $derived(winHeight > 0 && winHeight <= 540);
    const daysRowCount = $derived(showTimetableSkeleton ? 5 : (app.displayDays?.length || 0));

    const colSizePx = $derived.by(() => {
        const rowsCount = showTimetableSkeleton ? 5 : (timetableGrid.rows.length || 5);
        const availH = isShortLandscape ? 370 : (slotHeight > 120 ? slotHeight - 12 : 0);
        if (availH > 120) {
            const byHeight = Math.floor((availH - 34 - rowsCount * 6) / rowsCount);
            return Math.max(48, Math.min(128, byHeight));
        }
        return 62;
    });

    const hasTodayRow = $derived(
        app.timetableType !== 'permanent' &&
            (app.displayDays || []).some((d: any) => Boolean(d?.date && d.date === todayKey))
    );

    const globalTimeline = $derived.by(() => {
        if (!hasTodayRow) return null;
        const cols = timetableGrid.columns;
        const count = cols.length;
        if (count === 0) return null;
        const gapPx = 6;
        const totalGapPx = Math.max(0, count - 1) * gapPx;
        const maxX = `calc(var(--tt-col) * ${count} + ${totalGapPx}px - 2px)`;

        for (let i = 0; i < count; i++) {
            const col = cols[i];
            if (col.startMin !== null && col.endMin !== null && col.endMin > col.startMin) {
                if (nowMinutes >= col.startMin && nowMinutes < col.endMin) {
                    const p = Math.max(0, Math.min(1, (nowMinutes - col.startMin) / (col.endMin - col.startMin)));
                    const leftCss = `clamp(2px, var(--tt-col) * ${(i + p).toFixed(5)} + ${(i * gapPx).toFixed(2)}px, ${maxX})`;
                    return { activeColIdx: i, leftCss };
                }
            }
            if (i < count - 1) {
                const next = cols[i + 1];
                if (col.endMin !== null && next.startMin !== null && next.startMin > col.endMin) {
                    if (nowMinutes >= col.endMin && nowMinutes < next.startMin) {
                        const b = Math.max(0, Math.min(1, (nowMinutes - col.endMin) / (next.startMin - col.endMin)));
                        const leftCss = `clamp(2px, var(--tt-col) * ${i + 1} + ${((i + b) * gapPx).toFixed(2)}px, ${maxX})`;
                        return { activeColIdx: -1, leftCss };
                    }
                }
            }
        }
        return null;
    });

    function openHourDetailFromDay(day: any, hour: any) {
        const dayValidHours = (day.groupedHours || [])
            .flatMap((g: any) => g)
            .filter((h: any) => h && !h.isEmpty)
            .map((h: any) => ({
                ...h,
                task: app.getTaskForHour(h, day.date),
                absence: app.getAbsenceForHour(h, day.date),
                dayDate: day.date
            }));
        app.currentDayHours = dayValidHours;
        app.selectedHourIndex = dayValidHours.findIndex(
            (x: any) => x.hour === hour.hour && x.subject === hour.subject && x.room === hour.room
        );
    }

    function openHourContextMenu(day: any, hour: any, hTask: any) {
        const subjTitle = hour.subjectName || app.getTileSubject(hour) || 'Hodina';
        const timeText = hour.beginTime && hour.endTime ? `${hour.beginTime}–${hour.endTime}` : '';
        const roomText = hour.room && !app.isHourCanceled(hour) ? `Učebna ${hour.room}` : '';
        const subtitle = [day.dayName, timeText, roomText, hour.teacher].filter(Boolean).join(' · ');

        const items: ContextMenuItem[] = [
            {
                label: 'Otevřít detail hodiny',
                icon: 'open',
                tone: 'primary',
                onSelect: () => openHourDetailFromDay(day, hour)
            },
            {
                label: 'Známky z předmětu',
                sublabel: subjTitle,
                icon: 'calc',
                onSelect: () => {
                    app.switchSubTab('marks', 'subjects', true);
                    const subjects = app.filteredSubjects || [];
                    const tileSub = String(app.getTileSubject(hour) || '').toLowerCase();
                    const fullSub = String(hour.subject || hour.subjectName || '').toLowerCase();
                    const match = subjects.find((s: any) => {
                        const sn = String(s.subjectName || '').toLowerCase();
                        return sn === fullSub || sn === tileSub || (fullSub && sn.includes(fullSub)) || (tileSub && sn.startsWith(tileSub));
                    });
                    if (match) {
                        app.expandedSubject = match.subjectName;
                    }
                    app.switchTab('marks');
                }
            },
            {
                label: 'Zkopírovat informace o hodině',
                icon: 'copy',
                onSelect: () => {
                    const info = [
                        subjTitle,
                        timeText ? `Čas: ${timeText}` : '',
                        hour.room ? `Místnost: ${hour.room}` : '',
                        hour.teacher ? `Učitel: ${hour.teacher}` : '',
                        hour.theme ? `Téma: ${hour.theme}` : ''
                    ]
                        .filter(Boolean)
                        .join('\n');
                    void app.copyToClipboard(info, 'Informace o hodině zkopírovány');
                }
            }
        ];

        if (hTask) {
            items.push({
                label: 'Přejít na domácí úkoly',
                sublabel: hTask.text || subjTitle,
                icon: 'check',
                tone: 'success',
                onSelect: () => {
                    app.switchSubTab('homeworks', 'pending', true);
                    app.switchTab('homeworks');
                }
            });
        }

        const hAbsence = app.getAbsenceForHour(hour, day.date);
        if (hAbsence) {
            const absMeta = app.getAbsenceBadgeMeta(hAbsence);
            if (app.canExcuse && (hAbsence.isUnsolved || hAbsence.isMissed) && day.date) {
                const hNum = parseInt(hAbsence.hourCaption || hour.caption || hour.hour, 10);
                items.push({
                    label: 'Omluvit hodinu',
                    sublabel: `${absMeta.label}${hAbsence.reason ? ` · ${hAbsence.reason}` : ''}`,
                    icon: 'check',
                    tone: 'danger',
                    onSelect: () => app.openExcuseForDate(day.date, isNaN(hNum) ? undefined : hNum, isNaN(hNum) ? undefined : hNum)
                });
            } else {
                items.push({
                    label: 'Zobrazit absenci',
                    sublabel: `${absMeta.label}${hAbsence.reason || hAbsence.notice ? ` · ${hAbsence.reason || hAbsence.notice}` : ''}`,
                    icon: 'open',
                    onSelect: () => app.switchTab('menu', 'absence')
                });
            }
        }

        app.openContextMenu({
            title: subjTitle,
            subtitle,
            items
        });
    }

    function openTransitContextMenu() {
        if (!isTransitActive) return;
        const items: ContextMenuItem[] = [];
        if (app.transitConfig.morningEnabled) {
            items.push({
                label: 'Ranní spoje do školy',
                icon: 'bus',
                tone: app.transitMode === 'morning' ? 'primary' : 'default',
                onSelect: () => {
                    app.transitModeManual = true;
                    app.transitMode = 'morning';
                    app.showTransitModal = true;
                    app.fetchTransitConnections();
                }
            });
        }
        items.push(
            {
                label: 'Spoje po škole',
                icon: 'bus',
                tone: app.transitMode === 'after_school' ? 'primary' : 'default',
                onSelect: () => {
                    app.transitModeManual = true;
                    app.transitMode = 'after_school';
                    app.showTransitModal = true;
                    app.fetchTransitConnections();
                }
            },
            {
                label: 'Odjezdy teď',
                icon: 'bus',
                tone: app.transitMode === 'now' ? 'primary' : 'default',
                onSelect: () => {
                    app.transitModeManual = true;
                    app.transitMode = 'now';
                    app.showTransitModal = true;
                    app.fetchTransitConnections();
                }
            },
            {
                label: 'Aktualizovat spoje',
                icon: 'refresh',
                onSelect: () => app.fetchTransitConnections(true)
            },
            {
                label: 'Nastavit zastávky',
                icon: 'settings',
                onSelect: () => app.openSettingsSection('transit')
            }
        );

        app.openContextMenu({
            title: 'Autobusy a spoje',
            subtitle: `${app.transitConfig.fromStop?.name || ''} ↔ ${app.transitConfig.toStop?.name || ''}`,
            items
        });
    }
</script>

<svelte:window bind:innerHeight={winHeight} />

<div class="dashboard-shell col-start-1 row-start-1 w-full h-full flex flex-col max-w-4xl lg:max-w-6xl 2xl:max-w-7xl mx-auto overflow-hidden z-10">
    <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.75rem);"></div>

    {#if !app.loading && app.centralUser && !app.centralUser.emailVerified && !dismissVerifyBanner}
        <div class="px-3 mb-2 shrink-0">
            <div class="max-w-4xl mx-auto rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 ring-1 ring-inset {app.lightMode ? 'bg-amber-50 text-amber-800 ring-amber-500/30' : 'bg-amber-500/10 text-amber-200 ring-amber-500/25'}">
                <div class="flex items-center gap-2 min-w-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="shrink-0 text-amber-500"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    <span class="text-[12px] font-semibold truncate">E-mail <strong class="font-bold">{app.centralUser.email}</strong> čeká na ověření.</span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button
                        onclick={() => { haptic('light'); app.switchTab('menu', 'settings'); }}
                        class="btn btn-xs btn-soft-amber"
                    >
                        Ověřit
                    </button>
                    <button
                        aria-label="Zavřít upozornění"
                        onclick={() => dismissVerifyBanner = true}
                        class="w-6 h-6 rounded-lg flex items-center justify-center opacity-60 hover:opacity-100 text-xs font-bold"
                    >✕</button>
                </div>
            </div>
        </div>
    {/if}

    {#if !app.loading && !app.hasLinkedSchoolAccount}
        <div class="px-3 flex-1 overflow-y-auto no-scrollbar pb-[calc(max(4.5rem,var(--sab)+3.65rem)+1rem)] md:pb-6">
            <div class="max-w-xl mx-auto py-3 space-y-4">
                <div class="surface-card rounded-2xl p-5 sm:p-6 ring-1 ring-inset {app.lightMode ? 'ring-slate-200/90' : 'ring-white/10'}">
                    <div class="flex items-start justify-between gap-3">
                        <div>
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold {app.lightMode ? 'bg-blue-50 text-blue-700 ring-blue-500/20' : 'bg-blue-500/15 text-blue-400 ring-blue-500/25'} ring-1 ring-inset mb-2.5">
                                Centrální účet Student+
                            </span>
                            <h2 class="text-xl sm:text-2xl font-black tracking-tight {app.lightMode ? 'text-slate-900' : 'text-white'}">
                                Vítej, {app.centralUser?.displayName || app.centralUser?.username || 'studente'}!
                            </h2>
                            <p class="text-[12.5px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/55'} mt-1">
                                {#if app.centralUser?.email}
                                    @{app.centralUser.username} · {app.centralUser.email}
                                {:else}
                                    Připoj si jednotlivé školní služby pod svůj účet Student+.
                                {/if}
                            </p>
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="surface-card rounded-2xl p-5 ring-1 ring-inset {app.lightMode ? 'ring-slate-200/90' : 'ring-white/10'} flex flex-col justify-between gap-4">
                        <div class="space-y-2">
                            <div class="w-10 h-10 icon-squircle {app.lightMode ? 'bg-blue-100 text-blue-700' : 'bg-blue-500/18 text-blue-300'} flex items-center justify-center">
                                <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z"/></svg>
                            </div>
                            <h3 class="text-[15px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Bakaláři / EduPage</h3>
                            <p class="text-[12px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/50'} leading-relaxed">
                                Rozvrh, známky, domácí úkoly, absence i zprávy Komens na jednom místě.
                            </p>
                        </div>
                        <button
                            onclick={() => { haptic('light'); app.showLinkBakalariModal = true; }}
                            class="btn btn-primary w-full"
                        >
                            + Připojit školní účet
                        </button>
                    </div>

                    {#if !app.isGuest}
                    <div class="surface-card rounded-2xl p-5 ring-1 ring-inset {app.lightMode ? 'ring-slate-200/90' : 'ring-white/10'} flex flex-col justify-between gap-4">
                        <div class="space-y-2">
                            <div class="flex items-center justify-between">
                                <div class="w-10 h-10 icon-squircle {app.lightMode ? 'bg-orange-100 text-orange-700' : 'bg-orange-500/18 text-orange-300'} flex items-center justify-center">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/></svg>
                                </div>
                                {#if app.hasAnyCanteen}
                                    <span class="px-2 py-0.5 rounded-md text-[10.5px] font-black bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25">
                                        {app.edupageCanteenAvailable && !app.isStravaLinked ? 'EduPage' : 'Připojeno'}
                                    </span>
                                {/if}
                            </div>
                            <h3 class="text-[15px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">{app.edupageCanteenAvailable && !app.isStravaLinked ? 'EduPage Jídelna' : 'Strava.cz'}</h3>
                            <p class="text-[12px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/50'} leading-relaxed">
                                Objednávání a odhlašování obědů, alergeny a přehled konta jídelny.
                            </p>
                        </div>
                        {#if app.hasAnyCanteen}
                            <button
                                onclick={() => { haptic('light'); app.switchTab('menu', 'strava'); }}
                                class="btn btn-secondary w-full"
                            >
                                Otevřít jídelnu
                            </button>
                        {:else}
                            <button
                                onclick={() => { haptic('light'); app.switchTab('menu', 'strava'); }}
                                class="btn btn-secondary w-full"
                            >
                                + Připojit Strava.cz
                            </button>
                        {/if}
                    </div>
                    {/if}
                </div>

                {#if isTransitActive}
                    <button
                        type="button"
                        onclick={() => { haptic('light'); app.showTransitModal = true; app.fetchTransitConnections(); }}
                        class="w-full surface-card surface-card-interactive rounded-2xl p-4 ring-1 ring-inset {app.lightMode ? 'ring-slate-200/90 hover:bg-slate-50' : 'ring-white/10 hover:bg-white/[0.04]'} flex items-center justify-between gap-3 text-left"
                    >
                        <div class="flex items-center gap-3 min-w-0">
                            <div class="w-10 h-10 icon-squircle {app.lightMode ? 'bg-sky-100 text-sky-700' : 'bg-sky-500/18 text-sky-300'} flex items-center justify-center shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>
                            </div>
                            <div class="min-w-0">
                                <p class="text-[13px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">{app.transitMode === 'morning' ? 'Ranní autobus do školy' : 'Další autobus'}</p>
                                <p class="text-[11.5px] font-medium truncate {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                    {app.transitMode === 'morning'
                                        ? `${app.transitConfig.toStop?.name} → ${app.transitConfig.fromStop?.name}`
                                        : `${app.transitConfig.fromStop?.name} → ${app.transitConfig.toStop?.name}`}
                                </p>
                            </div>
                        </div>
                        <span class="text-lg font-black text-sky-400 shrink-0">{nextBus ? formatBusTime(nextBus.firstBoardTime || nextBus.startTime) : '--:--'}</span>
                    </button>
                {/if}
            </div>
        </div>
    {:else}
    <div class="px-3 flex flex-col md:flex-row flex-1 min-h-0 gap-2.5 md:gap-4 w-full pb-[calc(max(4.5rem,var(--sab)+3.65rem)+0.5rem)] md:pb-4">
        <div class="flex-1 flex flex-col min-w-0 min-h-0 gap-2">

            {#if app.loading && (!app.data || !app.displayDays || app.displayDays.length === 0)}
                <div class="flex items-center gap-2 shrink-0 w-full">
                    <div class="shrink-0 w-[58px] sm:w-[68px] h-[38px] sm:h-[40px] rounded-xl skeleton border-0"></div>
                    <div class="flex-1 h-[38px] sm:h-[40px] rounded-xl skeleton border-0"></div>
                    <div class="shrink-0 w-[58px] sm:w-[68px] h-[38px] sm:h-[40px] rounded-xl skeleton border-0"></div>
                </div>
            {:else}
                <div class="flex items-center gap-2 shrink-0 w-full">
                    {#if app.timetableType === 'actual'}
                        <button
                            aria-label="Předchozí týden"
                            onclick={() => app.changeWeek(-7)}
                            class="btn btn-secondary shrink-0 w-[58px] sm:w-[68px] h-[38px] sm:h-[40px] min-h-0 px-0"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                        </button>

                        {#if app.weekOffset === 0}
                            <div class="flex-1 h-[38px] sm:h-[40px] flex justify-center items-center gap-2 px-3 rounded-xl transition-colors {app.lightMode ? 'bg-white text-slate-700 ring-1 ring-inset ring-slate-200/90 shadow-xs' : 'bg-white/[0.04] text-white/70 border border-white/15'}">
                                <span class="text-[clamp(12px,3vw,13.5px)] font-bold leading-none">Tento týden</span>
                                <span class="text-[clamp(11px,2.8vw,12.5px)] opacity-60 truncate font-medium">• {app.currentWeekRange}</span>
                            </div>
                        {:else}
                            <button
                                onclick={() => app.resetWeek()}
                                class="btn btn-soft flex-1 h-[38px] sm:h-[40px] min-h-0 px-3"
                            >
                                <span class="text-[clamp(12px,3vw,13.5px)] font-bold leading-none">Zpět na aktuální</span>
                                <span class="text-[clamp(11px,2.8vw,12.5px)] opacity-60 truncate font-medium">• {app.currentWeekRange}</span>
                            </button>
                        {/if}

                        <button
                            aria-label="Další týden"
                            onclick={() => app.changeWeek(7)}
                            class="btn btn-secondary shrink-0 w-[58px] sm:w-[68px] h-[38px] sm:h-[40px] min-h-0 px-0"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                    {:else}
                        <div class="flex-1 h-[38px] sm:h-[40px] flex justify-center items-center gap-2 rounded-xl {app.lightMode ? 'bg-blue-50/80 ring-1 ring-inset ring-blue-500/25 text-blue-700 shadow-xs' : 'bg-blue-500/10 border border-blue-500/30 text-blue-300'}">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10z"/></svg>
                            <h2 class="text-[13px] font-bold">Stálý rozvrh</h2>
                        </div>
                    {/if}
                </div>
            {/if}

            <div bind:clientHeight={slotHeight} class="flex-1 min-w-0 min-h-0 flex flex-col">
            <div
                style={hasGrid ? `--tt-col: ${colSizePx}px;` : undefined}
                class="timetable-card {hasGrid && !isShortLandscape ? 'h-fit max-h-full' : 'flex-1'} min-w-0 min-h-0 overflow-hidden {app.lightMode ? 'bg-white ring-slate-200/90 shadow-[0_4px_16px_rgba(15,23,42,0.04)]' : 'bg-zinc-900/40 ring-white/20 shadow-sm'} rounded-xl ring-1 ring-inset flex relative p-1.5 gap-1.5"
            >

                <div
                    class="timetable-days-col w-10 shrink-0 {daysRowCount > 0 && hasGrid ? 'grid gap-1.5' : 'flex flex-col gap-1.5 h-full'} z-10"
                    style={daysRowCount > 0 && hasGrid ? `grid-template-rows: 34px repeat(${daysRowCount}, var(--tt-col));` : undefined}
                >
                    {#if showTimetableSkeleton}
                        <div class="h-[34px] shrink-0 rounded-lg {app.lightMode ? 'bg-slate-100/70 border border-slate-200/70' : 'bg-white/[0.03] border border-white/[0.07]'} flex items-center justify-center">
                            <div class="w-4 h-2 rounded-full skeleton border-0 opacity-50"></div>
                        </div>
                        {#each ['Po', 'Út', 'St', 'Čt', 'Pá'] as dayName}
                            <div class="w-full h-full min-h-0 flex flex-col items-center justify-center rounded-xl {app.lightMode ? 'bg-slate-100/90 text-slate-600 border border-slate-200/80' : 'bg-black/20 text-white/60 border border-white/10'}">
                                <h3 class="text-[clamp(11px,3vw,13px)] font-bold tracking-tight">{dayName}</h3>
                                {#if app.timetableType !== 'permanent'}
                                <div class="w-4 h-2 rounded-full skeleton border-0 mt-0.5 opacity-50"></div>
                                {/if}
                            </div>
                        {/each}
                    {:else if app.displayDays && app.displayDays.length > 0}
                        <div class="h-[34px] shrink-0 rounded-lg {app.lightMode ? 'bg-slate-100/70 text-slate-400 border border-slate-200/70' : 'bg-white/[0.03] text-white/35 border border-white/[0.07]'} flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                        </div>
                        {#each app.displayDays as day}
                            {@const isToday = Boolean(day.date && day.date === todayKey)}
                            <div class="w-full h-full min-h-0 flex flex-col items-center justify-center rounded-xl relative {isToday ? (app.lightMode ? 'bg-blue-50 text-blue-600 border-2 border-blue-500/35' : 'bg-blue-500/18 text-blue-400 border-2 border-blue-500/40') : (app.lightMode ? 'bg-slate-100/90 text-slate-700 border border-slate-200/80' : 'bg-black/20 text-white/60 border border-white/10')}">
                                {#if isToday}
                                    <span class="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-blue-500 rounded-full"></span>
                                {/if}
                                <h3 class="text-[clamp(11px,3vw,13px)] font-bold tracking-tight">{day.dayName.substring(0, 2)}</h3>
                                {#if app.timetableType !== 'permanent' && day.dayNumber}
                                    <span class="text-[clamp(10px,2.5vw,11px)] font-semibold mt-0.5 {isToday ? 'opacity-80' : 'opacity-55'}">{day.dayNumber}.</span>
                                {/if}
                            </div>
                        {/each}
                    {:else}
                        <div class="flex-1 w-full rounded-xl"></div>
                    {/if}
                </div>

                <div
                    id="timetable-wrapper"
                    onwheel={(e) => {
                        const el = e.currentTarget;
                        const card = el.parentElement;
                        const cardScrollsY = Boolean(card && card.scrollHeight > card.clientHeight + 2);
                        if (!cardScrollsY && el.scrollWidth > el.clientWidth && e.deltaX === 0 && e.deltaY !== 0) {
                            el.scrollLeft += e.deltaY;
                            e.preventDefault();
                        }
                    }}
                    class="timetable-scroll-wrap flex-1 {hasGrid && !isShortLandscape ? '' : 'h-full'} overflow-x-auto overflow-y-hidden no-scrollbar relative rounded-xl -mr-1.5 pr-1.5"
                >
                    <div
                        id="timetable-capture-area"
                        class="relative w-max min-w-full {hasGrid ? 'grid gap-1.5' : 'flex flex-col gap-1.5 h-full'} {showTimetableSkeleton ? 'skeleton-group' : ''}"
                        style={hasGrid
                            ? `grid-template-columns: repeat(${gridCols}, var(--tt-col)); grid-template-rows: 34px repeat(${gridRows}, var(--tt-col));`
                            : undefined}
                    >
                        {#if showTimetableSkeleton}
                            {#each Array(skeletonColCount) as _, colIdx}
                                <div
                                    style="grid-row: 1; grid-column: {colIdx + 1};"
                                    class="h-[34px] rounded-lg px-1 flex flex-col items-center justify-center gap-1 leading-none border {app.lightMode ? 'bg-slate-100/80 border-slate-200/80' : 'bg-white/[0.03] border-white/[0.08]'}"
                                >
                                    <div class="w-3 h-2 rounded-full skeleton border-0"></div>
                                    <div class="w-9 h-1.5 rounded-full skeleton border-0 opacity-60"></div>
                                </div>
                            {/each}
                            {#each Array(5) as _, dayIdx}
                                {#each Array(skeletonColCount) as __, colIdx}
                                    <div
                                        style="grid-row: {dayIdx + 2}; grid-column: {colIdx + 1};"
                                        class="w-full h-full flex flex-col justify-between items-center rounded-xl py-1 px-0.5 border {app.lightMode ? 'bg-slate-100/70 border-slate-200/70' : 'bg-white/[0.03] border-white/10'} min-w-0 min-h-0"
                                    >
                                        <div class="h-[11px] mt-0.5 shrink-0 flex items-center justify-center w-full px-1">
                                            <div class="w-6 h-1.5 rounded-full skeleton border-0 opacity-45"></div>
                                        </div>
                                        <div class="flex-1 flex items-center justify-center min-h-0 w-full px-0.5">
                                            <div class="w-[52%] h-3.5 rounded-full skeleton border-0"></div>
                                        </div>
                                        <div class="mb-0.5 shrink-0 w-full flex justify-center">
                                            <div class="w-[38%] h-2 rounded-full skeleton border-0 opacity-60"></div>
                                        </div>
                                    </div>
                                {/each}
                            {/each}
                        {:else if timetableGrid.rows.length > 0 && timetableGrid.columns.length > 0}
                            {#each timetableGrid.columns as col, colIdx (col.key)}
                                {@const isColActive = globalTimeline?.activeColIdx === colIdx}
                                <div
                                    style="grid-row: 1; grid-column: {colIdx + 1};"
                                    class="h-[34px] rounded-lg px-1 flex flex-col items-center justify-center leading-none border {isColActive
                                        ? (app.lightMode ? 'bg-red-500/10 border-red-500/30 text-red-600' : 'bg-red-500/14 border-red-400/35 text-red-300')
                                        : (app.lightMode ? 'bg-slate-100/80 border-slate-200/80 text-slate-600' : 'bg-white/[0.03] border-white/[0.08] text-white/65')}"
                                >
                                    <span class="text-[11px] font-black tracking-tight">{col.label}</span>
                                    {#if col.beginTime}
                                        <span class="text-[8.5px] font-semibold opacity-70 whitespace-nowrap mt-0.5 tabular-nums">
                                            {formatShortClock(col.beginTime)}{col.endTime ? `–${formatShortClock(col.endTime)}` : ''}
                                        </span>
                                    {/if}
                                </div>
                            {/each}

                            {#if globalTimeline}
                                <div
                                    class="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none z-20"
                                    style="left: {globalTimeline.leftCss};"
                                >
                                    <div class="h-full w-0 border-l-[1.5px] border-dashed {app.lightMode ? 'border-red-500/65' : 'border-red-400/75'} relative">
                                        <span class="absolute top-[2px] -left-[4px] w-[7px] h-[7px] rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"></span>
                                    </div>
                                </div>
                            {/if}

                            {#each timetableGrid.rows as row, dayIdx}
                                {@const day = row.day}
                                {@const isToday = Boolean(day.date && day.date === todayKey)}
                                {@const gridRow = dayIdx + 2}

                                {#if day.isHoliday || !day.groupedHours || day.groupedHours.length === 0}
                                    {@const isReditelske = (day.description || '').toLowerCase().includes('ředitelské')}
                                    <div
                                        style="grid-row: {gridRow}; grid-column: 1 / -1;"
                                        class="w-full h-full flex items-center justify-center rounded-xl border {isReditelske ? (app.lightMode ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700' : 'bg-green-500/20 border-green-500/40 text-green-400 opacity-90') : (app.lightMode ? 'bg-slate-50/80 border-dashed border-slate-200 text-slate-500' : 'border-dashed border-white/10 opacity-50')}"
                                    >
                                        <span class="text-[clamp(11px,3vw,13px)] font-bold px-4 text-center">{day.description || 'Volno'}</span>
                                    </div>
                                {:else}
                                    {#each row.cells as group, colIdx}
                                        {@const col = timetableGrid.columns[colIdx]}
                                        {#if !group || (group.length === 1 && group[0].isEmpty)}
                                            <div
                                                style="grid-row: {gridRow}; grid-column: {colIdx + 1};"
                                                class="w-full h-full rounded-xl border border-dashed {app.lightMode ? 'border-slate-200/80 bg-slate-50/40' : 'border-white/[0.08] opacity-25'} min-w-0 min-h-0"
                                            ></div>
                                        {:else}
                                            <div
                                                style="grid-row: {gridRow}; grid-column: {colIdx + 1};"
                                                class="w-full h-full flex flex-col gap-1 min-w-0 min-h-0"
                                            >
                                                {#each group as hour}
                                                {@const hTask = app.getTaskForHour(hour, day.dateStr || day.date)}
                                                {@const hAbsence = app.getAbsenceForHour(hour, day.dateStr || day.date)}
                                                {@const absMeta = hAbsence ? app.getAbsenceBadgeMeta(hAbsence) : null}
                                                {@const hasNotice = Boolean(hour._hasNotice)}
                                                {@const startMin = hour._startMin ?? null}
                                                {@const endMin = hour._endMin ?? null}
                                                {@const isCurrentHour = isToday && startMin !== null && endMin !== null && endMin > startMin && nowMinutes >= startMin && nowMinutes < endMin}
                                                {@const hourProgress = isCurrentHour ? Math.max(0, Math.min(100, ((nowMinutes - startMin!) / (endMin! - startMin!)) * 100)) : 0}
                                                {@const hasCustomTime = Boolean(hour._hasCustomTime)}

                                                <button
                                                    use:longPress={() => openHourContextMenu(day, hour, hTask)}
                                                    onclick={() => {
                                                        haptic('light');
                                                        openHourDetailFromDay(day, hour);
                                                    }}
                                                    class="relative flex-1 flex flex-col justify-between items-center w-full h-full overflow-hidden transition-transform active:scale-95 {app.getHourStyle(hour)} {absMeta && !hour.change && !app.isHourCanceled(hour) ? absMeta.tintClass : ''} rounded-xl {group.length > 1 ? 'p-1' : 'py-1 px-0.5'} {isCurrentHour ? 'ring-1 ring-inset ring-red-500/45' : ''}">
                                                    {#if isCurrentHour}
                                                    <div
                                                        class="absolute left-0 top-0 bottom-0 pointer-events-none z-0 {app.lightMode ? 'bg-red-500/[0.06]' : 'bg-red-500/[0.08]'}"
                                                        style="width: {hourProgress.toFixed(2)}%;"
                                                    ></div>
                                                    {/if}
                                                    {#if absMeta}
                                                    <div class="absolute inset-x-0 bottom-0 h-[3px] {absMeta.barClass} opacity-90 pointer-events-none"></div>
                                                    <span
                                                        title="{absMeta.label}{hAbsence.reason ? ` · ${hAbsence.reason}` : ''}"
                                                        class="absolute bottom-[4px] right-[3px] px-1 rounded-[4px] text-[7px] font-black leading-[11px] ring-1 ring-inset {absMeta.chipClass} z-10 pointer-events-none"
                                                    >{absMeta.short}</span>
                                                    {/if}
                                                    {#if hTask || hasNotice}
                                                    <div class="absolute top-1 right-1 flex items-center gap-0.5 z-10">
                                                        {#if hasNotice}<span title="Poznámka k hodině" class="w-1.5 h-1.5 bg-sky-400 rounded-full border {app.lightMode ? 'border-white' : 'border-black/50'}"></span>{/if}
                                                        {#if hTask}<span title="Domácí úkol" class="w-1.5 h-1.5 bg-orange-500 rounded-full border {app.lightMode ? 'border-white' : 'border-black/50'}"></span>{/if}
                                                    </div>
                                                    {/if}
                                                    {#if group.length === 1}
                                                    <div class="relative z-10 w-full flex justify-center items-center leading-none mt-0.5 shrink-0 px-1 {hTask || hasNotice ? 'pr-3' : ''} h-[11px]">
                                                        {#if hasCustomTime}
                                                            <span class="text-[7.5px] font-bold opacity-65 whitespace-nowrap truncate">{formatShortClock(hour.beginTime)}{hour.endTime ? `–${formatShortClock(hour.endTime)}` : ''}</span>
                                                        {:else if hour.group}
                                                            <span class="text-[clamp(7.5px,1.9vw,10.5px)] font-bold opacity-55 truncate">{hour.group}</span>
                                                        {/if}
                                                    </div>
                                                    {/if}
                                                    <div class="relative z-10 flex-1 flex items-center justify-center min-h-0 w-full px-0.5">
                                                        <span class="{group.length > 1 ? 'text-[11px]' : 'text-[clamp(13px,3.2vw,17px)]'} font-bold truncate w-full text-center leading-tight">{app.getTileSubject(hour)}</span>
                                                    </div>
                                                    {#if group.length === 1}<div class="relative z-10 w-full flex justify-center leading-none mb-0.5 shrink-0"><span class="text-[clamp(9.5px,2.2vw,12px)] font-medium truncate max-w-full opacity-60 px-0.5">{hour.room && !app.isHourCanceled(hour) ? hour.room : '\u00A0'}</span></div>{/if}
                                                </button>
                                                {/each}
                                            </div>
                                        {/if}
                                    {/each}
                                {/if}
                            {/each}
                        {:else if app.timetableError}
                            <div class="flex-1 flex flex-col items-center justify-center gap-3 py-8 px-4 text-center">
                                <p class="text-[clamp(12px,3vw,13.5px)] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/70'}">
                                    Rozvrh se nepodařilo načíst
                                </p>
                                <button
                                    type="button"
                                    onclick={() => { haptic('tick'); app.fetchTimetable(); }}
                                    class="btn btn-primary btn-sm"
                                >
                                    Zkusit znovu
                                </button>
                            </div>
                        {:else}
                            <div class="flex-1 flex items-center justify-center py-8 opacity-30 text-[clamp(12px,3vw,14px)] font-medium">Prázdniny</div>
                        {/if}
                    </div>
                </div>
            </div>
            </div>
        </div>

        {#if showStatsColumn}
        <div
            role="region"
            aria-label="Přehled průměru a úkolů"
            class="dashboard-stats-col flex flex-col gap-2 shrink-0 w-full md:w-44 lg:w-52 md:overflow-y-auto md:no-scrollbar md:min-h-0"
        >
            {#if (app.loading && (!app.data || !app.data.marks || !app.data.homeworksList)) || !app.data || !app.data.marks}
                {#if visibleStatCount > 0}
                <div class="grid {visibleStatCount >= 3 ? 'grid-cols-3 gap-1.5' : visibleStatCount === 2 ? 'grid-cols-2 gap-2' : 'grid-cols-1'} md:flex md:flex-col md:gap-2 md:flex-1">
                    {#if showAvgWidget}
                    <div class="surface-card {visibleStatCount >= 3 ? 'px-2.5' : 'px-4'} h-[44px] md:h-auto md:p-5 rounded-xl flex flex-row md:flex-col items-center justify-between md:justify-center gap-1 min-w-0">
                        <p class="stat-label {visibleStatCount >= 3 ? 'text-[11.5px] sm:text-[12.5px]' : 'text-[13px]'} md:text-[14px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'} md:mb-1.5 relative z-10 truncate">Průměr</p>
                        <div class="h-4 md:h-[42px] w-10 md:w-24 rounded-md md:rounded-lg skeleton border-0 md:mt-2 relative z-10 shrink-0"></div>
                    </div>
                    {/if}
                    {#if showHwWidget}
                    <div class="surface-card {visibleStatCount >= 3 ? 'px-2.5' : 'px-4'} h-[44px] md:h-auto md:p-5 rounded-xl flex flex-row md:flex-col items-center justify-between md:justify-center gap-1 min-w-0">
                        <p class="stat-label {visibleStatCount >= 3 ? 'text-[11.5px] sm:text-[12.5px]' : 'text-[13px]'} md:text-[14px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'} md:mb-1.5 relative z-10 truncate">Úkoly</p>
                        <div class="h-4 md:h-[42px] w-8 md:w-16 rounded-md md:rounded-lg skeleton border-0 md:mt-2 relative z-10 shrink-0"></div>
                    </div>
                    {/if}
                    {#if isTransitActive}
                        <button
                            type="button"
                            use:longPress={openTransitContextMenu}
                            onclick={() => { haptic('light'); app.showTransitModal = true; app.fetchTransitConnections(); }}
                            class="surface-card px-2.5 h-[44px] md:h-auto md:p-5 rounded-xl flex flex-row md:flex-col items-center justify-between md:justify-center gap-1 min-w-0 active:bg-white/5 transition-transform active:scale-95"
                        >
                            <p class="stat-label text-[11.5px] sm:text-[12.5px] md:text-[14px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'} md:mb-1.5 truncate">
                                <span class="md:hidden">{app.transitMode === 'morning' ? 'Ráno' : 'Domů'}</span>
                                <span class="hidden md:inline">{app.transitMode === 'morning' ? 'Do školy' : 'Domů'}</span>
                            </p>
                            <p class="stat-value text-[15px] sm:text-[17px] md:text-[clamp(24px,2.2vw,34px)] font-bold text-sky-400 tracking-tight shrink-0">
                                {nextBus ? formatBusTime(nextBus.firstBoardTime || nextBus.startTime) : '--:--'}
                            </p>
                        </button>
                    {/if}
                </div>
                {/if}
                {#if visibleBtnCount > 0}
                <div class="grid {visibleBtnCount === 2 ? 'grid-cols-2' : 'grid-cols-1'} md:flex md:flex-col gap-2 shrink-0">
                    {#if showPermanentBtn}
                    <div class="h-[42px] rounded-xl skeleton border-0 w-full"></div>
                    {/if}
                    {#if showDownloadBtn}
                    <div class="h-[42px] rounded-xl skeleton border-0 w-full"></div>
                    {/if}
                </div>
                {/if}
            {:else}
                {#if visibleStatCount > 0}
                <div class="grid {visibleStatCount >= 3 ? 'grid-cols-3 gap-1.5' : visibleStatCount === 2 ? 'grid-cols-2 gap-2' : 'grid-cols-1'} md:flex md:flex-col md:gap-2 md:flex-1">
                    {#if showAvgWidget}
                    <button onclick={() => { if(app.isPrivacyBlurred) { haptic('light'); app.isPrivacyBlurred = false; } else app.switchTab('marks'); }} class="surface-card {visibleStatCount >= 3 ? 'px-2.5' : 'px-4'} h-[44px] md:h-auto md:p-5 rounded-xl relative flex flex-row md:flex-col items-center justify-between md:justify-center gap-1 min-w-0 active:bg-white/5 transition-transform active:scale-95">
                        {#if app.newMarksCount > 0}<span class="absolute top-1.5 md:top-4 right-1.5 md:right-4 h-1.5 w-1.5 md:h-2 md:w-2 bg-blue-500 rounded-full"></span>{/if}
                        <p class="stat-label {visibleStatCount >= 3 ? 'text-[11.5px] sm:text-[12.5px]' : 'text-[13px]'} md:text-[14px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'} md:mb-1.5 relative z-10 truncate">Průměr</p>
                        <p class="stat-value {visibleStatCount >= 3 ? 'text-[15px] sm:text-[17px]' : 'text-[19px]'} md:text-[clamp(26px,2.5vw,38px)] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'} tracking-tight shrink-0 {app.isPrivacyBlurred ? 'blur-md opacity-30 select-none' : ''} relative z-10">{app.totalAverage}</p>
                    </button>
                    {/if}

                    {#if showHwWidget}
                    <button class="surface-card {visibleStatCount >= 3 ? 'px-2.5' : 'px-4'} h-[44px] md:h-auto md:p-5 rounded-xl flex flex-row md:flex-col items-center justify-between md:justify-center gap-1 min-w-0 active:bg-white/5 transition-transform active:scale-95" onclick={() => { app.switchSubTab('homeworks', 'pending', true); app.switchTab('homeworks'); }}>
                        <p class="stat-label {visibleStatCount >= 3 ? 'text-[11.5px] sm:text-[12.5px]' : 'text-[13px]'} md:text-[14px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'} md:mb-1.5 relative z-10 truncate">Úkoly</p>
                        <p class="stat-value {visibleStatCount >= 3 ? 'text-[15px] sm:text-[17px]' : 'text-[19px]'} md:text-[clamp(26px,2.5vw,38px)] font-bold {app.uncompletedHomeworks.length > 0 ? 'text-red-500' : (app.lightMode ? 'text-slate-900' : 'text-white')} tracking-tight shrink-0 relative z-10">{app.uncompletedHomeworks.length}</p>
                    </button>
                    {/if}

                    {#if isTransitActive}
                        <button
                            type="button"
                            use:longPress={openTransitContextMenu}
                            onclick={() => { haptic('light'); app.showTransitModal = true; app.fetchTransitConnections(); }}
                            class="surface-card px-2.5 h-[44px] md:h-auto md:p-5 rounded-xl relative flex flex-row md:flex-col items-center justify-between md:justify-center gap-1 min-w-0 active:bg-white/5 transition-transform active:scale-95"
                        >
                            <span class="stat-bus-extra hidden md:inline-flex absolute top-3.5 right-3.5 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
                            </span>
                            <p class="stat-label text-[11.5px] sm:text-[12.5px] md:text-[14px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/50'} md:mb-1 relative z-10 truncate">
                                <span class="md:hidden">{app.transitMode === 'morning' ? 'Ráno' : 'Domů'}</span>
                                <span class="hidden md:inline">{app.transitMode === 'morning' ? 'Do školy' : 'Domů'}</span>
                            </p>
                            {#if app.transitLoading && !nextBus}
                                <div class="h-4 md:h-8 w-10 md:w-14 rounded-md md:rounded-lg skeleton border-0 md:my-0.5 relative z-10 shrink-0"></div>
                            {:else}
                                <p class="stat-value text-[15px] sm:text-[17px] md:text-[clamp(24px,2.3vw,34px)] font-bold text-sky-400 tracking-tight relative z-10 shrink-0">
                                    {nextBus ? formatBusTime(nextBus.firstBoardTime || nextBus.startTime) : '--:--'}
                                </p>
                                {#if nextBus?.summaryLines?.[0]}
                                    <span class="stat-bus-extra hidden md:inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-black {app.lightMode ? 'bg-sky-500/12 text-sky-700' : 'bg-sky-500/15 text-sky-300'}">{nextBus.summaryLines[0]}</span>
                                {/if}
                            {/if}
                        </button>
                    {/if}
                </div>
                {/if}

                {#if visibleBtnCount > 0}
                <div class="grid {visibleBtnCount === 2 ? 'grid-cols-2' : 'grid-cols-1'} md:flex md:flex-col gap-2 shrink-0">
                    {#if showPermanentBtn}
                    <button
                        onclick={() => app.toggleTimetableType()}
                        aria-label="Přepnout typ rozvrhu"
                        class="btn h-[42px] px-3.5 {app.timetableType === 'permanent' ? 'btn-primary' : 'btn-secondary'}"
                    >
                        {#if app.timetableType === 'actual'}
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="shrink-0 {app.lightMode ? 'text-zinc-700' : 'text-white/90'}"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2zm-8 4H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z"/></svg>
                            <span class="text-[12.5px] font-bold truncate">Stálý rozvrh</span>
                        {:else}
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="shrink-0 text-white"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
                            <span class="text-[12.5px] font-bold truncate">Aktuální týden</span>
                        {/if}
                    </button>
                    {/if}

                    {#if showDownloadBtn}
                    <button
                        data-native-click
                        onclick={() => app.downloadTimetable()}
                        aria-label="Stáhnout rozvrh jako obrázek"
                        class="btn btn-secondary h-[42px] px-2.5 sm:px-3.5"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="shrink-0 {app.lightMode ? 'text-zinc-700' : 'text-white/90'}">
                            <path d="M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z"/>
                        </svg>
                        <span class="text-[12px] sm:text-[12.5px] font-bold whitespace-nowrap truncate">Stáhnout rozvrh</span>
                    </button>
                    {/if}
                </div>
                {/if}
            {/if}
        </div>
        {/if}

    </div>
    {/if}
</div>

<style>
    @media (max-height: 540px) {
        .timetable-card {
            overflow-y: auto;
            overscroll-behavior-y: contain;
            align-items: flex-start;
            scrollbar-width: none;
        }
        .timetable-card::-webkit-scrollbar {
            display: none;
        }
        .timetable-days-col,
        .timetable-scroll-wrap {
            height: 370px;
            flex-shrink: 0;
        }
    }
    @media (min-width: 768px) and (max-height: 540px) {
        .dashboard-stats-col {
            gap: 0.35rem;
        }
        .dashboard-stats-col .surface-card {
            padding: 0.45rem 0.7rem;
            flex-direction: row;
            justify-content: space-between;
            align-items: center;
            min-height: 38px;
            height: 38px;
        }
        .dashboard-stats-col .stat-label {
            margin-bottom: 0;
            font-size: 0.75rem;
        }
        .dashboard-stats-col .stat-value {
            font-size: 1.05rem;
            line-height: 1.1;
        }
        .dashboard-stats-col .stat-bus-extra {
            display: none;
        }
        .dashboard-stats-col .btn {
            height: 34px;
            min-height: 34px;
        }
    }
</style>
