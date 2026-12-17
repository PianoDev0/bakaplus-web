<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { waapiFade, waapiDropdownIn, waapiScaleOut } from '$lib/animationEngine';
    import { onDestroy, tick, untrack } from 'svelte';

    let daysContainer = $state<HTMLDivElement>();
    let dayPickerContainer = $state<HTMLDivElement>();
    let activeDayDatum = $state('');
    let isProgrammaticScroll = false;
    let scrollTimeout: ReturnType<typeof setTimeout>;
    let observer: IntersectionObserver | null = null;
    let buttonState = $state<'idle' | 'saved'>('idle');
    let confirmUnlink = $state(false);
    let lastAutoScrolledDataRef: any = null;
    let initialScrollTimer: ReturnType<typeof setTimeout> | null = null;

    function removeDiacritics(str: string) {
        return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    let filteredCanteens = $derived.by(() => {
        if (!app.stravaCanteenSearch || app.stravaCanteenSearch.startsWith('Vybráno:')) return [];
        const normalizedSearch = removeDiacritics(app.stravaCanteenSearch.toLowerCase());
        const keywords = normalizedSearch.split(/\s+/).filter(Boolean);
        if (keywords.length === 0) return [];
        return app.stravaCanteens.filter((c: any) => {
            const searchBase = removeDiacritics(`${c.Name} ${c.City} ${c.Street} ${c.id}`.toLowerCase());
            return keywords.every((kw) => searchBase.includes(kw));
        }).slice(0, 30);
    });

    $effect(() => {
        if (app.activeTab !== 'menu' || app.menuView !== 'strava') return;
        if (app.showStravaConnectForm) return;
        if (app.isStravaLinked && !app.stravaData && !app.loadingStrava) {
            confirmUnlink = false;
            untrack(() => {
                void app.fetchStravaMenu();
            });
        } else if (!app.isStravaLinked && app.isActiveAccountEdupage && app.edupageCanteenAvailable !== false && !app.stravaData && !app.loadingStrava) {
            confirmUnlink = false;
            untrack(() => {
                void app.fetchEdupageCanteenMenu({ switchIfAvailable: true });
            });
        }
    });

    $effect(() => {
        if (app.activeTab !== 'menu' || app.menuView !== 'strava') {
            lastAutoScrolledDataRef = null;
            return;
        }
        const currentData = app.stravaData;
        const days = app.stravaDays;
        if (!currentData || !days || days.length === 0) return;
        if (currentData === lastAutoScrolledDataRef) return;

        lastAutoScrolledDataRef = currentData;
        const targetDatum = untrack(
            () =>
                days.find((day: any) => {
                    const datum = day?.[0]?.datum;
                    return datum && (app.isSameDay(datum, new Date()) || !app.isPastDay(datum));
                })?.[0]?.datum ||
                days.at(-1)?.[0]?.datum ||
                ''
        );
        if (targetDatum) {
            activeDayDatum = targetDatum;
            let cancelled = false;
            void tick().then(() => {
                if (cancelled) return;
                if (initialScrollTimer) clearTimeout(initialScrollTimer);
                initialScrollTimer = setTimeout(() => {
                    initialScrollTimer = null;
                    if (!cancelled) scrollToDay(targetDatum, false);
                }, 60);
            });
            return () => {
                cancelled = true;
            };
        }
    });

    onDestroy(() => {
        if (scrollTimeout) clearTimeout(scrollTimeout);
        if (initialScrollTimer) clearTimeout(initialScrollTimer);
    });

    $effect(() => {
        if (!daysContainer || !app.stravaDays?.length) return;

        const visibleDays = new Set<Element>();
        if (observer) observer.disconnect();

        observer = new IntersectionObserver(
            (entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        visibleDays.add(entry.target);
                    } else {
                        visibleDays.delete(entry.target);
                    }
                });

                if (isProgrammaticScroll) return;

                if (visibleDays.size > 0) {
                    const visibleArray = Array.from(visibleDays);
                    visibleArray.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
                    const topElement = visibleArray[0] as HTMLElement;

                    const datum = topElement.dataset.datum;

                    if (datum && datum !== activeDayDatum) {
                        activeDayDatum = datum;
                        scrollPickerToDay(datum);
                    }
                }
            },
            {
                root: daysContainer,
                rootMargin: '-12px 0px -65% 0px',
                threshold: 0
            }
        );

        const dayElements = daysContainer.querySelectorAll('[data-datum]');
        dayElements.forEach(el => observer!.observe(el));

        return () => {
            if (observer) observer.disconnect();
        };
    });

    function scrollToDay(datum: string, smooth = true) {
        activeDayDatum = datum;
        isProgrammaticScroll = true;

        scrollPickerToDay(datum);

        if (daysContainer) {
            const firstDatum = app.stravaDays[0]?.[0]?.datum;
            if (datum === firstDatum) {
                daysContainer.scrollTo({
                    top: 0,
                    behavior: smooth ? 'smooth' : 'auto'
                });
            } else {
                const dayEl = document.getElementById(`strava-day-${datum}`);
                if (dayEl) {
                    const containerRect = daysContainer.getBoundingClientRect();
                    const elRect = dayEl.getBoundingClientRect();
                    const targetTop = Math.max(0, daysContainer.scrollTop + (elRect.top - containerRect.top) - 10);
                    daysContainer.scrollTo({
                        top: targetTop,
                        behavior: smooth ? 'smooth' : 'auto'
                    });
                }
            }
        }

        if (scrollTimeout) clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
            isProgrammaticScroll = false;
        }, smooth ? 800 : 120);
    }

    let expandedAllergenVeta = $state<string | null>(null);

    function processMealText(meal: any) {
        let nazev = meal.nazev || '';
        let popis = meal.delsiPopis || '';
        let allergens = '';
        let allergenList: Array<{ code: string; name: string }> = [];

        if (Array.isArray(meal.alergeny) && meal.alergeny.length > 0) {
            const codes: string[] = [];
            for (const entry of meal.alergeny) {
                if (!entry) continue;
                if (Array.isArray(entry)) {
                    const code = String(entry[0] || '').trim();
                    const name = String(entry[1] || '').trim();
                    if (code) {
                        codes.push(code.replace(/^0+(?=\d)/, ''));
                        allergenList.push({ code, name });
                    }
                } else if (typeof entry === 'string') {
                    codes.push(entry.trim());
                    allergenList.push({ code: entry.trim(), name: '' });
                }
            }
            if (codes.length > 0) {
                allergens = `A: ${codes.join(', ')}`;
            }
        } else if (typeof meal.alergeny_text === 'string' && meal.alergeny_text.trim()) {
            const parts = meal.alergeny_text.split('|').map((s: string) => s.trim()).filter(Boolean);
            allergenList = parts.map((p: string) => ({ code: '', name: p }));
            allergens = `Alergeny (${parts.length})`;
        }

        const regex = /A\s*:\s*[\d,\s]+/i;
        let match = popis.match(regex);
        if (match) {
            if (!allergens) allergens = match[0].trim().replace(/,\s*$/, '');
            popis = popis.replace(regex, '').replace(/\s*[,-]\s*$/, '').trim();
        } else {
            match = nazev.match(regex);
            if (match) {
                if (!allergens) allergens = match[0].trim().replace(/,\s*$/, '');
                nazev = nazev.replace(regex, '').replace(/\s*[,-]\s*$/, '').trim();
            }
        }
        return { nazev, popis, allergens, allergenList };
    }

    function scrollPickerToDay(datum: string) {
        const btn = document.getElementById(`day-btn-${datum}`);
        if (btn && dayPickerContainer) {
            const targetScroll = btn.offsetLeft - (dayPickerContainer.clientWidth / 2) + (btn.clientWidth / 2);
            dayPickerContainer.scrollTo({
                left: targetScroll,
                behavior: 'smooth'
            });
        }
    }

    function getMealIcon(meal: any) {
        const druh = (meal.druh_popis || '').toLowerCase();
        const nazev = (meal.nazev || '').toLowerCase();
        if (druh.includes('polév') || nazev.includes('polév')) return 'soup';
        if (druh.includes('salát') || nazev.includes('salát')) return 'salad';
        if (druh.includes('kompot') || nazev.includes('kompot')) return 'compote';
        if (druh.includes('nápoj') || nazev.includes('nápoj') || druh.includes('čaj') || nazev.includes('čaj') || druh.includes('voda')) return 'drink';
        if (druh.includes('sníd') || nazev.includes('sníd')) return 'breakfast';
        if (druh.includes('svač') || nazev.includes('svač') || druh.includes('přesníd')) return 'snack';
        if (druh.includes('večeř') || nazev.includes('večeř')) return 'dinner';
        return 'main';
    }

    function getMealIconStyle(icon: string) {
        switch (icon) {
            case 'soup': return { bg: 'bg-amber-500/10', text: 'text-amber-500', ring: 'ring-amber-500/20' };
            case 'salad': return { bg: 'bg-green-500/10', text: 'text-green-500', ring: 'ring-green-500/20' };
            case 'compote': return { bg: 'bg-pink-500/10', text: 'text-pink-500', ring: 'ring-pink-500/20' };
            case 'drink': return { bg: 'bg-cyan-500/10', text: 'text-cyan-500', ring: 'ring-cyan-500/20' };
            case 'breakfast': return { bg: 'bg-orange-500/10', text: 'text-orange-500', ring: 'ring-orange-500/20' };
            case 'snack': return { bg: 'bg-rose-500/10', text: 'text-rose-500', ring: 'ring-rose-500/20' };
            case 'dinner': return { bg: 'bg-purple-500/10', text: 'text-purple-500', ring: 'ring-purple-500/20' };
            default: return { bg: 'bg-indigo-500/10', text: 'text-indigo-500', ring: 'ring-indigo-500/20' };
        }
    }

    async function handleSaveOptimistic() {
        const ok = await app.saveStravaChanges();
        if (ok) {
            buttonState = 'saved';
            setTimeout(() => {
                buttonState = 'idle';
            }, 900);
        } else {
            buttonState = 'idle';
        }
    }
