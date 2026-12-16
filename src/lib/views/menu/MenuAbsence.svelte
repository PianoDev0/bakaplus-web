<script lang="ts">
    import { untrack } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { haptic, waapiFade, waapiSlideIn } from '$lib/animationEngine';

    const rawAbsences = $derived(app.data?.absence?.absences || app.data?.absence?.Absences || []);
    const rawSubjects = $derived(
        app.data?.absence?.absencesPerSubject ||
        app.data?.absence?.AbsencesPerSubject ||
        app.data?.absence?.subjects ||
        app.data?.absence?.Subjects ||
        []
    );

    let selectedTileKey = $state<string | null>(null);

    const absenceTotals = $derived(rawAbsences.reduce((acc: any, curr: any) => {
        acc.ok += curr.Ok || 0;
        acc.missed += curr.Missed || 0;
        acc.unsolved += curr.Unsolved || 0;
        acc.late += curr.Late || 0;
        return acc;
    }, { ok: 0, missed: 0, unsolved: 0, late: 0 }));

    const computedDailyDetails = $derived.by(() => {
        const backendDetails = app.data?.absence?.dailyDetails || [];
        const detailsMap = new Map(backendDetails.map((d: any) => [d.date, d]));

        return rawAbsences
            .filter((a: any) => (a.Unsolved || 0) + (a.Missed || 0) + (a.Ok || 0) + (a.Late || 0) + (a.Soon || 0) + (a.School || 0) + (a.DistanceTeaching || 0) > 0)
            .map((a: any) => {
                const dateStr = (a.Date || '').split('T')[0];
                const existing = detailsMap.get(dateStr);
                if (existing) return existing;

                const fallbackLessons: any[] = [];
                const unsolved = a.Unsolved || 0;
                const missed = a.Missed || 0;
                const ok = a.Ok || 0;
                const late = a.Late || 0;
                const soon = a.Soon || 0;
                const school = a.School || 0;
                const distance = a.DistanceTeaching || 0;

                for (let i = 0; i < unsolved; i++) {
                    fallbackLessons.push({
                        date: dateStr,
                        hourCaption: '?',
                        timeRange: '',
                        subjectName: 'Neřešená hodina',
                        subjectAbbrev: '',
                        absentType: 'Absent',
                        reason: '',
                        isUnsolved: true,
                        isMissed: false,
                        isOk: false,
                        isLate: false,
                        isSoon: false,
                        isSchool: false,
                        isPresent: false
                    });
                }
                for (let i = 0; i < missed; i++) {
                    fallbackLessons.push({
                        date: dateStr,
                        hourCaption: '?',
                        timeRange: '',
                        subjectName: 'Neomluvená hodina',
                        subjectAbbrev: '',
                        absentType: 'AbsentMiss',
                        reason: '',
                        isUnsolved: false,
                        isMissed: true,
                        isOk: false,
                        isLate: false,
                        isSoon: false,
                        isSchool: false,
                        isPresent: false
                    });
                }
                for (let i = 0; i < ok; i++) {
                    fallbackLessons.push({
                        date: dateStr,
                        hourCaption: '?',
                        timeRange: '',
                        subjectName: 'Omluvená hodina',
                        subjectAbbrev: '',
                        absentType: 'AbsentOk',
                        reason: '',
                        isUnsolved: false,
                        isMissed: false,
                        isOk: true,
                        isLate: false,
                        isSoon: false,
                        isSchool: false,
                        isPresent: false
                    });
                }
                for (let i = 0; i < late; i++) {
                    fallbackLessons.push({
                        date: dateStr,
                        hourCaption: '?',
                        timeRange: '',
                        subjectName: 'Pozdní příchod',
                        subjectAbbrev: '',
                        absentType: 'AbsentLate',
                        reason: '',
                        isUnsolved: false,
                        isMissed: false,
                        isOk: false,
                        isLate: true,
                        isSoon: false,
                        isSchool: false,
                        isPresent: false
                    });
                }
                for (let i = 0; i < soon; i++) {
                    fallbackLessons.push({
                        date: dateStr,
                        hourCaption: '?',
                        timeRange: '',
                        subjectName: 'Dřívější odchod',
                        subjectAbbrev: '',
                        absentType: 'AbsentSoon',
                        reason: '',
                        isUnsolved: false,
                        isMissed: false,
                        isOk: false,
                        isLate: false,
                        isSoon: true,
                        isSchool: false,
                        isPresent: false
                    });
                }
                for (let i = 0; i < school; i++) {
                    fallbackLessons.push({
                        date: dateStr,
                        hourCaption: '?',
                        timeRange: '',
                        subjectName: 'Školní akce',
                        subjectAbbrev: '',
                        absentType: 'AbsentSchool',
                        reason: '',
                        isUnsolved: false,
                        isMissed: false,
                        isOk: false,
                        isLate: false,
                        isSoon: false,
                        isSchool: true,
                        isPresent: false
                    });
                }

                return {
                    date: dateStr,
                    summary: { unsolved, missed, ok, late, soon, school, distance },
                    lessons: fallbackLessons,
                    schedule: fallbackLessons
                };
            })
            .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
    });

    const computedUnresolved = $derived.by(() => {
        const backendUnresolved = app.data?.absence?.unresolvedHours;
        if (backendUnresolved && backendUnresolved.length > 0) return backendUnresolved;

        const list: any[] = [];
        computedDailyDetails.forEach((d: any) => {
            (d.lessons || []).forEach((l: any) => {
                if (l.isUnsolved || l.isMissed) {
                    list.push({ date: d.date, ...l });
                }
            });
        });
        return list;
    });

    const sortedSubjects = $derived([...rawSubjects]
        .filter(abs => {
            const hasName = abs.SubjectName && abs.SubjectName.trim().length > 0;
            const hasAbsence = (abs.Base || 0) > 0 || (abs.School || 0) > 0 || (abs.Soon || 0) > 0;
            return hasName || hasAbsence;
        })
        .sort((a, b) => {
            const percA = a.LessonsCount > 0 ? (a.Base / a.LessonsCount) : 0;
            const percB = b.LessonsCount > 0 ? (b.Base / b.LessonsCount) : 0;
            return percB - percA;
        })
    );

    const thresholdPercent = $derived((app.data?.absence?.percentageThreshold ?? 0.25) * 100);

    function formatDateCzech(dateStr: string): string {
        if (!dateStr) return '';
        const parts = dateStr.split('-').map(Number);
        const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        const days = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
        const months = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
        return `${days[d.getDay()]} ${d.getDate()}. ${months[d.getMonth()]}`;
    }

    function getLessonMeta(lesson: any) {
        const t = lesson?.absentType;
        if (lesson?.isPresent || t === 'NoAbsent') {
            return {
                label: 'Přítomen',
                short: 'Přít.',
                tileClass: app.lightMode
                    ? 'bg-slate-50/80 border-dashed border-slate-200 text-slate-400 opacity-75'
                    : 'bg-white/[0.02] border-dashed border-white/10 text-white/40 opacity-70',
                badgeClass: app.lightMode ? 'bg-slate-100 text-slate-600' : 'bg-white/10 text-white/60',
                textClass: app.lightMode ? 'text-slate-400' : 'text-white/45'
            };
        }
        if (lesson?.isMissed || t === 'AbsentMiss') {
            return {
                label: 'Neomluveno',
                short: 'Neoml.',
                tileClass: app.lightMode
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-red-600/18 border-red-500/45 text-red-200',
                badgeClass: 'bg-red-600/20 text-red-500',
                textClass: 'text-red-500'
            };
        }
        if (lesson?.isUnsolved || t === 'Absent') {
            return {
                label: app.canExcuse ? 'Neřešeno' : 'Neomluveno',
                short: app.canExcuse ? 'Neřeš.' : 'Neoml.',
                tileClass: app.lightMode
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200',
                badgeClass: 'bg-rose-500/20 text-rose-500',
                textClass: 'text-rose-500'
            };
        }
        if (lesson?.isLate || t === 'AbsentLate') {
            return {
                label: 'Pozdní příchod',
                short: 'Pozdě',
                tileClass: app.lightMode
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200',
                badgeClass: 'bg-amber-500/20 text-amber-500',
                textClass: 'text-amber-500'
            };
        }
        if (lesson?.isSoon || t === 'AbsentSoon') {
            return {
                label: 'Dřívější odchod',
                short: 'Odchod',
                tileClass: app.lightMode
                    ? 'bg-orange-50 border-orange-300 text-orange-900'
                    : 'bg-orange-500/15 border-orange-500/40 text-orange-200',
                badgeClass: 'bg-orange-500/20 text-orange-500',
                textClass: 'text-orange-500'
            };
        }
        if (lesson?.isSchool || t === 'AbsentSchool') {
            return {
                label: 'Školní akce',
                short: 'Školní',
                tileClass: app.lightMode
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : 'bg-sky-500/15 border-sky-500/40 text-sky-200',
                badgeClass: 'bg-sky-500/20 text-sky-400',
                textClass: 'text-sky-400'
            };
        }
        if (lesson?.isDistance || t === 'AbsentDistanceTeaching' || t === 'DistanceTeaching') {
            return {
                label: 'Distanční výuka',
                short: 'Dist.',
                tileClass: app.lightMode
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                    : 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200',
                badgeClass: 'bg-indigo-500/20 text-indigo-400',
                textClass: 'text-indigo-400'
            };
        }
        return {
            label: 'Omluveno',
            short: 'Omluv.',
            tileClass: app.lightMode
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200',
            badgeClass: 'bg-emerald-500/20 text-emerald-500',
            textClass: 'text-emerald-500'
        };
    }

    function getTileAbbrev(lesson: any): string {
        if (lesson?.subjectAbbrev && String(lesson.subjectAbbrev).trim()) {
            return String(lesson.subjectAbbrev).trim();
        }
        const name = String(lesson?.subjectName || '').trim();
        const genericNames = new Set([
            'neomluvená hodina',
            'neřešená hodina',
            'omluvená hodina',
            'pozdní příchod',
            'dřívější odchod',
            'školní akce',
            'absence',
            'hodina'
        ]);
        if (!name || genericNames.has(name.toLowerCase())) {
            return '—';
        }
        return name.slice(0, 4);
    }

    function getTileBeginTime(lesson: any): string {
        if (lesson?.beginTime) return String(lesson.beginTime).replace(/^0/, '');
        const tr = String(lesson?.timeRange || '');
        if (!tr) return '';
        return tr.split(/[–-]/)[0]?.trim().replace(/^0/, '') || '';
    }

    function getCommonDayReason(day: any): string {
        const list = (day?.lessons || []).filter((l: any) => !l.isPresent && (l.reason || l.notice));
        if (list.length === 0) return '';
        const first = String(list[0].reason || list[0].notice || '').trim();
        if (!first) return '';
        const allSame = list.every((l: any) => String(l.reason || l.notice || '').trim() === first);
        return allSame ? first : '';
    }

    function toggleTile(key: string) {
        haptic('tick');
        selectedTileKey = selectedTileKey === key ? null : key;
    }

    let requestedAbsenceAccount = '';
    $effect(() => {
        if (app.activeTab !== 'menu' || app.menuView !== 'absence') {
            requestedAbsenceAccount = '';
            return;
        }
        const accId = app.activeAccountId || 'default';
        const absence = app.data?.absence;
        if (!absence) return;
        const details = absence.dailyDetails || [];
        const missingSchedule = details.some((d: any) => !Array.isArray(d.schedule));
        if ((details.length === 0 || missingSchedule) && requestedAbsenceAccount !== accId) {
            requestedAbsenceAccount = accId;
            untrack(() => {
                void app.fetchAbsenceDetails();
            });
        }
    });
