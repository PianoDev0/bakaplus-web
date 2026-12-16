<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { fly, fade } from 'svelte/transition';

    const subTabsOrder = ['subjects', 'recent', 'certificates'];
    let lastSubTab = $state(app.marksTab);
    let subSlideDirection = $state(app.slideDirection);

    $effect.pre(() => {
        if (lastSubTab !== app.marksTab) {
            const oldIdx = subTabsOrder.indexOf(lastSubTab);
            const newIdx = subTabsOrder.indexOf(app.marksTab);
            if (oldIdx !== -1 && newIdx !== -1) {
                subSlideDirection = newIdx > oldIdx ? 1 : -1;
            }
            lastSubTab = app.marksTab;
        }
    });
</script>

<div class="col-start-1 row-start-1 w-full h-full flex flex-col overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+8.5rem)] z-10" onscroll={(e) => app.handleScroll(e)} in:fly={{ x: 30 * app.slideDirection, duration: 350, opacity: 0 }} out:fly={{ x: -30 * app.slideDirection, duration: 350, opacity: 0 }}>
    <div class="w-full shrink-0" style="height: calc(max(1.5rem, calc(env(safe-area-inset-top) + 0.5rem)) + 3.5rem);"></div>
    <div class="px-3 w-full max-w-4xl mx-auto space-y-3">

        {#if app.loading && (!app.data || !app.data.marks)}
            <div class="flex flex-col flex-1 min-h-0 gap-2.5 w-full overflow-hidden">
                <div class="flex items-center gap-2 mb-1">
                    <div class="h-14 w-full rounded-[1.25rem] skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} border-0 ring-1 ring-inset ring-white/5 transform-gpu"></div>
                </div>
                <div class="flex flex-col gap-2.5 w-full mt-2">
                    {#each Array(5) as _}
                    <div class="w-full h-[68px] rounded-[1.25rem] skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'} flex justify-between items-center px-4 border-0 ring-1 ring-inset ring-white/5 transform-gpu">
                        <div class="flex flex-col gap-2 w-1/2">
                            <div class="h-3 w-4/5 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'}"></div>
                            <div class="h-2.5 w-1/2 rounded-full {app.lightMode ? 'bg-black/10' : 'bg-white/10'} opacity-50"></div>
                        </div>
                        <div class="w-10 h-10 rounded-[12px] {app.lightMode ? 'bg-black/10' : 'bg-white/10'} shrink-0"></div>
                    </div>
                    {/each}
                </div>
            </div>
        {:else}
            <div class="relative w-full">
                <div class="w-full">

                    {#if app.marksTab === 'subjects'}
                    <div class="relative z-40 mb-4">
                        <button onclick={() => app.isSubjectDropdownOpen = !app.isSubjectDropdownOpen} class="w-full {app.lightMode ? 'bg-white rounded-[1.25rem] shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card surface-card-interactive'} p-3.5 flex justify-between items-center w-full">
                            <div class="flex items-center gap-3">
                                <div class="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center ring-1 ring-inset ring-indigo-500/20 shadow-inner">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                                </div>
                                <div class="text-left">
                                    <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/40'} block mb-0.5">Předmět</span>
                                    <span class="text-[clamp(14px,4vw,16px)] font-black {app.lightMode ? 'text-black' : 'text-white'}">{app.selectedSub === 'Vše' ? 'Všechny předměty' : app.selectedSub}</span>
                                </div>
                            </div>
                            <div class="w-7 h-7 rounded-full {app.lightMode ? 'bg-black/5 text-black/60' : 'bg-white/5 text-white/60'} flex items-center justify-center">
                                <svg class="transition-transform duration-300 {app.isSubjectDropdownOpen ? 'rotate-180' : ''}" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="6 9 12 15 18 9"/>
                                </svg>
                            </div>
                        </button>

                        {#if app.isSubjectDropdownOpen}
                        <div role="presentation" class="fixed inset-0 z-40" onclick={() => app.isSubjectDropdownOpen = false}></div>
                        <div transition:fade={{ duration: 150 }} class="absolute top-full left-0 right-0 mt-2 {app.lightMode ? 'bg-white rounded-[1.25rem] shadow-xl ring-1 ring-inset ring-black/5' : 'surface-card'} overflow-hidden max-h-[60vh] overflow-y-auto no-scrollbar smooth-scroll flex flex-col z-50 overscroll-contain transform-gpu">
                            <button onclick={() => {app.selectedSub = 'Vše'; app.expandedSubject = null; app.isSubjectDropdownOpen = false;}} class="p-3.5 text-left border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} transition-colors flex items-center solid-no-blur gap-2.5 {app.selectedSub === 'Vše' ? 'bg-indigo-500/10 text-indigo-500' : (app.lightMode ? 'text-black/80' : 'text-white/80')}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                                <span class="text-[clamp(13px,3.5vw,15px)] font-black">Všechny předměty</span>
                            </button>
                            {#each app.subjectsListWithCount as sub}
                            <button onclick={() => {app.selectedSub = sub.name; app.expandedSubject = sub.name; app.isSubjectDropdownOpen = false;}} class="p-3.5 solid-no-blur text-left border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} flex justify-between items-center transition-colors {app.selectedSub === sub.name ? 'bg-indigo-500/10 text-indigo-500' : (app.lightMode ? 'text-black/80' : 'text-white/80')}">
                                <span class="text-[clamp(13px,3.5vw,15px)] font-black truncate pr-4">{sub.name}</span>
                                <span class="text-[clamp(10px,2.5vw,12px)] font-black {app.selectedSub === sub.name ? 'bg-indigo-500/20 text-indigo-500 ring-1 ring-indigo-500/30' : (app.lightMode ? 'bg-black/5 text-black/50 ring-1 ring-black/5' : 'bg-white/5 text-white/50 ring-1 ring-white/10')} px-2 py-0.5 rounded-md">{sub.count}</span>
                            </button>
                            {/each}
                        </div>
                        {/if}
                    </div>

                    <div class="space-y-3">
                        {#if app.filteredSubjects.filter((s: any) => app.selectedSub === 'Vše' || s.subjectName === app.selectedSub).length === 0}
                        <div class="text-center py-16 opacity-70 mt-2 flex flex-col items-center transform-gpu" in:fade>
                            <div class="w-16 h-16 rounded-full {app.lightMode ? 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-400 ring-indigo-500/20'} flex items-center justify-center mb-4 ring-1 ring-inset shadow-inner">
                                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                            </div>
                            <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádné známky</h3>
                            <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Vyber jiný předmět nebo počkej na nové hodnocení od učitelů.</p>
                        </div>
                        {:else}
                        <div class="space-y-3 no-blur-list">
                            {#each app.filteredSubjects.filter((s: any) => app.selectedSub === 'Vše' || s.subjectName === app.selectedSub) as subject (subject.subjectName)}
                            <div class="{app.lightMode ? 'bg-white rounded-[1.25rem] shadow-sm ring-1 ring-inset ring-black/5' : 'surface-card'} overflow-hidden {app.highlightedSubject === subject.subjectName ? 'ring-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.2)]' : ''} transition-all duration-300 transform-gpu relative">

                                <button onclick={() => app.expandedSubject = app.expandedSubject === subject.subjectName ? null : subject.subjectName} class="w-full p-4 text-left flex justify-between items-center active:bg-black/5 transition-colors relative z-10">
                                    <div class="flex items-center gap-3">
                                        <div class="w-2 h-2 rounded-full {subject.marks.length > 0 ? 'bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.8)]' : (app.lightMode ? 'bg-black/20' : 'bg-white/20')}"></div>
                                        <div>
                                            <h3 class="text-[clamp(15px,4vw,18px)] font-black tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{subject.subjectName}</h3>
                                            <p class="text-[clamp(12px,3vw,14px)] font-bold mt-0.5 {app.lightMode ? 'text-black/50' : 'text-white/40'}">{subject.marks.length} {subject.marks.length === 1 ? 'známka' : subject.marks.length > 1 && subject.marks.length < 5 ? 'známky' : 'známek'}</p>
                                        </div>
                                    </div>
                                    <div role="presentation" onclick={(e) => { if(app.isPrivacyBlurred) { e.stopPropagation(); app.isPrivacyBlurred = false; } }} class="px-3 py-1.5 rounded-[10px] {(app.simulations[subject.subjectName] || []).length > 0 ? 'bg-indigo-500 text-white shadow-sm' : (app.lightMode ? 'bg-black/5 text-black/80 ring-black/5' : 'bg-white/5 text-white ring-white/10')} ring-1 ring-inset text-[clamp(14px,4vw,16px)] font-black transition-all {app.isPrivacyBlurred ? 'opacity-40 text-transparent bg-current select-none cursor-pointer' : ''}">
                                        {app.getSubjectAverage(subject)}
                                    </div>
                                </button>

                                {#if app.expandedSubject === subject.subjectName}
                                <div transition:fade={{ duration: 150 }} class="px-3 pb-3 border-t {app.lightMode ? 'border-black/5' : 'border-white/5'} pt-3 space-y-2.5 relative z-10">

                                    <div class="absolute top-0 left-0 right-0 h-32 bg-gradient-to-b from-indigo-500/10 to-transparent pointer-events-none"></div>

                                    {#if !subject.isPointsOnly}
                                    <div class="{app.lightMode ? 'bg-black/5 ring-black/5' : 'bg-[#18181b]/80 ring-white/5'} rounded-xl p-3.5 ring-1 ring-inset relative overflow-hidden transform-gpu">
                                        <div class="flex items-center justify-between mb-3 z-30 relative">
                                            <h4 class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/70' : 'text-white/80'} flex items-center gap-1.5">
                                                <div class="p-1 rounded-md bg-indigo-500/20 text-indigo-500">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/></svg>
                                                </div>
                                                Předvídač
                                            </h4>
                                            <div class="flex items-center gap-2">
                                                {#if (app.excludedMarks[subject.subjectName] && app.excludedMarks[subject.subjectName].length > 0) || (app.simulations[subject.subjectName] && app.simulations[subject.subjectName].length > 0)}
                                                <button onclick={() => { app.excludedMarks[subject.subjectName] = []; app.simulations[subject.subjectName] = []; }} class="px-2.5 py-1.5 rounded-lg text-[clamp(11px,2.5vw,12px)] font-bold bg-red-500/10 text-red-500 ring-1 ring-inset ring-red-500/20 active:scale-95 transition-all hover:bg-red-500/20 flex items-center gap-1">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                                                    Reset
                                                </button>
                                                {/if}
                                                <button onclick={() => app.editMarksMode[subject.subjectName] = !app.editMarksMode[subject.subjectName]} class="px-3 py-1.5 rounded-lg text-[clamp(11px,2.5vw,12px)] font-bold transition-all ring-1 ring-inset {app.editMarksMode[subject.subjectName] ? 'bg-indigo-500 text-white shadow-sm ring-indigo-500' : (app.lightMode ? 'bg-white text-black/80 ring-black/10 hover:bg-black/5' : 'bg-white/5 text-white/90 ring-white/10 hover:bg-white/10')} active:scale-95 flex items-center gap-1">
                                                    {#if app.editMarksMode[subject.subjectName]}
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                                                        Hotovo
                                                    {:else}
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                                                        Vyškrtat
                                                    {/if}
                                                </button>
                                            </div>
                                        </div>

                                        {#if app.editMarksMode[subject.subjectName]}
                                        <div transition:fade={{ duration: 150 }} class="bg-indigo-500/10 p-3 rounded-xl border border-indigo-500/20 mb-2 flex items-start gap-2.5">
                                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-500 shrink-0 mt-0.5"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
                                            <p class="text-[clamp(11px,3vw,13px)] font-medium {app.lightMode ? 'text-indigo-800' : 'text-indigo-200'} leading-snug">
                                                Kliknutím na známky v seznamu je dočasně <strong>vyškrtneš</strong> z průměru.
                                            </p>
                                        </div>
                                        {:else}
                                        <div transition:fade={{ duration: 150 }}>
                                            <div class="flex flex-col gap-1.5 z-30 relative">
                                                <label class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/40'} px-1">Přidat známku</label>
                                                <div class="flex gap-2 overflow-x-auto no-scrollbar py-1 -mx-1 px-1 smooth-scroll">
                                                    {#each [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as g}
                                                    <button onclick={() => app.simGrade = g.toString()} class="shrink-0 w-10 h-10 rounded-[10px] flex items-center justify-center text-[clamp(14px,4vw,16px)] font-black transition-all duration-200 active:scale-90 {app.simGrade === g.toString() ? 'bg-indigo-500 text-white scale-105 shadow-md shadow-indigo-500/30 ring-0' : (app.lightMode ? 'bg-white ring-1 ring-inset ring-black/10 text-black/80 hover:bg-black/5' : 'bg-white/5 ring-1 ring-inset ring-white/10 text-white/80 hover:bg-white/10')}">
                                                        {g === 1.5 ? '1-' : g === 2.5 ? '2-' : g === 3.5 ? '3-' : g === 4.5 ? '4-' : g}
                                                    </button>
                                                    {/each}
                                                </div>
                                            </div>
                                            <div class="flex gap-2 items-end mt-3 z-30 relative">
                                                {#if app.schoolUsesWeights}
                                                <div class="flex flex-col gap-1 w-16 shrink-0">
                                                    <label class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/50' : 'text-white/40'} px-1">Váha</label>
                                                    <input type="number" bind:value={app.simWeight} class="w-full {app.lightMode ? 'bg-white ring-black/10 text-black focus:ring-indigo-500' : 'bg-white/5 ring-white/10 text-white focus:ring-indigo-500 focus:bg-white/10'} px-2 py-2.5 rounded-[10px] ring-1 ring-inset text-[clamp(14px,4vw,16px)] font-bold text-center outline-none transition-all shadow-inner" min="1" />
                                                </div>
                                                {/if}
                                                <button onclick={() => app.addSimulation(subject.subjectName)} class="bg-indigo-600 text-white h-[42px] rounded-[10px] font-bold flex-1 active:scale-95 transition-all shadow-sm shadow-indigo-600/20 text-[clamp(12px,3vw,13px)] flex items-center justify-center gap-1.5">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                                                    Simulovat
                                                </button>
                                            </div>
                                        </div>
                                        {/if}

                                        {#if (app.simulations[subject.subjectName] || []).length > 0}
                                        <div class="flex flex-wrap gap-2 mt-3 pt-3 border-t {app.lightMode ? 'border-black/10' : 'border-white/10'}">
                                            {#each app.simulations[subject.subjectName] as sim, i}
                                            <div transition:fade={{ duration: 150 }} class="bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/30 text-indigo-400 pl-2.5 pr-1 py-1 rounded-[8px] text-[clamp(12px,3.5vw,14px)] font-black flex items-center gap-1.5 shadow-sm">
                                                <span>{sim.grade === 1.5 ? '1-' : sim.grade === 2.5 ? '2-' : sim.grade === 3.5 ? '3-' : sim.grade === 4.5 ? '4-' : sim.grade} {#if app.schoolUsesWeights}<span class="opacity-60 text-[clamp(8px,2vw,10px)] font-bold">(v. {sim.weight})</span>{/if}</span>
                                                <button onclick={() => app.removeSimulation(subject.subjectName, i)} class="w-6 h-6 flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-indigo-500/20 rounded-md transition-colors">
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                                                </button>
                                            </div>
                                            {/each}
                                        </div>
                                        {/if}
                                    </div>
                                    {/if}

                                    <div class="flex flex-col gap-2">
                                        {#each subject.marks as mark, idx (`${subject.subjectName}_${idx}_${mark.date}`)}
                                        <button onclick={() => { if(app.isPrivacyBlurred) { app.isPrivacyBlurred = false; return; } if (app.editMarksMode[subject.subjectName]) app.toggleMarkExclusion(subject.subjectName, idx); else app.selectedMark = {...mark, subjectName: subject.subjectName}; }} class="w-full rounded-[1.25rem] {app.lightMode ? 'bg-white hover:bg-black/5 ring-black/5' : 'surface-card-interactive border-0'} ring-1 ring-inset p-3 flex items-center gap-3.5 active:scale-[0.98] transition-all transform-gpu text-left relative overflow-hidden group {(app.excludedMarks[subject.subjectName] || []).includes(idx) ? 'opacity-40 grayscale' : ''}">

                                            <div class="w-11 h-11 rounded-[12px] shrink-0 {app.getMarkColor(mark.grade, mark.isPoints)} ring-1 ring-inset shadow-inner flex items-center justify-center relative transition-transform duration-300 group-hover:scale-105">
                                                {#if (app.excludedMarks[subject.subjectName] || []).includes(idx)}
                                                    <div class="absolute inset-0 bg-red-500/20 rounded-[12px] z-0"></div>
                                                    <div class="absolute w-[120%] h-[2.5px] bg-red-500 shadow-sm rotate-45 rounded-full z-10"></div>
                                                {/if}
                                                <span class="text-[clamp(18px,5vw,22px)] font-black tracking-tight transition-all relative z-10 {app.isPrivacyBlurred ? 'opacity-40 text-transparent bg-current rounded-md select-none' : ''}">{mark.isPoints ? mark.grade + '%' : mark.grade}</span>
                                            </div>

                                            <div class="flex-1 min-w-0 py-0.5">
                                                <p class="text-[clamp(13px,3.5vw,15px)] font-bold leading-snug {app.lightMode ? 'text-black' : 'text-white'} truncate {(app.excludedMarks[subject.subjectName] || []).includes(idx) ? 'line-through decoration-red-500/60 decoration-2' : ''}">{mark.desc}</p>
                                                <div class="flex items-center gap-1.5 mt-0.5 text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/40'}">
                                                    <span class="flex items-center gap-1">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                                                        {mark.date ? new Date(mark.date).toLocaleDateString('cs-CZ') : 'Dnes'}
                                                    </span>
                                                    <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                                                    <span>{mark.isPoints ? `Max ${mark.maxPoints}` : `Váha ${app.customWeights[`${subject.subjectName}_${mark.desc}_${mark.date}`] !== undefined ? app.customWeights[`${subject.subjectName}_${mark.desc}_${mark.date}`] : mark.weight}`}</span>
                                                </div>
                                            </div>
                                            <div class="opacity-0 group-hover:opacity-100 transition-opacity {app.lightMode ? 'text-black/20' : 'text-white/20'} pr-1">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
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
                    {/if}

                    {#if app.marksTab === 'recent'}
                    <div class="space-y-2.5 pt-1">
                        {#if app.allMarksSorted.length === 0}
                        <div class="text-center py-16 opacity-70 mt-4 flex flex-col items-center transform-gpu" in:fade>
                            <div class="w-16 h-16 rounded-full {app.lightMode ? 'bg-indigo-500/10 text-indigo-500 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-400 ring-white/10'} flex items-center justify-center mb-4 ring-1 ring-inset shadow-inner">
                                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                            </div>
                            <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Žádné nové známky</h3>
                            <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Zatím nemáš žádné nedávné hodnocení.</p>
                        </div>
                        {:else}
                        {#each app.allMarksSorted as mark}
                        <button onclick={() => { if(app.isPrivacyBlurred) { app.isPrivacyBlurred = false; return; } app.selectedMark = mark; }} class="w-full rounded-[1.25rem] {app.lightMode ? 'bg-white shadow-sm ring-black/5 hover:shadow-md' : 'surface-card surface-card-interactive'} ring-1 ring-inset p-3.5 flex items-center gap-3.5 active:scale-[0.98] transition-all text-left group">

                            <div class="w-12 h-12 rounded-[12px] shrink-0 {app.getMarkColor(mark.grade, mark.isPoints)} ring-1 ring-inset shadow-inner flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                                <span class="text-[clamp(18px,5vw,22px)] font-black tracking-tight transition-all {app.isPrivacyBlurred ? 'opacity-40 text-transparent bg-current rounded-md select-none' : ''}">{mark.isPoints ? mark.grade + '%' : mark.grade}</span>
                            </div>

                            <div class="flex-1 min-w-0">
                                <h3 class="text-[clamp(12px,3vw,14px)] font-black {app.lightMode ? 'text-indigo-600' : 'text-indigo-400'} truncate mb-0.5 flex items-center gap-1.5">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="opacity-70"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                                    {mark.subjectName}
                                </h3>
                                <p class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'} truncate leading-snug">{mark.desc}</p>
                                <div class="flex items-center gap-1.5 mt-1 text-[clamp(10px,2.5vw,11px)] font-semibold {app.lightMode ? 'text-black/50' : 'text-white/40'}">
                                    <span class="flex items-center gap-1">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                                        {mark.date ? new Date(mark.date).toLocaleDateString('cs-CZ') : 'Dnes'}
                                    </span>
                                    <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                                    <span>{mark.isPoints ? `Max ${mark.maxPoints}` : `Váha ${app.customWeights[`${mark.subjectName}_${mark.desc}_${mark.date}`] !== undefined ? app.customWeights[`${mark.subjectName}_${mark.desc}_${mark.date}`] : mark.weight}`}</span>
                                </div>
                            </div>
                            <div class="opacity-0 group-hover:opacity-100 transition-opacity {app.lightMode ? 'text-black/20' : 'text-white/20'}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                            </div>
                        </button>
                        {/each}
                        {/if}
                    </div>
                    {/if}

                    {#if app.marksTab === 'certificates'}
                    <div class="space-y-4 pt-1">
                        {#if !app.data?.certificates || app.data.certificates.length === 0}
                        <div class="text-center py-16 opacity-70 mt-4 flex flex-col items-center transform-gpu" in:fade>
                            <div class="w-16 h-16 rounded-full {app.lightMode ? 'bg-yellow-500/10 text-yellow-500 ring-yellow-500/20' : 'bg-yellow-500/10 text-yellow-500 ring-white/10'} flex items-center justify-center mb-4 ring-1 ring-inset shadow-inner">
                                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
                            </div>
                            <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádná vysvědčení</h3>
                            <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Na konci pololetí zde nalezneš své výsledky.</p>
                        </div>
                        {:else}
                        <div class="space-y-6 no-blur-list">
                            {#each app.groupedCertificates as group (group.grade)}
                            <div class="space-y-3">
                                <div class="flex items-center gap-2.5 px-2">
                                    <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">{group.grade}. <span class="{app.lightMode ? 'text-black/40' : 'text-white/40'}">ročník</span></h3>
                                    <div class="h-[2px] flex-1 {app.lightMode ? 'bg-black/5' : 'bg-white/10'} rounded-full"></div>
                                </div>

                                <div class="grid grid-cols-2 gap-3">
                                    {#each group.semesters as cert (cert.semester)}
                                    <button onclick={() => app.selectedCertificate = cert} class="relative w-full {app.lightMode ? 'bg-white rounded-[1.25rem] shadow-sm ring-1 ring-inset ring-black/5 hover:shadow-md' : 'surface-card surface-card-interactive'} p-4 flex flex-col justify-between items-start text-left active:scale-[0.96] transition-all transform-gpu gap-3 group overflow-hidden">
                                        <div class="w-full flex justify-between items-start z-10 relative">
                                            <p class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-black/60 bg-black/5' : 'text-white/60 bg-white/5'} px-2 py-0.5 rounded-md">{cert.semester}. pololetí</p>
                                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="{app.lightMode ? 'text-indigo-500/60' : 'text-indigo-400/50'} group-hover:text-indigo-500 transition-colors"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>
                                        </div>
                                        <div class="z-10 relative w-full pt-1.5">
                                            <p class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-indigo-600/80' : 'text-indigo-400/80'} mb-0.5">Průměr</p>
                                            <div class="flex items-baseline gap-2">
                                                <p class="text-[clamp(24px,7vw,32px)] font-black tracking-tighter {app.lightMode ? 'text-black' : 'text-white'} drop-shadow-sm">{cert.average}</p>
                                            </div>
                                        </div>
                                    </button>
                                    {/each}
                                </div>
                            </div>
                            {/each}
                        </div>
                        {/if}
                    </div>
                    {/if}

                </div>
            </div>
        {/if}
    </div>
</div>
