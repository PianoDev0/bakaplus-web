<script lang="ts">
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { tick } from 'svelte';
    import { FlipLayoutEngine, animateTaskCardPulse } from '$lib/animationEngine';
    import { longPress } from '$lib/longPress';
    import NoSchoolPreview from '$lib/components/NoSchoolPreview.svelte';

    let searchQuery = $state('');
    let currentFilter = $derived(app.homeworksTab);
    let visibleHistoryCount = $state(45);
    let scrollContainer: HTMLElement;
    let listWrapper = $state<HTMLElement>();

    let optimisticOverrides = $state<Record<string, boolean>>({});
    const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const flipEngine = new FlipLayoutEngine();

    function handleTaskClick(e: MouseEvent, hw: any) {
        if (hw._locked ?? app.isTaskLocked(hw.deadline)) return;

        const existingTimer = pendingTimers.get(hw.id);
        if (existingTimer) {
            clearTimeout(existingTimer);
            pendingTimers.delete(hw.id);
        }

        const committedDone = app.completedTasksSet.has(hw.id);
        const currentVisualDone = optimisticOverrides[hw.id] ?? committedDone;
        const nextDone = !currentVisualDone;

        optimisticOverrides[hw.id] = nextDone;
        animateTaskCardPulse(e.currentTarget as HTMLElement, nextDone);
        app.triggerTaskFeedback(nextDone);

        const timer = setTimeout(async () => {
            pendingTimers.delete(hw.id);
            flipEngine.capture(listWrapper);
            delete optimisticOverrides[hw.id];
            if (app.completedTasksSet.has(hw.id) !== nextDone) {
                app.toggleTask(hw.id, true);
            }
            await tick();
            flipEngine.play(listWrapper, `hw-${hw.id}`);
        }, 90);

        pendingTimers.set(hw.id, timer);
    }

    let groupedTasks = $derived.by(() => {
        const active = app.rawActiveHomeworks || [];
        const doneSet = app.completedTasksSet;
        const q = searchQuery.trim().toLowerCase();

        const groups: { dnes: any[]; zitra: any[]; pozdeji: any[]; hotovo: any[] } = {
            dnes: [],
            zitra: [],
            pozdeji: [],
            hotovo: []
        };

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayTs = today.getTime();
        const tomorrowTs = todayTs + 86400000;

        for (let i = 0; i < active.length; i++) {
            const hw = active[i];
            if (q !== '' && !hw._search.includes(q)) continue;

            const isDone = doneSet.has(hw.id);
            if (currentFilter === 'pending' && isDone) continue;
            if (currentFilter === 'done' && !isDone) continue;

            if (isDone) {
                groups.hotovo.push(hw);
                continue;
            }

            const dlTs = hw._dayMidnight;
            if (dlTs === todayTs) groups.dnes.push(hw);
            else if (dlTs === tomorrowTs) groups.zitra.push(hw);
            else groups.pozdeji.push(hw);
        }
        return groups;
    });

    let filteredHistory = $derived.by(() => {
        if (currentFilter !== 'history') return [];
        const historyTasks = app.groupedHistoryHomeworks || [];
        const q = searchQuery.trim().toLowerCase();
        if (q === '') return historyTasks;

        const result: [string, any[]][] = [];
        for (const [term, tasks] of historyTasks) {
            const fTasks = tasks.filter((t: any) => t._search ? t._search.includes(q) : (t.subject.toLowerCase().includes(q) || t.text.toLowerCase().includes(q)));
            if (fTasks.length > 0) {
                result.push([term, fTasks]);
            }
        }
        return result;
    });

    let historyViewData = $derived.by(() => {
        if (currentFilter !== 'history') {
            return { groups: [] as [string, any[]][], shownCount: 0, totalCount: 0, remainingCount: 0 };
        }
        const groups: [string, any[]][] = [];
        let totalCount = 0;
        let shownCount = 0;
        const limit = visibleHistoryCount;

        for (let i = 0; i < filteredHistory.length; i++) {
            const [term, tasks] = filteredHistory[i];
            totalCount += tasks.length;
            if (shownCount < limit) {
                const take = Math.min(tasks.length, limit - shownCount);
                groups.push([term, take === tasks.length ? tasks : tasks.slice(0, take)]);
                shownCount += take;
            }
        }

        return {
            groups,
            shownCount,
            totalCount,
            remainingCount: Math.max(0, totalCount - shownCount)
        };
    });

    $effect(() => {
        searchQuery;
        currentFilter;
        visibleHistoryCount = 45;
    });

    function handleScroll() {
        if (currentFilter === 'history' && scrollContainer) {
            const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
            const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

            if (distanceFromBottom < 1800 && historyViewData.remainingCount > 0) {
                visibleHistoryCount = Math.min(visibleHistoryCount + 45, historyViewData.totalCount);
            }
        }
    }
    function openHomeworkContextMenu(hw: any, isDone: boolean, deadlineLabel: string) {
        const locked = hw._locked ?? app.isTaskLocked(hw.deadline);
        const items: ContextMenuItem[] = [];
        if (!locked) {
            items.push({
                label: isDone ? 'Vrátit mezi nedokončené' : 'Označit jako hotové',
                icon: 'check',
                tone: isDone ? 'default' : 'success',
                onSelect: () => {
                    const nextDone = !app.completedTasksSet.has(hw.id);
                    app.toggleTask(hw.id, true);
                    app.triggerTaskFeedback(nextDone);
                }
            });
        }
        items.push(
            {
                label: 'Zkopírovat zadání úkolu',
                icon: 'copy',
                onSelect: () => void app.copyToClipboard(`${hw.subject}: ${hw.text}`, 'Zadání úkolu zkopírováno')
            },
            {
                label: `Filtrovat předmět ${hw.subject}`,
                icon: 'filter',
                tone: 'primary',
                onSelect: () => {
                    searchQuery = hw.subject || '';
                }
            }
        );
        app.openContextMenu({
            title: hw.subject || 'Domácí úkol',
            subtitle: deadlineLabel || hw.text,
            items
        });
    }
