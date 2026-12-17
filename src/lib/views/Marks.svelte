<script lang="ts">
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { haptic, waapiExpandIn, waapiDropdownIn, waapiDropdownOut } from '$lib/animationEngine';
    import { longPress } from '$lib/longPress';
    import NoSchoolPreview from '$lib/components/NoSchoolPreview.svelte';

    let visibleRecentCount = $state(30);
    let scrollEl: HTMLDivElement;
    let visibleSubjects = $derived(
        (app.filteredSubjects || []).filter((s: any) => app.selectedSub === 'Vše' || s.subjectName === app.selectedSub)
    );

    $effect(() => {
        app.marksTab;
        visibleRecentCount = 30;
    });

    function onMarksScroll() {
        if (app.marksTab === 'recent' && scrollEl) {
            const remaining = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
            if (remaining < 900 && visibleRecentCount < app.allMarksSorted.length) {
                visibleRecentCount = Math.min(visibleRecentCount + 30, app.allMarksSorted.length);
            }
        }
    }

    function toggleSubject(subjectName: string) {
        haptic('tick');
        app.expandedSubject = app.expandedSubject === subjectName ? null : subjectName;
    }

    function openSubjectContextMenu(subject: any) {
        const isExpanded = app.expandedSubject === subject.subjectName;
        const avg = app.getSubjectAverage(subject);
        const hasEdits =
            (app.excludedMarks[subject.subjectName] && app.excludedMarks[subject.subjectName].length > 0) ||
            (app.simulations[subject.subjectName] && app.simulations[subject.subjectName].length > 0);
        const items: ContextMenuItem[] = [
            {
                label: isExpanded ? 'Sbalit předmět' : 'Rozbalit předmět',
                icon: 'open',
                tone: 'primary',
                onSelect: () => {
                    app.expandedSubject = isExpanded ? null : subject.subjectName;
                }
            }
        ];
        if (!subject.isPointsOnly) {
            items.push({
                label: app.editMarksMode[subject.subjectName] ? 'Ukončit vyškrtávání známek' : 'Režim vyškrtávání známek',
                icon: 'calc',
                onSelect: () => {
                    app.expandedSubject = subject.subjectName;
                    app.editMarksMode[subject.subjectName] = !app.editMarksMode[subject.subjectName];
                }
            });
            if (hasEdits) {
                items.push({
                    label: 'Resetovat simulace a škrty',
                    icon: 'refresh',
                    tone: 'danger',
                    onSelect: () => {
                        app.excludedMarks[subject.subjectName] = [];
                        app.simulations[subject.subjectName] = [];
                    }
                });
            }
        }
        items.push({
            label: 'Zkopírovat průměr předmětu',
            sublabel: `${subject.subjectName}: ${avg}`,
            icon: 'copy',
            onSelect: () => void app.copyToClipboard(`${subject.subjectName}: průměr ${avg}`, 'Průměr zkopírován')
        });
        app.openContextMenu({
            title: subject.subjectName,
            subtitle: `Průměr ${avg} · ${subject.marks.length} hodnocení`,
            items
        });
    }

    function getSubjectIconStyle(subjectName: string) {
        const n = (subjectName || '').toLowerCase();
        if (n.includes('mat') || n.includes('fyz')) return { bg: 'bg-blue-500/10', text: 'text-blue-500', dot: 'bg-blue-500', ring: 'ring-blue-500/20', icon: 'calculator' };
        if (n.includes('čes') || n.includes('lit') || n.includes('jazyk')) return { bg: 'bg-red-500/10', text: 'text-red-500', dot: 'bg-red-500', ring: 'ring-red-500/20', icon: 'book' };
        if (n.includes('děj') || n.includes('his')) return { bg: 'bg-amber-500/10', text: 'text-amber-500', dot: 'bg-amber-500', ring: 'ring-amber-500/20', icon: 'history' };
        if (n.includes('ang') || n.includes('něm') || n.includes('rus') || n.includes('fra') || n.includes('špa')) return { bg: 'bg-green-500/10', text: 'text-green-500', dot: 'bg-green-500', ring: 'ring-green-500/20', icon: 'globe' };
        if (n.includes('bio') || n.includes('přír') || n.includes('pří') || n.includes('che')) return { bg: 'bg-emerald-500/10', text: 'text-emerald-500', dot: 'bg-emerald-500', ring: 'ring-emerald-500/20', icon: 'leaf' };
        if (n.includes('inf') || n.includes('výp') || n.includes('it')) return { bg: 'bg-purple-500/10', text: 'text-purple-500', dot: 'bg-purple-500', ring: 'ring-purple-500/20', icon: 'code' };
        if (n.includes('tě') || n.includes('tv') || n.includes('spor')) return { bg: 'bg-orange-500/10', text: 'text-orange-500', dot: 'bg-orange-500', ring: 'ring-orange-500/20', icon: 'activity' };
        if (n.includes('zem')) return { bg: 'bg-cyan-500/10', text: 'text-cyan-500', dot: 'bg-cyan-500', ring: 'ring-cyan-500/20', icon: 'map' };
        return { bg: 'bg-indigo-500/10', text: 'text-indigo-500', dot: 'bg-indigo-500', ring: 'ring-indigo-500/20', icon: 'book' };
    }
