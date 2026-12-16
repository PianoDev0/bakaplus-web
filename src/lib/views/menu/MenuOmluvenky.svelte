<script lang="ts">
    import { untrack } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { waapiFade, waapiSlideIn, haptic } from '$lib/animationEngine';
    import CustomDatePicker from '$lib/components/CustomDatePicker.svelte';

    const excuseHistory = $derived(
        (app.data?.sentMessages || []).filter((m: any) => {
            const t = String(m.type || m.MessageType || '').toUpperCase();
            const s = String(m.subject || m.Title || '').toUpperCase();
            return t.includes('OMLUV') || s.includes('OMLUV');
        })
    );

    const quickReasons = [
        'Nemoc',
        'Návštěva lékaře',
        'Rodinné důvody',
        'Zpoždění dopravy',
        'Sportovní akce'
    ];

    const hourOptions = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    function getTodayString(): string {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    $effect(() => {
        if (app.activeTab !== 'menu' || app.menuView !== 'omluvenky') return;
        untrack(() => {
            void app.ensureMessageTypes();
            if (!app.excuseDate) app.excuseDate = getTodayString();
            if (!app.excuseFrom) app.excuseFrom = getTodayString();
            if (!app.excuseTo) app.excuseTo = getTodayString();
        });
    });

    const selectedDayLessons = $derived.by(() => {
        if (!app.excuseDate || !app.data?.timetable) return [];
        const day = app.data.timetable.find((d: any) => d.date === app.excuseDate);
        return day?.hours?.filter((h: any) => !h.isEmpty) || [];
    });

    const lessonTimePreview = $derived.by(() => {
        const fromH = Math.min(app.excuseHourFrom, app.excuseHourTo);
        const toH = Math.max(app.excuseHourFrom, app.excuseHourTo);
        const tFrom = app.getLessonTimes(fromH);
        const tTo = app.getLessonTimes(toH);
        const label = fromH === toH ? `${fromH}. hodina` : `${fromH}.–${toH}. hodina`;
        return `${label} (${tFrom.beginTime} – ${tTo.endTime})`;
    });

    function setMode(mode: 'whole_day' | 'lessons') {
        haptic('light');
        app.excuseMode = mode;
    }

    function selectReason(reason: string) {
        haptic('light');
        app.excuseReason = reason;
    }

    function selectLesson(hourNum: number) {
        haptic('light');
        app.excuseHourFrom = hourNum;
        app.excuseHourTo = hourNum;
    }

    function formatHistoryDate(dateVal: any): string {
        if (!dateVal) return '';
        try {
            const str = String(dateVal);
            if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
                const [y, m, d] = str.slice(0, 10).split('-').map(Number);
                return `${d}. ${m}. ${y}`;
            }
            return new Date(dateVal).toLocaleDateString('cs-CZ');
        } catch {
            return String(dateVal);
        }
    }

    function isWholeDayRange(dFrom: any, dTo: any): boolean {
        const sFrom = String(dFrom || '');
        const sTo = String(dTo || '');
        if (!sFrom.includes('T') && !sTo.includes('T')) return true;
        const tFrom = sFrom.includes('T') ? sFrom.split('T')[1].slice(0, 5) : '00:00';
        const tTo = sTo.includes('T') ? sTo.split('T')[1].slice(0, 5) : '23:59';
        return tFrom === '00:00' && (tTo === '00:00' || tTo === '23:59' || !sTo);
    }

    function formatHistoryTime(dateVal: any): string {
        if (!dateVal) return '';
        try {
            const str = String(dateVal);
            if (str.includes('T')) {
                const timePart = str.split('T')[1].slice(0, 5);
                if (timePart && timePart !== '00:00') return timePart;
            }
            return new Date(dateVal).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '';
        }
    }

    function formatExcuseContent(raw: string): string {
        if (!raw) return '';
        if (/<[a-z][\s\S]*>/i.test(raw)) {
            return raw
                .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
                .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
                .replace(/style="[^"]*"/gi, '');
        }
        return raw
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\n/g, '<br/>');
    }
</script>