</script>

{#snippet taskCard(hw: any, dimCard: boolean = false)}
    {@const isDone = optimisticOverrides[hw.id] ?? app.completedTasksSet.has(hw.id)}
    {@const dl = app.getDeadlineInfo(hw.deadline, isDone)}
    <button
        use:longPress={() => openHomeworkContextMenu(hw, isDone, dl.text)}
        data-flip-id="hw-{hw.id}"
        disabled={hw._locked}
        onclick={(e) => handleTaskClick(e, hw)}
        class="w-full {app.lightMode ? 'bg-white hover:bg-black/[0.02] border border-black/5' : 'surface-card surface-card-interactive'} rounded-xl py-2.5 px-3 flex items-start gap-2.5 text-left group {dimCard ? 'opacity-80' : ''}"
    >
        <div
            data-check-circle
            class="mt-0.5 shrink-0 w-4 h-4 rounded-full border-[2px] flex items-center justify-center transition-colors duration-150 {isDone ? 'border-green-500 bg-green-500/20 text-green-500' : (app.lightMode ? 'border-black/25 group-hover:border-black/45' : 'border-white/20 group-hover:border-white/40')}"
        >
            {#if isDone}
                <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            {/if}
        </div>
        <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between mb-0.5 w-full gap-2 {isDone ? 'opacity-70' : ''}">
                <h3 class="text-[13px] sm:text-[14px] font-bold leading-tight truncate flex items-center gap-1.5 {app.lightMode ? 'text-zinc-900' : 'text-white'} {isDone ? 'opacity-60 line-through' : ''}">
                    <svg class="opacity-40 shrink-0" xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                    {hw.subject}
                </h3>
                <div class="shrink-0">{@html `<span class="${dl.classes}">${dl.text}</span>`}</div>
            </div>
            <p class="text-[11.5px] font-medium leading-snug break-words {app.lightMode ? 'text-zinc-600' : 'text-white/60'} {isDone ? 'opacity-50' : ''}">{@html hw.text}</p>
        </div>
    </button>
{/snippet}

<div bind:this={scrollContainer} class="col-start-1 row-start-1 w-full h-full flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)] md:pb-24 z-10" onscroll={handleScroll}>
    <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.75rem);"></div>

    <div class="px-3 w-full max-w-4xl mx-auto space-y-2.5">

        {#if !app.loading && !app.hasLinkedSchoolAccount}
            <NoSchoolPreview
                title="Připoj si školní účet pro domácí úkoly"
                subtitle="Po připojení Bakalářů nebo EduPage se ti automaticky sesynchronizují zadané úkoly, termíny odevzdání i archiv."
                previewItems={[
                    { label: 'Matematika – Kvadratické rovnice', value: 'Zítra' },
                    { label: 'Anglický jazyk – Workbook p. 42', value: 'Hotovo' },
                    { label: 'Fyzika – Laboratorní protokol', value: 'Za 3 dny' }
                ]}
            />
        {:else}
        <div class="relative flex items-center w-full z-20">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="absolute left-3 {app.lightMode ? 'text-zinc-400' : 'text-white/45'}"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input type="text" bind:value={searchQuery} placeholder="Hledat v úkolech..." class="w-full pl-9 pr-3.5 py-2 outline-none text-[13px] font-bold transition-colors shadow-sm {app.lightMode ? 'bg-white rounded-xl ring-1 ring-inset ring-black/5 text-zinc-900 placeholder:text-zinc-400 focus:ring-blue-500/35' : 'surface-card text-white placeholder:text-white/40 focus:ring-blue-500/40'}" />
        </div>

        {#if app.loading && (!app.data || !app.data.homeworksList)}
            <div class="flex flex-col gap-2 w-full">
                {#each Array(5) as _}
                <div class="py-2.5 px-3 rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} flex flex-col gap-1.5 border-0 ring-1 ring-inset ring-white/5">
                    <div class="h-3 w-1/4 rounded-full {app.lightMode ? 'bg-black/15' : 'bg-white/10'}"></div>
                    <div class="flex gap-2.5 items-start">
                        <div class="w-4 h-4 shrink-0 rounded-full {app.lightMode ? 'bg-black/15' : 'bg-white/10'} mt-0.5"></div>
                        <div class="flex-1 space-y-1.5 mt-0.5">
                            <div class="h-2.5 w-11/12 rounded-full {app.lightMode ? 'bg-black/15' : 'bg-white/10'}"></div>
                            <div class="h-2 w-3/4 rounded-full {app.lightMode ? 'bg-black/15' : 'bg-white/10'}"></div>
                        </div>
                    </div>
                </div>
                {/each}
            </div>
        {:else}
            <div bind:this={listWrapper} class="relative w-full">
                {#key currentFilter}
                <div class="w-full {app.subSlideDirection === 1 ? 'anim-enter-right' : 'anim-enter-left'}">

                    {#if currentFilter !== 'history'}
                        {#if groupedTasks.dnes.length > 0}
                        <div data-flip-id="sec-dnes" class="space-y-1.5 mb-3">
                            <h2 class="text-[12px] font-bold px-1 flex items-center gap-1.5 {app.lightMode ? 'text-orange-600' : 'text-orange-400'}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                                Dnes
                            </h2>
                            {#each groupedTasks.dnes as hw (hw.id)}
                                {@render taskCard(hw, false)}
                            {/each}
                        </div>
                        {/if}

                        {#if groupedTasks.zitra.length > 0}
                        <div data-flip-id="sec-zitra" class="space-y-1.5 mb-3">
                            <h2 class="text-[12px] font-bold px-1 flex items-center gap-1.5 {app.lightMode ? 'text-blue-600' : 'text-blue-400'}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                Zítra
                            </h2>
                            {#each groupedTasks.zitra as hw (hw.id)}
                                {@render taskCard(hw, true)}
                            {/each}
                        </div>
                        {/if}

                        {#if groupedTasks.pozdeji.length > 0}
                        <div data-flip-id="sec-pozdeji" class="space-y-1.5 mb-3">
                            <h2 class="text-[12px] font-bold px-1 flex items-center gap-1.5 {app.lightMode ? 'text-purple-600' : 'text-purple-400'}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>
                                Později
                            </h2>
                            {#each groupedTasks.pozdeji as hw (hw.id)}
                                {@render taskCard(hw, false)}
                            {/each}
                        </div>
                        {/if}

                        {#if groupedTasks.hotovo.length > 0}
                        <div data-flip-id="sec-hotovo" class="space-y-1.5 mb-3 opacity-75">
                            <h2 class="text-[12px] font-bold px-1 flex items-center gap-1.5 {app.lightMode ? 'text-emerald-600' : 'text-emerald-400'}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                                Nedávno dokončené
                            </h2>
                            {#each groupedTasks.hotovo as hw (hw.id)}
                                {@render taskCard(hw, true)}
                            {/each}
                        </div>
                        {/if}
                    {/if}

{#if currentFilter === 'history' && historyViewData.shownCount > 0}
    <div class="space-y-3 mt-1">
        {#each historyViewData.groups as [termLabel, tasks] (termLabel)}
            <div class="flex items-center gap-2 pt-1 px-1">
                <div class="h-px flex-1 {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                <span class="text-[11px] font-semibold flex items-center gap-1.5 {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M3 15h6"/><path d="M3 18h6"/><path d="M3 21h6"/></svg>
                    {termLabel}
                </span>
                <div class="h-px flex-1 {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
            </div>
            <div class="space-y-1.5">
                {#each tasks as hw (hw.id)}
                    {@const isDone = app.completedTasksSet.has(hw.id)}
                    <button disabled={true} class="cv-item w-full {app.lightMode ? 'bg-white ring-1 ring-inset ring-black/5 shadow-sm' : 'surface-card'} rounded-xl py-2.5 px-3 flex items-start gap-2.5 text-left cursor-default opacity-85">
                        <div class="mt-0.5 shrink-0 w-4 h-4 rounded-full border-[2px] flex items-center justify-center {isDone ? 'border-green-500 text-green-500 bg-green-500/10' : 'border-red-500/60 text-red-500/90 bg-red-500/10'}">
                            {#if isDone}
                                <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                            {:else}
                                <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            {/if}
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between mb-0.5 w-full gap-2">
                                <h3 class="text-[13px] sm:text-[14px] font-bold leading-tight truncate flex items-center gap-1.5 {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                                    <svg class="opacity-40 shrink-0" xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                                    {hw.subject}
                                </h3>
                                <span class="text-[10px] font-bold flex items-center gap-1 {app.lightMode ? 'text-zinc-500 bg-black/5' : 'text-white/45 bg-white/5'} ml-auto shrink-0 px-2 py-0.5 rounded-md">
                                    {hw._formattedDate || new Date(hw.deadline).toLocaleDateString('cs-CZ')}
                                </span>
                            </div>
                            <p class="text-[11.5px] font-medium leading-snug break-words {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">{@html hw.text}</p>
                        </div>
                    </button>
                {/each}
            </div>
        {/each}
    </div>
{/if}

                    {#if Object.values(groupedTasks).every(arr => arr.length === 0) && currentFilter !== 'history' || (currentFilter === 'history' && historyViewData.shownCount === 0)}
                    <div class="text-center py-10 px-4 mt-4 flex flex-col items-center justify-center">
                        {#if searchQuery !== ''}
                            <div class="w-14 h-14 icon-squircle {app.lightMode ? 'bg-black/5 text-black/40' : 'bg-white/5 text-white/40'} flex items-center justify-center mb-3 ring-1 ring-inset shadow-inner">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="9" y1="9" x2="13" y2="13"/><line x1="13" y1="9" x2="9" y2="13"/></svg>
                            </div>
                            <h3 class="text-[15px] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Nenalezeny žádné úkoly</h3>
                            <p class="text-[12px] font-medium mt-1.5 {app.lightMode ? 'text-black/50' : 'text-white/40'}">Pro výraz "{searchQuery}" jsme nic nenašli.</p>
                        {:else}
                            <div class="w-16 h-16 icon-squircle {app.lightMode ? 'bg-emerald-100 text-emerald-600' : 'bg-emerald-500/15 text-emerald-400'} flex items-center justify-center mb-4">
                                <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.5 3H6c-1.1 0-2 .9-2 2v5.71c0 3.83 2.95 7.18 6.78 7.29 3.96.12 7.22-3.06 7.22-7v-1h.5c1.93 0 3.5-1.57 3.5-3.5S20.43 3 18.5 3zM16 5v3H6V5h10zm2.5 3H18V5h.5c.83 0 1.5.67 1.5 1.5S19.33 8 18.5 8zM4 19h16v2H4v-2z"/></svg>
                            </div>
                            <h3 class="text-[15px] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Máš čistý stůl!</h3>
                            <p class="text-[12px] font-medium mt-1.5 leading-relaxed max-w-[220px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">
                                Všechny úkoly máš hotové. Můžeš si dát nohy nahoru.
                            </p>
                        {/if}
                    </div>
                    {/if}

                </div>
                {/key}
            </div>
        {/if}
        {/if}
    </div>
</div>