</script>

<div bind:this={scrollEl} class="col-start-1 row-start-1 w-full h-full flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+9.5rem)] md:pb-24 z-10" onscroll={onMarksScroll}>
    <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.75rem);"></div>
    <div class="px-3 w-full max-w-4xl mx-auto space-y-3">

        {#if !app.loading && !app.hasLinkedSchoolAccount}
            <NoSchoolPreview
                title="Připoj si školní účet pro zobrazení známek"
                subtitle="Po připojení Bakalářů nebo EduPage uvidíš přehled předmětů, vážené průměry, simulátor známek i historii vysvědčení."
                previewItems={[
                    { label: 'Matematika', value: '1.40' },
                    { label: 'Český jazyk', value: '1.75' },
                    { label: 'Anglický jazyk', value: '1.20' }
                ]}
            />
        {:else if app.loading && (!app.data || !app.data.marks)}
            <div class="skeleton-group flex flex-col flex-1 min-h-0 gap-2 w-full overflow-hidden">
                <div class="flex items-center gap-2 mb-0.5">
                    <div class="h-12 w-full rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} border-0 ring-1 ring-inset ring-white/5"></div>
                </div>
                <div class="flex flex-col gap-2 w-full mt-1">
                    {#each Array(6) as _}
                    <div class="w-full h-[54px] rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} flex justify-between items-center px-3 border-0 ring-1 ring-inset ring-white/5">
                        <div class="flex items-center gap-3 w-1/2">
                            <div class="w-8 h-8 rounded-lg {app.lightMode ? 'bg-black/10' : 'bg-white/10'} shrink-0"></div>
                            <div class="flex flex-col gap-1.5 flex-1">
                                <div class="h-3 w-4/5 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                                <div class="h-2 w-1/2 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'} opacity-50"></div>
                            </div>
                        </div>
                        <div class="w-10 h-6 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'} shrink-0"></div>
                    </div>
                    {/each}
                </div>
            </div>
        {:else}
            <div class="w-full">
                <div class="w-full {app.marksTab === 'subjects' ? (app.subSlideDirection === 1 ? 'anim-enter-right' : 'anim-enter-left') : ''}" class:hidden={app.marksTab !== 'subjects'}>
                    <div class="relative z-40 mb-3">
                        <button onclick={() => { haptic('tick'); app.isSubjectDropdownOpen = !app.isSubjectDropdownOpen; }} class="w-full {app.lightMode ? 'bg-white rounded-xl border border-black/5' : 'surface-card surface-card-interactive'} p-2.5 sm:p-3 flex justify-between items-center">
                            <div class="flex items-center gap-2.5">
                                <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20 shrink-0">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                                </div>
                                <div class="text-left">
                                    <span class="text-[10px] sm:text-[11px] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/50'} block leading-tight">Předmět</span>
                                    <span class="text-[14px] sm:text-[15px] font-bold {app.lightMode ? 'text-black' : 'text-white'} leading-tight">{app.selectedSub === 'Vše' ? 'Všechny předměty' : app.selectedSub}</span>
                                </div>
                            </div>
                            <div class="w-6 h-6 sm:w-7 sm:h-7 rounded-full {app.lightMode ? 'bg-black/5 text-black/60' : 'bg-white/5 text-white/60'} flex items-center justify-center">
                                <svg class="transition-transform duration-150 {app.isSubjectDropdownOpen ? 'rotate-180' : ''}" xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="6 9 12 15 18 9"/>
                                </svg>
                            </div>
                        </button>

                        {#if app.isSubjectDropdownOpen}
                        <div role="presentation" class="fixed inset-0 z-40" onclick={() => app.isSubjectDropdownOpen = false}></div>
                        <div in:waapiDropdownIn out:waapiDropdownOut class="absolute top-full left-0 right-0 mt-1.5 {app.lightMode ? 'bg-white rounded-xl shadow-lg border border-black/5' : 'surface-card'} overflow-hidden max-h-[60vh] overflow-y-auto no-scrollbar smooth-scroll flex flex-col z-50 overscroll-contain">
                            <button onclick={() => { haptic('tick'); app.selectedSub = 'Vše'; app.expandedSubject = null; app.isSubjectDropdownOpen = false; }} class="py-2.5 px-3 sm:py-3 sm:px-3.5 text-left border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} transition-colors flex items-center solid-no-blur gap-2.5 {app.selectedSub === 'Vše' ? 'bg-indigo-500/10 text-indigo-500' : (app.lightMode ? 'text-black/80' : 'text-white/80')}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                                <span class="text-[13px] sm:text-[14px] font-black">Všechny předměty</span>
                            </button>
                            {#each app.subjectsListWithCount as sub}
                            <button onclick={() => { haptic('tick'); app.selectedSub = sub.name; app.expandedSubject = sub.name; app.isSubjectDropdownOpen = false; }} class="py-2.5 px-3 sm:py-3 sm:px-3.5 solid-no-blur text-left border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} flex justify-between items-center transition-colors {app.selectedSub === sub.name ? 'bg-indigo-500/10 text-indigo-500' : (app.lightMode ? 'text-black/80' : 'text-white/80')}">
                                <span class="text-[13px] sm:text-[14px] font-black truncate pr-4">{sub.name}</span>
                                <span class="text-[10px] sm:text-[11px] font-black {app.selectedSub === sub.name ? 'bg-indigo-500/20 text-indigo-500' : (app.lightMode ? 'bg-black/5 text-black/50' : 'bg-white/5 text-white/50')} px-1.5 py-0.5 rounded-md">{sub.count}</span>
                            </button>
                            {/each}
                        </div>
                        {/if}
                    </div>

                    <div class="space-y-2">
                        {#if visibleSubjects.length === 0}
                            {#if app.isNotificationLoading}
                            <div class="space-y-2">
                                {#each Array(3) as _}
                                <div class="w-full h-[54px] rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} flex justify-between items-center px-3">
                                    <div class="flex items-center gap-3 w-1/2">
                                        <div class="w-8 h-8 rounded-lg {app.lightMode ? 'bg-black/10' : 'bg-white/10'} shrink-0"></div>
                                        <div class="flex flex-col gap-1.5 flex-1">
                                            <div class="h-3 w-4/5 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                                            <div class="h-2 w-1/2 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'} opacity-50"></div>
                                        </div>
                                    </div>
                                    <div class="w-10 h-6 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'} shrink-0"></div>
                                </div>
                                {/each}
                            </div>
                            {:else}
                            <div class="anim-fade text-center py-16 opacity-70 mt-2 flex flex-col items-center">
                                <div class="w-16 h-16 rounded-full bg-indigo-500/10 {app.lightMode ? 'text-indigo-500' : 'text-indigo-400'} flex items-center justify-center mb-4 border border-indigo-500/20">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                                </div>
                                <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádné známky</h3>
                                <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Vyber jiný předmět nebo počkej na nové hodnocení od učitelů.</p>
                            </div>
                            {/if}
                        {:else}
                        <div class="space-y-2 no-blur-list">
                            {#each visibleSubjects as subject (subject.subjectName)}
                                {@const iconStyle = getSubjectIconStyle(subject.subjectName)}

                                <div class="cv-item {app.lightMode ? 'bg-white rounded-xl border border-black/5' : 'surface-card'} overflow-hidden {app.highlightedSubject === subject.subjectName ? 'border-indigo-500' : ''} relative">

                                    <button use:longPress={() => openSubjectContextMenu(subject)} onclick={() => toggleSubject(subject.subjectName)} class="w-full py-2.5 px-3 text-left flex justify-between items-center active:bg-black/5 transition-colors relative z-10">
                                        <div class="flex items-center gap-2.5 sm:gap-3">
                                            <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-lg {iconStyle.bg} {iconStyle.text} flex items-center justify-center shrink-0">
                                                {#if iconStyle.icon === 'calculator'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>
                                                {:else if iconStyle.icon === 'history'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>
                                                {:else if iconStyle.icon === 'globe'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
                                                {:else if iconStyle.icon === 'leaf'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19.2 2.96c.5 1.06 1.06 2.17 1.06 4.04 0 5-4 9-9 9Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6"/></svg>
                                                {:else if iconStyle.icon === 'code'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                                                {:else if iconStyle.icon === 'activity'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                                                {:else if iconStyle.icon === 'map'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" x2="9" y1="3" y2="18"/><line x1="15" x2="15" y1="6" y2="21"/></svg>
                                                {:else}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                                                {/if}
                                            </div>
                                            <div>
                                                <h3 class="text-[14px] sm:text-[16px] font-black tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{subject.subjectName}</h3>
                                                <p class="text-[11px] sm:text-[12px] font-bold mt-0.5 {app.lightMode ? 'text-black/50' : 'text-white/40'}">{subject.marks.length} {subject.marks.length === 1 ? 'známka' : subject.marks.length > 1 && subject.marks.length < 5 ? 'známky' : 'známek'}</p>
                                            </div>
                                        </div>
                                        <div role="presentation" onclick={(e) => { if(app.isPrivacyBlurred) { e.stopPropagation(); app.isPrivacyBlurred = false; } }} class="px-2.5 py-1 rounded-lg {(app.simulations[subject.subjectName] || []).length > 0 ? 'bg-indigo-500 text-white' : (app.lightMode ? 'bg-black/5 text-black/80' : 'bg-white/5 text-white')} text-[13px] sm:text-[14px] font-black {app.isPrivacyBlurred ? 'blur-md opacity-30 select-none cursor-pointer' : ''}">
                                            {app.getSubjectAverage(subject)}
                                        </div>
                                    </button>

                                    {#if app.expandedSubject === subject.subjectName}
                                    <div in:waapiExpandIn class="px-2.5 pb-2.5 border-t {app.lightMode ? 'border-slate-100' : 'border-white/5'} pt-2.5 space-y-2 relative z-10">
                                        {#if !subject.isPointsOnly}
                                        <div class="{app.lightMode ? 'bg-slate-100/80 border border-slate-200/80' : 'bg-[#18181b]/80 border border-white/5'} rounded-xl p-3 relative overflow-hidden">
                                             <div class="flex items-center justify-between mb-2.5 z-30 relative">
                                                <h4 class="text-[12px] font-bold {app.lightMode ? 'text-slate-700' : 'text-white/80'} flex items-center gap-1.5">
                                                    <div class="p-1 rounded-md bg-indigo-500/20 text-indigo-500">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/></svg>
                                                    </div>
                                                    Předvídač
                                                </h4>
                                                <div class="flex items-center gap-1.5">
                                                    {#if (app.excludedMarks[subject.subjectName] && app.excludedMarks[subject.subjectName].length > 0) || (app.simulations[subject.subjectName] && app.simulations[subject.subjectName].length > 0)}
                                                    <button onclick={() => { haptic('light'); app.excludedMarks[subject.subjectName] = []; app.simulations[subject.subjectName] = []; }} class="px-2 py-1 rounded-lg text-[10px] font-bold bg-red-500/10 text-red-500 border border-red-500/20 active:scale-95 transition-transform flex items-center gap-1">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                                                        Reset
                                                    </button>
                                                    {/if}
                                                    <button onclick={() => { haptic('tick'); app.editMarksMode[subject.subjectName] = !app.editMarksMode[subject.subjectName]; }} class="px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors border {app.editMarksMode[subject.subjectName] ? 'bg-indigo-500 text-white border-indigo-500' : (app.lightMode ? 'bg-white text-slate-700 border-slate-200' : 'bg-white/5 text-white/90 border-white/10')} active:scale-95 flex items-center gap-1">
                                                        {#if app.editMarksMode[subject.subjectName]}
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                                                            Hotovo
                                                        {:else}
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                                                            Vyškrtat
                                                        {/if}
                                                    </button>
                                                </div>
                                             </div>

                                            {#if app.editMarksMode[subject.subjectName]}
                                            <div class="anim-fade bg-indigo-500/10 p-2.5 rounded-lg border border-indigo-500/20 mb-2 flex items-start gap-2">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-500 shrink-0 mt-0.5"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
                                                <p class="text-[12px] font-medium {app.lightMode ? 'text-indigo-800' : 'text-indigo-200'} leading-snug">
                                                    Kliknutím na známky v seznamu je dočasně <strong>vyškrtneš</strong> z průměru.
                                                </p>
                                            </div>
                                            {:else}
                                            <div class="anim-fade">
                                                <div class="flex flex-col gap-1 z-30 relative">
                                                    <label class="text-[10.5px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/40'} px-0.5">Přidat známku</label>
                                                    <div class="flex gap-1.5 overflow-x-auto no-scrollbar py-1 -mx-1 px-1 smooth-scroll">
                                                        {#each [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as g}
                                                        <button onclick={() => { haptic('tick'); app.simGrade = g.toString(); }} class="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-[14px] font-bold transition-transform active:scale-90 {app.simGrade === g.toString() ? 'bg-indigo-500 text-white scale-105' : (app.lightMode ? 'bg-white border border-slate-200 text-slate-800' : 'bg-white/5 border border-white/10 text-white/80')}">
                                                            {g === 1.5 ? '1-' : g === 2.5 ? '2-' : g === 3.5 ? '3-' : g === 4.5 ? '4-' : g}
                                                        </button>
                                                        {/each}
                                                    </div>
                                                </div>
                                                <div class="flex gap-2 items-end mt-2 z-30 relative">
                                                    {#if app.schoolUsesWeights}
                                                    <div class="flex flex-col gap-1 w-14 shrink-0">
                                                        <label class="text-[10.5px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/40'} px-0.5">Váha</label>
                                                        <input type="number" bind:value={app.simWeight} class="w-full {app.lightMode ? 'bg-white border-slate-200 text-slate-900 focus:border-indigo-500' : 'bg-white/5 border-white/10 text-white focus:border-indigo-500'} px-2 py-2 rounded-lg border text-[14px] font-bold text-center outline-none" min="1" />
                                                    </div>
                                                    {/if}
                                                    <button onclick={() => { haptic('light'); app.addSimulation(subject.subjectName); }} class="bg-indigo-600 text-white h-[38px] rounded-lg font-bold flex-1 active:scale-95 transition-transform text-[12px] flex items-center justify-center gap-1.5">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                                                        Simulovat
                                                    </button>
                                                </div>
                                            </div>
                                            {/if}

                                            {#if (app.simulations[subject.subjectName] || []).length > 0}
                                            <div class="flex flex-wrap gap-1.5 mt-2.5 pt-2.5 border-t {app.lightMode ? 'border-slate-200/80' : 'border-white/10'}">
                                                {#each app.simulations[subject.subjectName] as sim, i}
                                                <div class="anim-scale-in bg-indigo-500/10 border border-indigo-500/30 {app.lightMode ? 'text-indigo-600' : 'text-indigo-400'} pl-2 pr-1 py-0.5 rounded-md text-[12px] font-black flex items-center gap-1">
                                                    <span>{sim.grade === 1.5 ? '1-' : sim.grade === 2.5 ? '2-' : sim.grade === 3.5 ? '3-' : sim.grade === 4.5 ? '4-' : sim.grade} {#if app.schoolUsesWeights}<span class="opacity-60 text-[9px] font-bold">(v. {sim.weight})</span>{/if}</span>
                                                    <button onclick={() => { haptic('tick'); app.removeSimulation(subject.subjectName, i); }} class="w-5 h-5 flex items-center justify-center opacity-60 hover:opacity-100 rounded-md">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                                                    </button>
                                                </div>
                                                {/each}
                                            </div>
                                            {/if}
                                        </div>
                                        {/if}

                                        <div class="flex flex-col gap-1.5">
                                            {#if app.isNotificationLoading && (app.expandedSubject === subject.subjectName || app.highlightedSubject === subject.subjectName)}
                                                <div class="w-full rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/[0.04]'} py-2 px-3 flex items-center gap-3">
                                                    <div class="w-10 h-10 shrink-0 rounded-lg {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                                                    <div class="flex-1 min-w-0 flex flex-col gap-1.5">
                                                        <div class="h-3 w-2/3 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                                                        <div class="h-2 w-1/3 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'} opacity-50"></div>
                                                    </div>
                                                </div>
                                            {/if}

                                            {#each subject.marks as mark, idx (`${subject.subjectName}_${idx}_${mark.date}`)}
                                            {@const isHighlighted = app.isMarkHighlighted(subject.subjectName, mark)}
                                            <button
                                                data-highlighted-mark={isHighlighted ? "true" : undefined}
                                                id={isHighlighted ? "highlighted-mark" : undefined}
                                                onclick={() => { if(app.isPrivacyBlurred) { haptic('light'); app.isPrivacyBlurred = false; return; } if (app.editMarksMode[subject.subjectName]) { haptic('tick'); app.toggleMarkExclusion(subject.subjectName, idx); } else { haptic('light'); app.selectedMark = {...mark, subjectName: subject.subjectName}; } }}
                                                class="w-full rounded-xl {isHighlighted ? 'border-2 border-indigo-500 bg-indigo-500/15' : (app.lightMode ? 'bg-white hover:bg-black/5 border border-black/5' : 'bg-white/[0.04] hover:bg-white/[0.07] border border-white/10')} py-2 px-3 flex items-center gap-3 active:scale-[0.98] transition-transform text-left relative overflow-hidden group {(app.excludedMarks[subject.subjectName] || []).includes(idx) ? 'opacity-40' : ''}"
                                            >

                                                <div class="w-10 h-10 shrink-0 rounded-lg {isHighlighted ? 'bg-indigo-500/20 text-indigo-400' : (app.lightMode ? 'bg-black/5' : 'bg-white/[0.05]')} flex items-center justify-center relative">
                                                    <span class="text-[17px] sm:text-[18px] font-black tracking-tight {app.isPrivacyBlurred ? 'blur-sm opacity-30 select-none' : ''} {app.getMarkColor(mark.grade, mark.isPoints)} relative z-10 leading-none">
                                                        {mark.isPoints ? mark.grade + '%' : mark.grade}
                                                    </span>
                                                    {#if (app.excludedMarks[subject.subjectName] || []).includes(idx)}
                                                        <div class="absolute w-6 h-[2px] bg-red-500 rotate-45 rounded-full z-20"></div>
                                                    {/if}
                                                </div>

                                                <div class="flex-1 min-w-0">
                                                    <div class="flex items-center gap-2">
                                                        <p class="text-[13px] sm:text-[14px] font-bold leading-tight {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate {(app.excludedMarks[subject.subjectName] || []).includes(idx) ? 'line-through decoration-red-500/60 decoration-2' : ''}">{mark.caption || mark.desc}</p>
                                                        {#if isHighlighted}
                                                            <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500 text-white shrink-0">Nová</span>
                                                        {/if}
                                                    </div>
                                                    {#if mark.theme && mark.theme !== (mark.caption || mark.desc)}
                                                        <p class="text-[11px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/50'} truncate mt-0.5 leading-tight">{mark.theme}</p>
                                                    {/if}
                                                    <div class="flex items-center gap-1.5 mt-0.5 text-[10.5px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">
                                                        <span>{mark._formattedDate || 'Dnes'}</span>
                                                        <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                                                        <span>{mark.isPoints ? `Max ${mark.maxPoints}` : `Váha ${app.customWeights[`${subject.subjectName}_${mark.desc}_${mark.date}`] !== undefined ? app.customWeights[`${subject.subjectName}_${mark.desc}_${mark.date}`] : mark.weight}`}</span>
                                                    </div>
                                                </div>
                                                <div class="opacity-30 {app.lightMode ? 'text-black' : 'text-white'} pr-0.5">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                                                </div>
                                            </button>
                                            {/each}
                                        </div>
                                    </div>
                                    {/if}
                                </div>
                            {/each}
                        </div>
                        {/if}
                    </div>
                </div>

                <div class="w-full {app.marksTab === 'recent' ? (app.subSlideDirection === 1 ? 'anim-enter-right' : 'anim-enter-left') : ''}" class:hidden={app.marksTab !== 'recent'}>
                    <div class="space-y-1.5 pt-1">
                        {#if app.isNotificationLoading}
                        <div class="w-full rounded-xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/[0.04]'} py-2 px-3 flex items-center gap-3 mb-1.5">
                            <div class="w-10 h-10 shrink-0 rounded-lg {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                            <div class="flex-1 min-w-0 flex flex-col gap-1.5">
                                <div class="h-2 w-1/4 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                                <div class="h-3 w-2/3 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                                <div class="h-2 w-1/3 rounded-md {app.lightMode ? 'bg-black/10' : 'bg-white/10'} opacity-50"></div>
                            </div>
                        </div>
                        {/if}

                        {#if app.allMarksSorted.length === 0 && !app.isNotificationLoading}
                        <div class="anim-fade text-center py-16 opacity-70 mt-4 flex flex-col items-center">
                            <div class="w-16 h-16 rounded-full bg-indigo-500/10 {app.lightMode ? 'text-indigo-500' : 'text-indigo-400'} flex items-center justify-center mb-4 border border-indigo-500/20">
                                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                            </div>
                            <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Žádné nové známky</h3>
                            <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Zatím nemáš žádné nedávné hodnocení.</p>
                        </div>
                        {:else}
                        {#each app.allMarksSorted.slice(0, visibleRecentCount) as mark}
                        {@const isHighlighted = app.isMarkHighlighted(mark.subjectName, mark)}
                        {@const iconStyle = getSubjectIconStyle(mark.subjectName)}
                        <button
                            data-highlighted-mark={isHighlighted ? "true" : undefined}
                            id={isHighlighted ? "highlighted-mark" : undefined}
                            onclick={() => { if(app.isPrivacyBlurred) { haptic('light'); app.isPrivacyBlurred = false; return; } haptic('light'); app.selectedMark = mark; }}
                            class="cv-item w-full rounded-xl {isHighlighted ? 'border-2 border-indigo-500 bg-indigo-500/15' : (app.lightMode ? 'bg-white hover:bg-black/5 border border-black/5' : 'surface-card surface-card-interactive')} py-2 px-3 flex items-center gap-3 text-left relative overflow-hidden group"
                        >

                            <div class="w-10 h-10 shrink-0 rounded-lg {isHighlighted ? 'bg-indigo-500/20 text-indigo-400' : (app.lightMode ? 'bg-black/5' : 'bg-white/[0.05]')} flex items-center justify-center relative">
                                <span class="text-[17px] sm:text-[18px] font-black tracking-tight {app.isPrivacyBlurred ? 'blur-sm opacity-30 select-none' : ''} {app.getMarkColor(mark.grade, mark.isPoints)} leading-none">
                                    {mark.isPoints ? mark.grade + '%' : mark.grade}
                                </span>
                            </div>

                            <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-1.5 mb-0.5">
                                    <span class="w-1.5 h-1.5 rounded-full {iconStyle.dot} shrink-0"></span>
                                    <span class="text-[11px] font-semibold {iconStyle.text} truncate">{mark.subjectName}</span>
                                </div>
                                <div class="flex items-center gap-2">
                                    <p class="text-[13px] sm:text-[14px] font-bold leading-tight {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate">{mark.caption || mark.desc}</p>
                                    {#if isHighlighted}
                                        <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500 text-white shrink-0">Nová</span>
                                    {/if}
                                </div>
                                {#if mark.theme && mark.theme !== (mark.caption || mark.desc)}
                                    <p class="text-[11px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/50'} truncate mt-0.5 leading-tight">{mark.theme}</p>
                                {/if}
                                <div class="flex items-center gap-1.5 mt-0.5 text-[10.5px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">
                                    <span>{mark._formattedDate || 'Dnes'}</span>
                                    <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                                    <span>{mark.isPoints ? `Max ${mark.maxPoints}` : `Váha ${app.customWeights[`${mark.subjectName}_${mark.desc}_${mark.date}`] !== undefined ? app.customWeights[`${mark.subjectName}_${mark.desc}_${mark.date}`] : mark.weight}`}</span>
                                </div>
                            </div>
                            <div class="opacity-30 {app.lightMode ? 'text-black' : 'text-white'} pr-0.5">
                                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                            </div>
                        </button>
                        {/each}
                        {/if}
                    </div>
                </div>

                <div class="w-full {app.marksTab === 'certificates' ? (app.subSlideDirection === 1 ? 'anim-enter-right' : 'anim-enter-left') : ''}" class:hidden={app.marksTab !== 'certificates'}>
                    <div class="space-y-4 pt-1">
                        {#if !app.data?.certificates || app.data.certificates.length === 0}
                        <div class="anim-fade text-center py-16 opacity-70 mt-4 flex flex-col items-center">
                            <div class="w-16 h-16 rounded-full bg-amber-500/10 {app.lightMode ? 'text-amber-500' : 'text-amber-400'} flex items-center justify-center mb-4 border border-amber-500/20">
                                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
                            </div>
                            <h3 class="text-[clamp(14px,4vw,16px)] font-black tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádná vysvědčení</h3>
                            <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Na konci pololetí zde nalezneš své výsledky.</p>
                        </div>
                        {:else}
                        <div class="space-y-4 no-blur-list">
                            {#each app.groupedCertificates as group (group.grade)}
                            <div class="space-y-2">
                                <div class="flex items-center gap-2.5 px-1.5">
                                    <h3 class="text-[13px] sm:text-[14px] font-black tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">
                                        {group.grade.replace(/\./g, '')}. <span class="{app.lightMode ? 'text-black/40' : 'text-white/40'}">ročník</span>
                                    </h3>
                                    <div class="h-[1px] flex-1 {app.lightMode ? 'bg-black/5' : 'bg-white/10'} rounded-full"></div>
                                </div>

                                <div class="space-y-1.5">
                                    {#each group.semesters as cert (cert.semester)}
                                    {@const avgNum = parseFloat(String(cert.average).replace(',', '.'))}
                                    {@const isHonors = (cert.achievement && cert.achievement.toLowerCase().includes('vyznam')) || (!isNaN(avgNum) && avgNum <= 1.5)}
                                    <button
                                        onclick={() => { haptic('light'); app.selectedCertificate = cert; }}
                                        class="w-full rounded-xl {isHonors ? (app.lightMode ? 'bg-amber-50/60 border border-amber-500/25' : 'bg-amber-500/[0.04] border border-amber-500/20') : (app.lightMode ? 'bg-white border border-black/5' : 'surface-card surface-card-interactive')} py-2.5 px-3 flex items-center gap-3 active:scale-[0.98] transition-transform text-left relative overflow-hidden group"
                                    >
                                        <div class="w-11 h-11 shrink-0 rounded-lg {isHonors ? (app.lightMode ? 'bg-amber-500/15 text-amber-800' : 'bg-amber-500/15 text-amber-400') : (app.lightMode ? 'bg-indigo-500/10 text-indigo-700' : 'bg-indigo-500/10 text-indigo-400')} flex flex-col items-center justify-center relative">
                                            <span class="text-[17px] sm:text-[18px] font-black tracking-tight leading-none">
                                                {cert.average}
                                            </span>
                                            <span class="text-[9px] font-medium opacity-60 leading-none mt-0.5">
                                                průměr
                                            </span>
                                        </div>

                                        <div class="flex-1 min-w-0">
                                            <div class="flex items-center gap-2">
                                                <h4 class="text-[13px] sm:text-[14px] font-bold leading-tight {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate">
                                                    {String(cert.semester).replace(/\./g, '')}. pololetí
                                                </h4>
                                                {#if cert.schoolYear}
                                                    <span class="text-[10px] font-bold {app.lightMode ? 'text-zinc-500 bg-black/5' : 'text-white/40 bg-white/5'} px-1.5 py-0.5 rounded-md shrink-0">
                                                        {cert.schoolYear}
                                                    </span>
                                                {/if}
                                            </div>

                                            <div class="flex items-center flex-wrap gap-1.5 mt-1">
                                                {#if isHonors}
                                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold {app.lightMode ? 'bg-amber-500/15 text-amber-800' : 'bg-amber-500/15 text-amber-300'} shrink-0">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                                                        <span>{cert.achievement || 'Vyznamenání'}</span>
                                                    </span>
                                                {:else if cert.achievement}
                                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold {app.lightMode ? 'bg-black/5 text-zinc-700' : 'bg-white/5 text-white/70'} shrink-0">
                                                        <span>{cert.achievement}</span>
                                                    </span>
                                                {/if}

                                                <div class="flex items-center gap-1.5 text-[10.5px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">
                                                    {#if isHonors || cert.achievement}
                                                        <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                                                    {/if}
                                                    {#if cert.marks?.length}
                                                        <span>{cert.marks.length} předmětů</span>
                                                    {/if}
                                                    {#if cert.date}
                                                        <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                                                        <span>{new Date(cert.date).toLocaleDateString('cs-CZ')}</span>
                                                    {/if}
                                                </div>
                                            </div>
                                        </div>

                                        <div class="opacity-30 {app.lightMode ? 'text-black' : 'text-white'} pr-0.5 shrink-0">
                                            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                                        </div>
                                    </button>
                                    {/each}
                                </div>
                            </div>
                            {/each}
                        </div>
                        {/if}
                    </div>
                </div>
            </div>
        {/if}
    </div>
</div>