{#if !app.canExcuse}
    <div in:waapiFade class="p-6 rounded-2xl text-center space-y-3 {app.lightMode ? 'bg-amber-50 border border-amber-200 text-amber-900' : 'bg-amber-500/10 border border-amber-500/20 text-amber-200'}">
        <div class="w-12 h-12 rounded-full mx-auto flex items-center justify-center {app.lightMode ? 'bg-amber-200 text-amber-800' : 'bg-amber-500/20 text-amber-400'}">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        </div>
        <h3 class="text-base font-black">Omlouvání absence není dostupné</h3>
        <p class="text-xs font-medium opacity-80 leading-relaxed max-w-sm mx-auto">
            Omluvenky mohou podle školního řádu a školního systému odesílat pouze zákonní zástupci (rodiče). Tento účet nemá práva pro elektronické omlouvání.
        </p>
    </div>
{:else if app.omluvenkyTab === 'new'}
    <div in:waapiSlideIn={{ direction: app.subSlideDirection }} class="space-y-4">
        {#if app.excuseTeacher}
            <div class="flex items-center gap-3 p-3.5 rounded-xl {app.lightMode ? 'bg-indigo-50/70 border border-indigo-100 text-indigo-950' : 'bg-indigo-500/10 border border-indigo-500/20 text-indigo-200'}">
                <div class="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-500 flex items-center justify-center shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                </div>
                <div class="min-w-0">
                    <p class="text-[10px] font-bold uppercase tracking-wider opacity-60">Příjemce (Třídní učitel)</p>
                    <p class="text-xs font-black truncate">{app.excuseTeacher.name}</p>
                </div>
            </div>
        {/if}

        <div class="seg-group">
            <button
                type="button"
                onclick={() => setMode('whole_day')}
                class="seg-btn {app.excuseMode === 'whole_day' ? 'is-active' : ''}"
            >
                Celý den
            </button>
            <button
                type="button"
                onclick={() => setMode('lessons')}
                class="seg-btn {app.excuseMode === 'lessons' ? 'is-active' : ''}"
            >
                Vyučovací hodiny
            </button>
        </div>

        {#if app.excuseMode === 'whole_day'}
            <div class="grid grid-cols-2 gap-3">
                <div class="flex flex-col gap-1.5">
                    <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Od dne</span>
                    <CustomDatePicker
                        bind:value={app.excuseFrom}
                        onchange={() => {
                            if (!app.excuseTo || app.excuseTo < app.excuseFrom) app.excuseTo = app.excuseFrom;
                        }}
                    />
                </div>
                <div class="flex flex-col gap-1.5">
                    <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Do dne</span>
                    <CustomDatePicker
                        bind:value={app.excuseTo}
                        min={app.excuseFrom}
                    />
                </div>
            </div>
        {:else}
            <div class="space-y-3">
                <div class="flex flex-col gap-1.5">
                    <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Datum absence</span>
                    <CustomDatePicker
                        bind:value={app.excuseDate}
                    />
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <label class="flex flex-col gap-1.5">
                        <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Od hodiny</span>
                        <select
                            bind:value={app.excuseHourFrom}
                            onchange={() => {
                                if (app.excuseHourTo < app.excuseHourFrom) app.excuseHourTo = app.excuseHourFrom;
                            }}
                            class="w-full {app.lightMode ? 'bg-white ring-slate-200/90 text-slate-900 shadow-xs' : 'bg-black/30 ring-white/10 text-white'} p-3.5 rounded-xl ring-1 ring-inset outline-none text-sm font-bold"
                        >
                            {#each hourOptions as h}
                                <option value={h}>{h}. hodina ({app.getLessonTimes(h).beginTime})</option>
                            {/each}
                        </select>
                    </label>

                    <label class="flex flex-col gap-1.5">
                        <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Do hodiny</span>
                        <select
                            bind:value={app.excuseHourTo}
                            class="w-full {app.lightMode ? 'bg-white ring-slate-200/90 text-slate-900 shadow-xs' : 'bg-black/30 ring-white/10 text-white'} p-3.5 rounded-xl ring-1 ring-inset outline-none text-sm font-bold"
                        >
                            {#each hourOptions.filter(h => h >= app.excuseHourFrom) as h}
                                <option value={h}>{h}. hodina ({app.getLessonTimes(h).endTime})</option>
                            {/each}
                        </select>
                    </label>
                </div>

                <div class="p-2.5 rounded-xl flex items-center justify-between text-xs font-semibold {app.lightMode ? 'bg-indigo-50/50 text-indigo-900 border border-indigo-100' : 'bg-white/5 text-white/80 border border-white/5'}">
                    <span>Časový rozsah:</span>
                    <span class="font-bold text-indigo-500">{lessonTimePreview}</span>
                </div>

                {#if selectedDayLessons.length > 0}
                    <div class="space-y-1.5 pt-1">
                        <span class="block text-[11px] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-1">
                            Rozvrh pro daný den
                        </span>
                        <div class="flex flex-wrap gap-1.5">
                            {#each selectedDayLessons as lesson}
                                {@const hNum = lesson.hour}
                                {@const isSelected = app.excuseHourFrom <= hNum && hNum <= app.excuseHourTo}
                                <button
                                    type="button"
                                    onclick={() => selectLesson(hNum)}
                                    class="btn btn-xs {isSelected ? 'btn-primary' : 'btn-secondary'}"
                                >
                                    {hNum}. {lesson.subject || lesson.subjectName || ''}
                                    <span class="text-[10px] opacity-60 font-normal">({lesson.beginTime})</span>
                                </button>
                            {/each}
                        </div>
                    </div>
                {/if}
            </div>
        {/if}

        <div class="space-y-1.5">
            <span class="block text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Rychlý důvod</span>
            <div class="flex flex-wrap gap-1.5">
                {#each quickReasons as r}
                    <button
                        type="button"
                        onclick={() => selectReason(r)}
                        class="btn btn-xs {app.excuseReason === r ? 'btn-primary' : 'btn-secondary'}"
                    >
                        {r}
                    </button>
                {/each}
            </div>
        </div>

        <label class="flex flex-col gap-1.5">
            <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/50'} px-2">Důvod absence</span>
            <textarea
                bind:value={app.excuseReason}
                placeholder="Např. Rodinné důvody, Nemoc, Lékařská kontrola..."
                rows="3"
                class="w-full {app.lightMode ? 'bg-white ring-slate-200/90 text-slate-900 placeholder:text-slate-400 shadow-xs' : 'bg-black/30 ring-white/10 placeholder:text-white/30'} p-3.5 rounded-xl ring-1 ring-inset outline-none text-sm font-medium resize-none"
            ></textarea>
        </label>

        <button
            type="button"
            onclick={() => app.sendExcuse()}
            disabled={app.isSendingExcuse}
            class="w-full py-4 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-sm active:scale-95 disabled:opacity-50 mt-1 transition-transform text-[#fdfdfd] shadow-md shadow-indigo-500/20"
        >
            {app.isSendingExcuse ? 'Odesílám...' : 'Odeslat omluvenku'}
        </button>

        <p class="text-[clamp(11px,2.5vw,12px)] font-medium {app.lightMode ? 'text-black/40' : 'text-white/40'} text-center mt-2">
            Omluvenka se automaticky odešle třídnímu učiteli.
        </p>
    </div>
{:else}
    {#if excuseHistory.length === 0}
        <div in:waapiFade class="text-center py-12 px-4 rounded-xl ring-1 ring-inset {app.lightMode ? 'bg-black/[0.02] ring-black/5' : 'bg-white/[0.02] ring-white/5'}">
            <p class="text-xs font-bold {app.lightMode ? 'text-black/40' : 'text-white/40'} italic">Zatím nebyly odeslány žádné omluvenky.</p>
        </div>
    {:else}
        <div class="space-y-3 transform-gpu" in:waapiSlideIn={{ direction: app.subSlideDirection }}>
            {#each excuseHistory as excuse}
                {@const dFrom = excuse.dateFrom || excuse.DateFrom || excuse.date}
                {@const dTo = excuse.dateTo || excuse.DateTo || excuse.date}
                {@const isSpecificHours = Boolean((dFrom || dTo) && !isWholeDayRange(dFrom, dTo))}
                <div class="w-full rounded-xl text-left {app.lightMode ? 'bg-white shadow-xs ring-1 ring-inset ring-slate-200/80 text-slate-900' : 'bg-zinc-900/40 ring-1 ring-inset ring-white/5 text-white'} p-4 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-500 flex items-center justify-center shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                            </div>
                            <h3 class="text-xs font-black truncate">
                                {#if formatHistoryDate(dFrom) === formatHistoryDate(dTo)}
                                    {formatHistoryDate(dFrom)}
                                {:else}
                                    {formatHistoryDate(dFrom)} – {formatHistoryDate(dTo)}
                                {/if}
                            </h3>
                        </div>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 {isSpecificHours ? 'bg-blue-500/15 text-blue-500 ring-1 ring-inset ring-blue-500/20' : 'bg-indigo-500/15 text-indigo-500 ring-1 ring-inset ring-indigo-500/20'}">
                            {#if isSpecificHours}
                                {formatHistoryTime(dFrom)} – {formatHistoryTime(dTo)}
                            {:else}
                                Celý den
                            {/if}
                        </span>
                    </div>

                    <div class="text-[12.5px] font-normal opacity-90 leading-relaxed break-words [&>p]:mb-1.5 [&>p:last-child]:mb-0">
                        {@html formatExcuseContent(excuse.text || excuse.Text || '')}
                    </div>

                    <div class="flex items-center justify-between pt-1 border-t {app.lightMode ? 'border-black/5' : 'border-white/5'} text-[10px] opacity-45 font-medium">
                        <span>Příjemce: {excuse.recipient || excuse.Recipient || excuse.receiver || 'Třídní učitel'}</span>
                        <span>{formatHistoryDate(excuse.date || excuse.inserted || excuse.Inserted)}</span>
                    </div>
                </div>
            {/each}
        </div>
    {/if}
{/if}