</script>

{#if !app.data?.absence || (rawSubjects.length === 0 && rawAbsences.length === 0)}
    <div class="text-center py-16 opacity-70 mt-2 flex flex-col items-center" in:waapiFade>
        <div class="w-16 h-16 rounded-full {app.lightMode ? 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-400 ring-indigo-500/20'} flex items-center justify-center mb-4 ring-1 ring-inset shadow-inner">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </div>
        <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádná absence</h3>
        <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Jakmile se objeví údaje o docházce, uvidíš je zde.</p>
    </div>
{:else}
    <div class="anim-fade">
        <div class="grid grid-cols-2 gap-3 mb-4">
            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} p-3.5 flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center ring-1 ring-inset ring-emerald-500/20 shadow-inner shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                </div>
                <div class="flex-1 min-w-0">
                    <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-0.5">Omluvené</span>
                    <p class="text-[clamp(20px,5vw,24px)] font-bold tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{absenceTotals.ok}</p>
                </div>
            </div>
            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} p-3.5 flex items-center gap-3 {absenceTotals.missed > 0 ? (app.lightMode ? 'ring-red-500/30 bg-red-50/30' : 'ring-red-500/30') : ''}">
                <div class="w-10 h-10 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center ring-1 ring-inset ring-red-500/20 shadow-inner shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" x2="9" y1="9" y2="15"/><line x1="9" x2="15" y1="9" y2="15"/></svg>
                </div>
                <div class="flex-1 min-w-0">
                    <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-0.5">Neomluvené</span>
                    <p class="text-[clamp(20px,5vw,24px)] font-bold tracking-tight {absenceTotals.missed > 0 ? 'text-red-500' : (app.lightMode ? 'text-black' : 'text-white')}">{absenceTotals.missed}</p>
                </div>
            </div>
            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} p-3.5 flex items-center gap-3 {absenceTotals.unsolved > 0 ? (app.lightMode ? 'ring-rose-500/30 bg-rose-50/30' : 'ring-rose-500/30') : ''}">
                <div class="w-10 h-10 rounded-lg {absenceTotals.unsolved > 0 ? 'bg-rose-500/15 text-rose-500 ring-rose-500/30' : 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/20'} flex items-center justify-center ring-1 ring-inset shadow-inner shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>
                </div>
                <div class="flex-1 min-w-0">
                    <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-0.5">{app.canExcuse ? 'K řešení' : 'Neřešené'}</span>
                    <p class="text-[clamp(20px,5vw,24px)] font-bold tracking-tight {absenceTotals.unsolved > 0 ? 'text-rose-500' : (app.lightMode ? 'text-black' : 'text-white')}">{absenceTotals.unsolved}</p>
                </div>
            </div>
            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} p-3.5 flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center ring-1 ring-inset ring-amber-500/20 shadow-inner shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                </div>
                <div class="flex-1 min-w-0">
                    <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-0.5">Pozdní příchody</span>
                    <p class="text-[clamp(20px,5vw,24px)] font-bold tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{absenceTotals.late}</p>
                </div>
            </div>
        </div>

        {#if computedUnresolved.length > 0}
            <div class="mb-4 p-4 rounded-xl ring-1 ring-inset {app.lightMode ? 'bg-rose-50 ring-rose-200 text-rose-950' : 'bg-rose-500/10 ring-rose-500/20 text-white'} flex items-start justify-between gap-3 shadow-xs" in:waapiFade>
                <div class="flex items-start gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-lg bg-rose-500/20 text-rose-500 flex items-center justify-center shrink-0 mt-0.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    </div>
                    <div class="min-w-0">
                        <h4 class="text-xs font-black tracking-tight {app.lightMode ? 'text-rose-950' : 'text-rose-200'}">
                            {computedUnresolved.length === 1 ? '1 neomluvená hodina' : computedUnresolved.length < 5 ? `${computedUnresolved.length} neomluvené hodiny` : `${computedUnresolved.length} neomluvených hodin`}
                        </h4>
                        <p class="text-[11px] font-medium mt-0.5 {app.lightMode ? 'text-rose-800/80' : 'text-white/60'}">
                            {#if app.canExcuse}
                                Zkontroluj a odešli omluvenku třídnímu učiteli.
                            {:else}
                                Neomluvenou absenci musí omluvit zákonný zástupce (rodič).
                            {/if}
                        </p>
                    </div>
                </div>
                {#if app.canExcuse && computedUnresolved[0]?.date}
                    <button
                        onclick={() => {
                            const h = parseInt(computedUnresolved[0].hourCaption);
                            app.openExcuseForDate(computedUnresolved[0].date, isNaN(h) ? undefined : h, isNaN(h) ? undefined : h);
                        }}
                        class="shrink-0 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-xs transition-transform shadow-xs"
                    >
                        Omluvit
                    </button>
                {/if}
            </div>
        {/if}

        {#if app.absenceTab === 'history'}
            <div class="space-y-3 pb-6" in:waapiSlideIn={{ direction: app.subSlideDirection }}>
                {#if computedDailyDetails.length > 0}
                    <div class="flex items-center gap-3 flex-wrap px-1 text-[10.5px] font-bold {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                        <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Neřešené</span>
                        <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Omluvené</span>
                        <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-500"></span>Pozdě</span>
                        <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-sky-400"></span>Školní</span>
                        <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full {app.lightMode ? 'bg-slate-300' : 'bg-white/25'}"></span>Přítomen</span>
                    </div>
                {/if}

                {#if computedDailyDetails.length === 0}
                    <div class="text-center py-12 px-4 rounded-xl ring-1 ring-inset {app.lightMode ? 'bg-black/[0.02] ring-black/5' : 'bg-white/[0.02] ring-white/5'}">
                        <p class="text-xs font-bold {app.lightMode ? 'text-black/50' : 'text-white/40'}">Žádné záznamy o zameškaných hodinách</p>
                    </div>
                {:else}
                    {#each computedDailyDetails as day}
                        {@const hasUnsolved = (day.summary?.unsolved || 0) + (day.summary?.missed || 0) > 0}
                        {@const tiles = day.schedule && day.schedule.length > 0 ? day.schedule : (day.lessons || [])}
                        {@const commonReason = getCommonDayReason(day)}
                        {@const selectedIdx = tiles.findIndex((_: any, idx: number) => selectedTileKey === `${day.date}:${idx}`)}
                        {@const activeLesson = selectedIdx >= 0 ? tiles[selectedIdx] : null}

                        <div class="{app.lightMode ? 'bg-white rounded-2xl shadow-xs ring-1 ring-inset ring-black/5' : 'surface-card'} p-3.5 sm:p-4 space-y-2.5">
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <div class="flex items-center gap-1.5 flex-wrap">
                                        <h4 class="text-sm font-bold {app.lightMode ? 'text-black' : 'text-white'}">
                                            {formatDateCzech(day.date)}
                                        </h4>
                                        {#if commonReason}
                                            <span class="text-[11px] font-semibold truncate {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                                · {commonReason}
                                            </span>
                                        {/if}
                                    </div>
                                    <div class="flex items-center gap-1.5 mt-1 flex-wrap">
                                        {#if (day.summary?.unsolved || 0) > 0}
                                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-500 ring-1 ring-inset ring-rose-500/20">
                                                {day.summary.unsolved} {app.canExcuse ? 'neřešené' : 'neomluvené'}
                                            </span>
                                        {/if}
                                        {#if (day.summary?.missed || 0) > 0}
                                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-600/15 text-red-500 ring-1 ring-inset ring-red-600/20">
                                                {day.summary.missed} neomluvené
                                            </span>
                                        {/if}
                                        {#if (day.summary?.ok || 0) > 0}
                                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-500 ring-1 ring-inset ring-emerald-500/20">
                                                {day.summary.ok} omluvené
                                            </span>
                                        {/if}
                                        {#if (day.summary?.late || 0) > 0}
                                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-500 ring-1 ring-inset ring-amber-500/20">
                                                {day.summary.late} pozdě
                                            </span>
                                        {/if}
                                        {#if (day.summary?.school || 0) > 0}
                                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-400 ring-1 ring-inset ring-sky-500/20">
                                                {day.summary.school} školní
                                            </span>
                                        {/if}
                                        {#if (day.summary?.soon || 0) > 0}
                                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-500/15 text-orange-500 ring-1 ring-inset ring-orange-500/20">
                                                {day.summary.soon} odchod
                                            </span>
                                        {/if}
                                    </div>
                                </div>
                                {#if app.canExcuse && hasUnsolved}
                                    <button
                                        onclick={() => app.openExcuseForDate(day.date)}
                                        class="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 active:scale-95 ring-1 ring-inset ring-rose-500/25 text-xs font-bold transition-transform"
                                    >
                                        Omluvit den
                                    </button>
                                {/if}
                            </div>

                            {#if tiles.length > 0}
                                <div class="flex items-stretch gap-1.5 overflow-x-auto overflow-y-hidden no-scrollbar overscroll-x-contain overscroll-y-auto py-1.5 px-0.5 border-t {app.lightMode ? 'border-black/5' : 'border-white/5'}" style="touch-action: pan-x pan-y;" data-no-swipe>
                                    {#each tiles as lesson, idx (`${day.date}-${idx}-${lesson.hourCaption}-${lesson.absentType}`)}
                                        {@const meta = getLessonMeta(lesson)}
                                        {@const tileKey = `${day.date}:${idx}`}
                                        {@const isSelected = selectedTileKey === tileKey}
                                        {@const beginT = getTileBeginTime(lesson)}
                                        <button
                                            type="button"
                                            onclick={() => toggleTile(tileKey)}
                                            class="w-[4.4rem] h-[4.5rem] shrink-0 rounded-xl border p-1.5 flex flex-col justify-between items-center transition-transform active:scale-95 {meta.tileClass} {isSelected ? 'ring-2 ring-indigo-500 shadow-sm' : ''}"
                                        >
                                            <div class="w-full flex items-center justify-between gap-1 text-[9px] font-bold leading-none opacity-75 px-0.5">
                                                <span>{lesson.hourCaption ? `${lesson.hourCaption}.` : '•'}</span>
                                                {#if beginT}
                                                    <span class="truncate">{beginT}</span>
                                                {/if}
                                            </div>
                                            <span class="text-[14px] font-black leading-tight truncate max-w-full px-0.5">
                                                {getTileAbbrev(lesson)}
                                            </span>
                                            <span class="text-[9px] font-extrabold leading-none truncate max-w-full {meta.textClass}">
                                                {meta.short}
                                            </span>
                                        </button>
                                    {/each}
                                </div>

                                {#if activeLesson}
                                    {@const activeMeta = getLessonMeta(activeLesson)}
                                    {@const canExcuseHour = app.canExcuse && (activeLesson.isUnsolved || activeLesson.isMissed)}
                                    {@const hNum = parseInt(activeLesson.hourCaption)}
                                    <div class="rounded-xl p-2.5 flex items-center justify-between gap-2.5 ring-1 ring-inset {app.lightMode ? 'bg-slate-50 ring-slate-200/80' : 'bg-white/[0.04] ring-white/10'}" in:waapiFade>
                                        <div class="min-w-0">
                                            <div class="flex items-center gap-1.5 flex-wrap">
                                                <span class="text-xs font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">
                                                    {activeLesson.subjectName || 'Hodina'}
                                                    {#if activeLesson.subjectAbbrev}
                                                        <span class="font-semibold opacity-60">({activeLesson.subjectAbbrev})</span>
                                                    {/if}
                                                </span>
                                                <span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold {activeMeta.badgeClass}">
                                                    {activeMeta.label}
                                                </span>
                                            </div>
                                            <p class="text-[11px] font-medium mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/55'}">
                                                {activeLesson.hourCaption ? `${activeLesson.hourCaption}. hodina` : 'Hodina'}{activeLesson.timeRange ? ` · ${activeLesson.timeRange}` : ''}{activeLesson.reason ? ` · ${activeLesson.reason}` : activeLesson.notice ? ` · ${activeLesson.notice}` : ''}
                                            </p>
                                        </div>
                                        {#if canExcuseHour}
                                            <button
                                                type="button"
                                                onclick={() => app.openExcuseForDate(day.date, isNaN(hNum) ? undefined : hNum, isNaN(hNum) ? undefined : hNum)}
                                                class="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-[11px] transition-transform shadow-xs"
                                            >
                                                Omluvit hodinu
                                            </button>
                                        {/if}
                                    </div>
                                {/if}
                            {/if}
                        </div>
                    {/each}
                {/if}
            </div>
        {:else if app.absenceTab === 'subjects'}
            <div class="space-y-3 pb-6" in:waapiSlideIn={{ direction: app.subSlideDirection }}>
                {#each sortedSubjects as abs}
                    {@const n = (abs.SubjectName || '').toLowerCase()}
                    {@const iconStyle =
                        (n.includes('mat') || n.includes('fyz')) ? { bg: 'bg-blue-500/10', text: 'text-blue-500', ring: 'ring-blue-500/20', icon: 'calculator' } :
                        (n.includes('čes') || n.includes('lit') || n.includes('jazyk')) ? { bg: 'bg-red-500/10', text: 'text-red-500', ring: 'ring-red-500/20', icon: 'book' } :
                        (n.includes('děj') || n.includes('his')) ? { bg: 'bg-amber-500/10', text: 'text-amber-500', ring: 'ring-amber-500/20', icon: 'history' } :
                        (n.includes('ang') || n.includes('něm') || n.includes('rus') || n.includes('fra') || n.includes('špa')) ? { bg: 'bg-green-500/10', text: 'text-green-500', ring: 'ring-green-500/20', icon: 'globe' } :
                        (n.includes('bio') || n.includes('přír') || n.includes('pří') || n.includes('che')) ? { bg: 'bg-emerald-500/10', text: 'text-emerald-500', ring: 'ring-emerald-500/20', icon: 'leaf' } :
                        (n.includes('inf') || n.includes('výp') || n.includes('it')) ? { bg: 'bg-purple-500/10', text: 'text-purple-500', ring: 'ring-purple-500/20', icon: 'code' } :
                        (n.includes('tě') || n.includes('tv') || n.includes('spor')) ? { bg: 'bg-orange-500/10', text: 'text-orange-500', ring: 'ring-orange-500/20', icon: 'activity' } :
                        (n.includes('zem')) ? { bg: 'bg-cyan-500/10', text: 'text-cyan-500', ring: 'ring-cyan-500/20', icon: 'map' } :
                        { bg: 'bg-indigo-500/10', text: 'text-indigo-500', ring: 'ring-indigo-500/20', icon: 'book' }
                    }
                    {@const percentage = abs.LessonsCount > 0 ? ((abs.Base / abs.LessonsCount) * 100) : 0}
                    {@const percentageStr = percentage.toFixed(1)}
                    {@const isOverThreshold = percentage >= thresholdPercent}

                    <div class="{app.lightMode ? 'bg-white rounded-xl shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} p-4 space-y-3 {isOverThreshold ? 'ring-red-500/30' : ''}">
                        <div class="flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0 flex-1">
                                <div class="w-10 h-10 rounded-lg {iconStyle.bg} {iconStyle.text} flex items-center justify-center ring-1 ring-inset {iconStyle.ring} shadow-inner shrink-0">
                                    {#if iconStyle.icon === 'calculator'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>
                                    {:else if iconStyle.icon === 'history'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>
                                    {:else if iconStyle.icon === 'globe'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
                                    {:else if iconStyle.icon === 'leaf'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19.2 2.96c.5 1.06 1.06 2.17 1.06 4.04 0 5-4 9-9 9Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6"/></svg>
                                    {:else if iconStyle.icon === 'code'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                                    {:else if iconStyle.icon === 'activity'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                                    {:else if iconStyle.icon === 'map'}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" x2="9" y1="3" y2="18"/><line x1="15" x2="15" y1="6" y2="21"/></svg>
                                    {:else}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                                    {/if}
                                </div>
                                <div class="min-w-0">
                                    <div class="flex items-center gap-1.5 flex-wrap">
                                        <h3 class="text-[clamp(14px,3.5vw,16px)] font-black tracking-tight truncate {app.lightMode ? 'text-black' : 'text-white'}">{abs.SubjectName || 'Neznámý předmět'}</h3>
                                        {#if isOverThreshold}
                                            <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-red-500/15 text-red-500 ring-1 ring-inset ring-red-500/25">
                                                >{thresholdPercent}%
                                            </span>
                                        {/if}
                                        {#if (abs.School || 0) > 0}
                                            <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/15 text-sky-400 ring-1 ring-inset ring-sky-500/25">
                                                Školní: {abs.School}
                                            </span>
                                        {/if}
                                        {#if (abs.Soon || 0) > 0}
                                            <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-500/15 text-orange-500 ring-1 ring-inset ring-orange-500/25">
                                                Odchod: {abs.Soon}
                                            </span>
                                        {/if}
                                    </div>
                                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold mt-0.5 {app.lightMode ? 'text-black/50' : 'text-white/40'}">{abs.LessonsCount} {abs.LessonsCount === 1 ? 'hodina' : abs.LessonsCount > 1 && abs.LessonsCount < 5 ? 'hodiny' : 'hodin'}</p>
                                </div>
                            </div>
                            <div class="shrink-0">
                                {#if isOverThreshold}
                                    <div class="px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-500 ring-1 ring-inset ring-red-500/25 text-[clamp(12px,3vw,14px)] font-black">
                                        {percentageStr}%
                                    </div>
                                {:else if abs.Base > 0}
                                    <div class="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 ring-1 ring-inset ring-amber-500/25 text-[clamp(12px,3vw,14px)] font-black">
                                        {percentageStr}%
                                    </div>
                                {:else}
                                    <div class="px-2.5 py-1.5 rounded-lg {app.lightMode ? 'bg-black/5 text-black/80 ring-black/5' : 'bg-white/5 text-white ring-white/10'} ring-1 ring-inset text-[clamp(12px,3vw,14px)] font-black">
                                        {percentageStr}%
                                    </div>
                                {/if}
                            </div>
                        </div>

                        <div class="relative h-1.5 w-full rounded-full overflow-hidden {app.lightMode ? 'bg-black/5' : 'bg-white/5'}">
                            <div
                                class="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-500 {percentage >= thresholdPercent ? 'bg-red-500' : percentage > 10 ? 'bg-amber-500' : 'bg-emerald-500'}"
                                style="width: {Math.min(percentage, 100)}%"
                            ></div>
                        </div>

                        <div class="grid grid-cols-3 gap-2">
                            <div class="{app.lightMode ? 'bg-black/[0.03]' : 'bg-white/[0.03]'} rounded-lg p-2.5 ring-1 ring-inset {app.lightMode ? 'ring-black/5' : 'ring-white/5'} text-center">
                                <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-1">Chyběl</span>
                                <p class="text-[clamp(14px,3.5vw,16px)] font-bold tracking-tight {abs.Base > 0 ? (isOverThreshold ? 'text-red-500' : 'text-amber-500') : (app.lightMode ? 'text-black' : 'text-white')}">{abs.Base}</p>
                            </div>
                            <div class="{app.lightMode ? 'bg-black/[0.03]' : 'bg-white/[0.03]'} rounded-lg p-2.5 ring-1 ring-inset {app.lightMode ? 'ring-black/5' : 'ring-white/5'} text-center">
                                <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-1">Pozdě</span>
                                <p class="text-[clamp(14px,3.5vw,16px)] font-bold tracking-tight {abs.Late > 0 ? 'text-amber-500' : (app.lightMode ? 'text-black' : 'text-white')}">{abs.Late}</p>
                            </div>
                            <div class="{app.lightMode ? 'bg-black/[0.03]' : 'bg-white/[0.03]'} rounded-lg p-2.5 ring-1 ring-inset {app.lightMode ? 'ring-black/5' : 'ring-white/5'} text-center">
                                <span class="text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block mb-1">Celkem</span>
                                <p class="text-[clamp(14px,3.5vw,16px)] font-bold tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{abs.LessonsCount}</p>
                            </div>
                        </div>
                    </div>
                {/each}
            </div>
        {/if}
    </div>
{/if}