</script>

<div class="absolute inset-0 flex flex-col overflow-hidden" in:waapiFade>
    {#if app.showStravaConnectForm || (!app.isStravaLinked && !(app.isActiveAccountEdupage && app.edupageCanteenAvailable !== false))}
        <div class="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-[calc(var(--sab)+6.5rem)] md:pb-6">
            <div style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.75rem);" class="shrink-0 w-full"></div>
            {#if app.showStravaConnectForm && app.edupageCanteenAvailable}
                <div class="max-w-md mx-auto w-full mb-3">
                    <button
                        type="button"
                        onclick={() => { app.showStravaConnectForm = false; }}
                        class="btn btn-sm btn-secondary"
                    >
                        ← Zpět na EduPage jídelnu
                    </button>
                </div>
            {/if}
            <div class="max-w-md mx-auto w-full {app.lightMode ? 'bg-white rounded-2xl shadow-xs ring-1 ring-inset ring-slate-200/90' : 'surface-card rounded-2xl'} p-5 space-y-4">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-xl bg-orange-500/15 text-orange-500 ring-1 ring-inset ring-orange-500/25 flex items-center justify-center shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>
                    </div>
                    <div>
                        <h2 class="text-base font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Připojit Strava.cz</h2>
                        <p class="text-[12px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Objednávání obědů, alergeny a stav konta</p>
                    </div>
                </div>
                {#if app.isActiveAccountEdupage && app.edupageCanteenAvailable === false}
                    <p class="text-[12px] font-semibold px-3 py-2 rounded-xl {app.lightMode ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-white/60'}">
                        Tato škola nepoužívá EduPage jídelnu – můžeš připojit Strava.cz.
                    </p>
                {/if}

                <div class="space-y-3">
                    <div class="relative">
                        <input
                            type="text"
                            bind:value={app.stravaCanteenSearch}
                            onfocus={() => app.fetchStravaCanteens()}
                            placeholder="Vyhledat jídelnu (město, název, ID)"
                            class="w-full {app.lightMode ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-black/25 border-white/10 text-white placeholder:text-white/30'} border rounded-xl px-4 py-3 outline-none focus:border-orange-500 transition-colors text-sm font-bold"
                        />
                        {#if app.stravaCanteenSearch && filteredCanteens.length > 0 && !app.stravaCanteenSearch.startsWith('Vybráno:')}
                            <div class="anim-fade absolute top-full left-0 right-0 mt-1.5 {app.lightMode ? 'bg-white border border-slate-200 shadow-xl' : 'bg-[#1a1a1d] border border-white/10 shadow-2xl'} rounded-xl max-h-52 overflow-y-auto z-50 p-1.5">
                                {#each filteredCanteens as canteen}
                                    <button
                                        type="button"
                                        onclick={() => { app.stravaCislo = canteen.id; app.stravaCanteenSearch = `Vybráno: ${canteen.Name}`; }}
                                        class="w-full text-left p-2.5 {app.lightMode ? 'hover:bg-slate-100' : 'hover:bg-white/5'} rounded-lg transition-colors flex flex-col gap-0.5"
                                    >
                                        <span class="font-bold text-[12.5px] {app.lightMode ? 'text-slate-900' : 'text-white/90'}">{canteen.Name}</span>
                                        <span class="text-[11px] {app.lightMode ? 'text-slate-500' : 'text-white/45'} font-medium">{canteen.Street}, {canteen.City} • ID: {canteen.id}</span>
                                    </button>
                                {/each}
                            </div>
                        {/if}
                    </div>

                    <div class="grid grid-cols-3 gap-2.5">
                        <input
                            type="text"
                            bind:value={app.stravaCislo}
                            placeholder="ID"
                            class="col-span-1 {app.lightMode ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-black/25 border-white/10 text-white placeholder:text-white/30'} border rounded-xl px-3.5 py-3 outline-none focus:border-orange-500 transition-colors text-sm font-bold"
                        />
                        <input
                            type="text"
                            bind:value={app.stravaJmeno}
                            placeholder="Uživatel"
                            class="col-span-2 {app.lightMode ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-black/25 border-white/10 text-white placeholder:text-white/30'} border rounded-xl px-3.5 py-3 outline-none focus:border-orange-500 transition-colors text-sm font-bold"
                        />
                    </div>

                    <input
                        type="password"
                        bind:value={app.stravaHeslo}
                        onkeydown={(e) => e.key === 'Enter' && app.saveStravaCredentials()}
                        placeholder="Heslo"
                        class="w-full {app.lightMode ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400' : 'bg-black/25 border-white/10 text-white placeholder:text-white/30'} border rounded-xl px-4 py-3 outline-none focus:border-orange-500 transition-colors text-sm font-bold"
                    />

                    <button
                        type="button"
                        onclick={() => app.saveStravaCredentials()}
                        class="btn btn-lg btn-soft-orange w-full"
                    >
                        Přihlásit a propojit účet
                    </button>

                    <p class="text-[11px] leading-relaxed {app.lightMode ? 'text-slate-500' : 'text-white/45'} text-center px-1">
                        Heslo se na server neukládá – použije se jednorázově k získání šifrovaného relačního tokenu Strava.cz.
                    </p>
                </div>
            </div>
        </div>
    {:else if app.loadingStrava && !app.stravaData}
        <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);" class="shrink-0 w-full"></div>
            <div class="shrink-0 px-3 pb-2 max-w-4xl mx-auto w-full">
                <div class="p-2 rounded-xl flex gap-2.5 overflow-hidden ring-1 {app.lightMode ? 'bg-white/90 ring-slate-200 shadow-slate-900/5' : 'bg-[#121216]/95 ring-white/10 shadow-lg'}">
                    {#each Array(7) as _}
                        <div class="shrink-0 flex flex-col items-center justify-center w-[3.5rem] h-[4rem] rounded-lg skeleton {app.lightMode ? 'bg-slate-100' : 'bg-white/5'} ring-1 ring-inset ring-white/5 gap-1.5">
                            <div class="w-5 h-2 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                            <div class="w-6 h-3 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                        </div>
                    {/each}
                </div>
            </div>

            <div class="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-y-contain px-3 pt-2 pb-[calc(var(--sab)+6.5rem)] md:pb-6">
                <div class="max-w-4xl mx-auto w-full">

                <div class="surface-card rounded-xl p-4 flex items-center gap-3 mb-4 ring-1 ring-inset ring-white/5 skeleton">
                    <div class="w-12 h-12 rounded-lg {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} shrink-0"></div>
                    <div class="flex-1 min-w-0 flex flex-col gap-2">
                        <div class="h-3.5 w-3/5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                        <div class="h-2.5 w-2/5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} opacity-50"></div>
                    </div>
                    <div class="w-16 h-6 rounded-lg {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} shrink-0"></div>
                </div>

                <div class="surface-card rounded-xl p-5 flex justify-between items-center mb-6 ring-1 ring-inset ring-white/5 skeleton">
                    <div class="h-3 w-16 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                    <div class="h-6 w-24 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                </div>

                {#each Array(2) as _}
                    <div class="relative block pb-8">
                        <div class="flex items-center gap-3 py-3 -mx-3 px-3 opacity-50 mb-4">
                            <div class="h-px flex-1 {app.lightMode ? 'bg-slate-300' : 'bg-white/20'}"></div>
                            <div class="h-2.5 w-32 rounded-full {app.lightMode ? 'bg-slate-300' : 'bg-white/20'}"></div>
                            <div class="h-px flex-1 {app.lightMode ? 'bg-slate-300' : 'bg-white/20'}"></div>
                        </div>

                        <div class="flex flex-col gap-6">
                            {#each Array(2) as _}
                                <div class="flex items-stretch gap-4 relative w-full">
                                    <div class="w-11 shrink-0 flex flex-col items-center pt-2">
                                        <div class="w-11 h-11 rounded-full skeleton {app.lightMode ? 'bg-slate-100' : 'bg-white/5'} ring-1 ring-inset ring-white/5 flex flex-col items-center justify-center gap-1">
                                            <div class="w-4 h-1.5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                                            <div class="w-4 h-2.5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                                        </div>
                                    </div>
                                    <div class="flex-1 flex flex-col gap-2 min-w-0">
                                        {#each Array(2) as _}
                                            <div class="w-full surface-card rounded-xl p-3.5 flex items-center gap-3 ring-1 ring-inset ring-white/5 skeleton">
                                                <div class="w-5 h-5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} shrink-0"></div>
                                                <div class="flex-1 min-w-0 flex flex-col gap-2">
                                                    <div class="flex items-center justify-between">
                                                        <div class="w-16 h-2 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                                                        <div class="w-10 h-2.5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                                                    </div>
                                                    <div class="w-4/5 h-3 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                                                    <div class="w-3/5 h-2.5 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} opacity-50"></div>
                                                </div>
                                            </div>
                                        {/each}
                                    </div>
                                </div>
                            {/each}
                        </div>
                    </div>
                {/each}
                </div>
            </div>
        </div>

    {:else if !app.stravaData}
        <div class="flex-1 flex justify-center items-center opacity-30">
            <p class="text-[clamp(12px,3vw,14px)] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Údaje nejsou nastaveny</p>
        </div>
    {:else}
        <div style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.5rem);" class="shrink-0 w-full"></div>

        {#if app.stravaDays.length > 0}
            <div class="shrink-0 px-3 pb-2 max-w-4xl mx-auto w-full">
                <div bind:this={dayPickerContainer} class="ring-1 p-2 rounded-xl flex gap-2.5 overflow-x-auto no-scrollbar shadow-xl {app.lightMode ? 'bg-white/95 ring-slate-200/90 shadow-slate-900/5' : 'bg-[#121216]/95 ring-white/10 shadow-lg'}">
                    {#each app.stravaDays as day (day[0].datum)}
                        {@const datum = day[0].datum}
                        {@const isToday = app.isSameDay(datum, new Date())}
                        {@const isPast = app.isPastDay(datum) && !isToday}
                        {@const isActive = activeDayDatum === datum}

                        <button
                            id="day-btn-{datum}"
                            onclick={() => scrollToDay(datum, true)}
                            class="shrink-0 flex flex-col items-center justify-center w-[3.5rem] h-[4rem] rounded-lg ring-1 ring-inset transition-[transform,background-color,color] active:scale-95 snap-center
                            {isToday ? 'bg-indigo-500 text-white ring-indigo-500 shadow-md shadow-indigo-500/30' :
                             (isActive ? (app.lightMode ? 'bg-slate-200/80 ring-slate-300 text-slate-900' : 'bg-white/10 ring-white/20 text-white') :
                             (app.lightMode ? 'bg-slate-50 text-slate-500 ring-slate-200/70 hover:bg-slate-100' : 'bg-zinc-900/50 text-white/50 ring-white/5 hover:bg-white/5'))}
                            {isPast && !isActive && !isToday ? 'opacity-40' : ''}"
                        >
                            <span class="text-[clamp(10px,2vw,11px)] font-bold {isToday ? 'opacity-80' : 'opacity-60'}">{app.formatDayDate(datum).split(' ')[0].substring(0, 2)}</span>
                            <span class="text-[clamp(14px,3vw,16px)] font-black mt-0.5">{datum.split('.')[0]}</span>
                        </button>
                    {/each}
                </div>
            </div>
        {/if}

        <div
            bind:this={daysContainer}
            class="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-y-contain px-3 pt-2 pb-[calc(var(--sab)+6.5rem)] md:pb-6 relative"
        >
            <div class="max-w-4xl mx-auto w-full">

            {#if app.isActiveAccountEdupage && app.edupageCanteenAvailable && app.isStravaLinked}
                <div class="flex items-center gap-1.5 p-1 rounded-xl mb-3 {app.lightMode ? 'bg-slate-200/70' : 'bg-white/5'} w-fit">
                    <button
                        type="button"
                        onclick={() => void app.setStravaSource('edupage')}
                        class="px-3.5 py-1.5 rounded-lg text-[12px] font-black transition-colors {app.stravaSource === 'edupage' ? 'bg-indigo-600 text-white shadow-xs' : (app.lightMode ? 'text-slate-600 hover:text-slate-900' : 'text-white/60 hover:text-white')}"
                    >
                        EduPage
                    </button>
                    <button
                        type="button"
                        onclick={() => void app.setStravaSource('strava')}
                        class="px-3.5 py-1.5 rounded-lg text-[12px] font-black transition-colors {app.stravaSource === 'strava' ? 'bg-indigo-600 text-white shadow-xs' : (app.lightMode ? 'text-slate-600 hover:text-slate-900' : 'text-white/60 hover:text-white')}"
                    >
                        Strava.cz
                    </button>
                </div>
            {/if}

            <div class="{app.lightMode ? 'bg-white rounded-xl shadow-xs ring-1 ring-inset ring-slate-200/80' : 'surface-card'} p-4 flex items-center gap-3 mb-4">
                <div class="w-12 h-12 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center ring-1 ring-inset ring-indigo-500/20 shadow-inner shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" x2="6" y1="1" y2="4"/><line x1="10" x2="10" y1="1" y2="4"/><line x1="14" x2="14" y1="1" y2="4"/></svg>
                </div>
                <div class="flex-1 min-w-0">
                    <h3 class="text-[clamp(14px,3.5vw,16px)] font-black tracking-tight truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">{app.stravaData?.user?.nazevJidelny || 'Školní jídelna'}</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-slate-500' : 'text-white/40'} truncate">{app.stravaData?.user?.jmeno || app.stravaData?.user?.nazev || 'Uživatel'}{app.stravaSource === 'edupage' ? '' : ` • Číslo ${app.stravaData?.user?.cislo || '?'}`}</p>
                </div>
                {#if app.stravaSource === 'edupage'}
                    {#if !app.isStravaLinked}
                        <button
                            type="button"
                            onclick={() => { app.showStravaConnectForm = true; }}
                            class="btn btn-xs btn-secondary shrink-0"
                        >
                            Připojit Strava.cz
                        </button>
                    {/if}
                {:else if confirmUnlink}
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onclick={() => { confirmUnlink = false; void app.unlinkStrava(); }}
                            class="btn btn-xs btn-danger-solid"
                        >
                            Odpojit?
                        </button>
                        <button
                            type="button"
                            onclick={() => confirmUnlink = false}
                            class="btn btn-xs btn-secondary"
                        >
                            Zrušit
                        </button>
                    </div>
                {:else}
                    <button
                        type="button"
                        onclick={() => confirmUnlink = true}
                        class="btn btn-xs btn-danger shrink-0"
                    >
                        Odpojit
                    </button>
                {/if}
            </div>

            {#if app.stravaData?.user?.hasKonto !== false}
                <div class="{app.lightMode ? 'bg-white rounded-xl shadow-xs ring-1 ring-inset ring-slate-200/80' : 'surface-card'} p-5 flex justify-between items-center mb-6">
                    <span class="text-[clamp(12px,3vw,14px)] font-bold {app.lightMode ? 'text-slate-500' : 'text-white/50'}">Konto</span>
                    <span class="text-[clamp(18px,4vw,24px)] font-black {app.lightMode ? 'text-indigo-600' : 'text-indigo-400'} tracking-tighter">{app.realKonto} Kč</span>
                </div>
            {/if}

            <div class="pb-6">
                {#each app.stravaWeeks as week (week.key ?? week.days[0][0].datum)}
                    <div class="relative block pb-8">

                        <div class="flex items-center gap-3 py-3 -mx-3 px-3 opacity-60">
                            <div class="h-px flex-1 {app.lightMode ? 'bg-slate-300' : 'bg-white/20'}"></div>
                            <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/70'}">
                                {week.days[0][0].datum.slice(0, -5)} – {week.days[week.days.length - 1][0].datum.slice(0, -5)}
                            </span>
                            <div class="h-px flex-1 {app.lightMode ? 'bg-slate-300' : 'bg-white/20'}"></div>
                        </div>

                        <div class="flex flex-col gap-6 mt-4">
                            {#each week.days as day (day[0].datum)}
                                {@const datum = day[0].datum}
                                {@const isToday = app.isSameDay(datum, new Date())}
                                {@const isPast = app.isPastDay(datum) && !isToday}

                                <div id="strava-day-{datum}" data-datum={datum} class="flex items-stretch gap-4 relative w-full {isPast ? 'opacity-50' : ''}">

                                    <div class="w-11 shrink-0 flex flex-col items-center pt-2 relative z-10">
                                        <div class="relative w-11 h-11 shrink-0 flex flex-col items-center justify-center rounded-full transition-colors {isToday ? (app.lightMode ? 'bg-indigo-50 ring-indigo-500/30 text-indigo-600' : 'bg-indigo-500/20 ring-indigo-500/40 text-indigo-400') : (app.lightMode ? 'bg-white ring-slate-200/90' : 'bg-zinc-900 ring-white/10')} ring-1 ring-inset shadow-xs">
                                             {#if isToday}
                                                <span class="absolute top-0 right-0 w-2.5 h-2.5 bg-indigo-500 rounded-full animate-pulse border-2 {app.lightMode ? 'border-white' : 'border-zinc-900'}"></span>
                                             {/if}
                                             <h3 class="text-[clamp(11px,2.5vw,12px)] font-bold tracking-tight leading-none {isToday ? 'text-indigo-500' : (app.lightMode ? 'text-slate-500' : 'text-white/50')}">{app.formatDayDate(datum).split(' ')[0].substring(0, 2)}</h3>
                                             <span class="text-[clamp(11px,3vw,13px)] font-black mt-0.5 leading-none {isToday ? (app.lightMode ? 'text-indigo-600' : 'text-indigo-400') : (app.lightMode ? 'text-slate-800' : 'text-white/80')}">{datum.split('.')[0]}</span>
                                        </div>
                                    </div>

                                    <div class="flex-1 flex flex-col gap-2 min-w-0">
                                        {#each day as meal (meal.veta)}
                                            {@const status = app.getMealStatus(meal)}
                                            {@const effectivePocet = app.stravaChanges[meal.veta] !== undefined ? app.stravaChanges[meal.veta] : meal.pocet}
                                            {@const mealData = processMealText(meal)}
                                            {@const mealIcon = getMealIcon(meal)}
                                            {@const iconStyle = getMealIconStyle(mealIcon)}

                                            {#if status === 'holiday'}
                                                <div class="{app.lightMode ? 'bg-slate-100/70 ring-1 ring-inset ring-slate-200/70' : 'surface-card'} rounded-xl p-4 text-center flex items-center justify-center">
                                                    <p class="text-[clamp(11px,2.5vw,12px)] font-medium {app.lightMode ? 'text-slate-400' : 'text-white/40'}">{mealData.nazev || meal.nazev}</p>
                                                </div>
                                            {:else}
                                                <button
                                                    type="button"
                                                    onclick={() => {
                                                        if (status === 'orderable' && !isPast && !app.loadingStrava) {
                                                            app.toggleMealLocal(meal, day);
                                                        }
                                                    }}
                                                    class="w-full text-left group flex items-start sm:items-center gap-3 p-3.5 rounded-xl transition-[transform,background-color] {status === 'orderable' && !isPast ? 'cursor-pointer active:scale-[0.98]' : ''} {effectivePocet > 0 ? (app.lightMode ? 'bg-indigo-50/90 ring-1 ring-inset ring-indigo-500/40 shadow-sm shadow-indigo-500/10' : 'bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/50 shadow-md shadow-indigo-500/10') : (app.lightMode ? 'bg-white ring-1 ring-inset ring-slate-200/80 hover:bg-slate-50 shadow-2xs' : 'surface-card hover:bg-white/[0.06]')} {status === 'locked' ? 'opacity-50 cursor-not-allowed' : ''}"
                                                >
                                                    {#if status === 'orderable' || status === 'locked'}
                                                        <div class="shrink-0 flex items-center justify-center w-5 h-5 rounded-full mt-0.5 sm:mt-0 transition-colors
                                                            {effectivePocet > 0 ? 'bg-indigo-500 text-white' : (app.lightMode ? 'bg-slate-100 ring-1 ring-inset ring-slate-300 text-transparent group-hover:bg-slate-200' : 'bg-white/5 ring-1 ring-inset ring-white/20 text-transparent group-hover:bg-white/10')}">
                                                            {#if app.stagingStravaVeta === String(meal.veta)}
                                                                <svg class="animate-spin w-3 h-3 {effectivePocet > 0 ? 'text-white' : 'text-indigo-400'}" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>
                                                            {:else}
                                                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                                                            {/if}
                                                        </div>
                                                    {/if}

                                                    <div class="flex-1 min-w-0">
                                                        <div class="flex items-center justify-between gap-2 mb-0.5">
                                                             <div class="flex items-center gap-2 min-w-0">

                                                                 <div class="shrink-0 w-5 h-5 rounded-md {iconStyle.bg} {iconStyle.text} flex items-center justify-center ring-1 ring-inset {iconStyle.ring}">
                                                                     {#if mealIcon === 'soup'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/><path d="M7 21h10"/><path d="M19.5 12 22 6"/><path d="M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62"/><path d="M11.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62"/></svg>
                                                                     {:else if mealIcon === 'salad'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 21h10"/><path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/><path d="M11.38 12a2.4 2.4 0 0 1-.4-4.77 2.4 2.4 0 0 1 3.2-2.77 2.4 2.4 0 0 1 3.47-.63 2.4 2.4 0 0 1 3.37 3.06 2.4 2.4 0 0 1-1.62 2.72"/><path d="M15 2c-1.5 1.5-2 3-2 4.5"/><path d="M9 2c1.5 1.5 2 3 2 4.5"/></svg>
                                                                     {:else if mealIcon === 'compote'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><path d="M8.5 8.5v.01"/><path d="M16 15.5v.01"/><path d="M12 12v.01"/><path d="M11 17v.01"/><path d="M7 14v.01"/></svg>
                                                                     {:else if mealIcon === 'drink'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6"/><path d="M13 12v6"/><path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/></svg>
                                                                     {:else if mealIcon === 'breakfast'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a5 5 0 0 0-5 5v3H3v8a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-8h-4V7a5 5 0 0 0-5-5Z"/></svg>
                                                                     {:else if mealIcon === 'snack'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11h-3.5a3.5 3.5 0 0 1-3.5-3.5V3a3 3 0 0 0-3-3h0a3 3 0 0 0-3 3v4.5A3.5 3.5 0 0 1 4.5 11H1"/><path d="M4 11v8a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4v-8"/></svg>
                                                                     {:else if mealIcon === 'dinner'}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a8 8 0 0 1-8-8c0-2 1-4 2-5.5A8 8 0 0 1 12 2a8 8 0 0 1 6 6.5c1 1.5 2 3.5 2 5.5a8 8 0 0 1-8 8Z"/><path d="M12 2v20"/></svg>
                                                                     {:else}
                                                                         <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 11h.01M11 15h.01M16 16a5 5 0 0 0-8 0"/><path d="M3 20h18"/><path d="M12 2a10 10 0 0 0-7.07 17.07L3 20h18l-1.93-2.93A10 10 0 0 0 12 2Z"/></svg>
                                                                     {/if}
                                                                 </div>
                                                                 <p class="text-[clamp(10px,2vw,11px)] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/40'} truncate">{meal.druh_popis}</p>
                                                                 {#if mealData.allergens}
                                                                     {#if mealData.allergenList.length > 0}
                                                                         <span
                                                                             role="button"
                                                                             tabindex="0"
                                                                             onclick={(e) => { e.stopPropagation(); expandedAllergenVeta = expandedAllergenVeta === String(meal.veta) ? null : String(meal.veta); }}
                                                                             onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); expandedAllergenVeta = expandedAllergenVeta === String(meal.veta) ? null : String(meal.veta); } }}
                                                                             class="shrink-0 text-[clamp(9px,1.5vw,10px)] font-bold px-1.5 py-0.5 rounded-md cursor-pointer transition-colors {expandedAllergenVeta === String(meal.veta) ? 'bg-amber-500/20 text-amber-400 ring-1 ring-inset ring-amber-500/30' : (app.lightMode ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-white/10 text-white/60 hover:bg-white/15')}"
                                                                         >{mealData.allergens}</span>
                                                                     {:else}
                                                                         <span class="shrink-0 text-[clamp(9px,1.5vw,10px)] font-bold px-1.5 py-0.5 rounded-md {app.lightMode ? 'bg-slate-100 text-slate-600' : 'bg-white/10 text-white/50'}">{mealData.allergens}</span>
                                                                     {/if}
                                                                 {/if}
                                                             </div>
                                                             {#if meal.edupageMeta?.stav === 'V'}
                                                                 <span class="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 ring-1 ring-inset ring-emerald-500/25">
                                                                     Vydáno{meal.edupageMeta.pickedUpAt ? ` ${String(meal.edupageMeta.pickedUpAt).slice(11, 16)}` : ''}
                                                                 </span>
                                                             {:else if status === 'orderable' || status === 'locked'}
                                                                 {#if meal.cena !== null && meal.cena !== undefined && meal.cena !== ''}
                                                                     <div class="shrink-0 text-[clamp(11px,2.5vw,12px)] font-black {effectivePocet > 0 ? (app.lightMode ? 'text-indigo-600' : 'text-indigo-400') : (app.lightMode ? 'text-slate-400' : 'text-white/30')}">
                                                                         {meal.cena} Kč
                                                                     </div>
                                                                 {:else if meal.edupageMeta && status === 'locked' && !isPast}
                                                                     <span class="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-md {app.lightMode ? 'bg-slate-100 text-slate-500' : 'bg-white/5 text-white/40'}">
                                                                         Uzavřeno
                                                                     </span>
                                                                 {/if}
                                                             {/if}
                                                        </div>
                                                        <h3 class="font-black text-[clamp(12px,3vw,14px)] {app.lightMode ? 'text-slate-900' : 'text-white/90'} leading-tight break-words [word-break:break-word] pr-2">{mealData.nazev}</h3>
                                                        {#if mealData.popis}
                                                            <p class="text-[clamp(11px,2.5vw,12px)] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/50'} mt-1.5 line-clamp-2 break-words [word-break:break-word] pr-2">{mealData.popis}</p>
                                                        {/if}
                                                        {#if expandedAllergenVeta === String(meal.veta) && mealData.allergenList.length > 0}
                                                            <div class="mt-2 pt-2 border-t {app.lightMode ? 'border-slate-200/80' : 'border-white/10'} flex flex-wrap gap-1.5">
                                                                {#each mealData.allergenList as alg}
                                                                    <span class="text-[10.5px] font-semibold px-2 py-0.5 rounded-md {app.lightMode ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200' : 'bg-amber-500/10 text-amber-300 ring-1 ring-inset ring-amber-500/20'}">
                                                                        {#if alg.code && alg.name}{alg.code} · {alg.name}{:else}{alg.name || alg.code}{/if}
                                                                    </span>
                                                                {/each}
                                                            </div>
                                                        {/if}
                                                    </div>
                                                </button>
                                            {/if}
                                        {/each}
                                    </div>
                                </div>
                            {/each}
                        </div>
                    </div>
                {/each}
            </div>
            </div>
        </div>
    {/if}
</div>

{#if app.stravaChangesCount > 0}
    <div in:waapiDropdownIn out:waapiScaleOut class="absolute bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] md:bottom-4 left-0 right-0 px-3 flex gap-3 z-[100] max-w-4xl mx-auto pointer-events-none">
        <div class="{app.lightMode ? 'bg-white/95 ring-slate-200/90 shadow-slate-900/10' : 'bg-[#121216]/95 ring-white/10 shadow-lg'} ring-1 px-5 py-3 rounded-xl flex-1 flex items-center justify-between shadow-2xl pointer-events-auto">
            <div class="flex flex-col">
                <span class="text-[clamp(11px,2.5vw,12px)] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/40'}">Nové konto</span>
                <span class="font-black text-[clamp(14px,3vw,16px)] tracking-tighter {parseFloat(app.realKonto) < 0 ? (app.lightMode ? 'text-rose-600' : 'text-red-400') : (app.lightMode ? 'text-indigo-600' : 'text-indigo-400')}">{app.realKonto} Kč</span>
            </div>
            <button onclick={handleSaveOptimistic} disabled={app.loadingStrava || buttonState === 'saved'} class="btn {buttonState === 'saved' ? 'bg-emerald-500 text-white' : 'btn-primary'} px-5 disabled:opacity-70">
                {#if buttonState === 'saved'}
                    <svg class="w-4 h-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>
                    Uloženo
                {:else if app.loadingStrava}
                    <svg class="animate-spin w-4 h-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    Ukládám
                {:else}
                    Uložit ({app.stravaChangesCount})
                {/if}
            </button>
        </div>
    </div>
{/if}
