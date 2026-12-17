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
        if (n.includes('mat') || n.includes('fyz')) return { bg: 'bg-blue-500/16', text: app.lightMode ? 'text-blue-600' : 'text-blue-400', dot: 'bg-blue-400', icon: 'calculator' };
        if (n.includes('čes') || n.includes('lit') || n.includes('jazyk')) return { bg: 'bg-rose-500/16', text: app.lightMode ? 'text-rose-600' : 'text-rose-400', dot: 'bg-rose-400', icon: 'book' };
        if (n.includes('děj') || n.includes('his')) return { bg: 'bg-amber-500/16', text: app.lightMode ? 'text-amber-600' : 'text-amber-400', dot: 'bg-amber-400', icon: 'history' };
        if (n.includes('ang') || n.includes('něm') || n.includes('rus') || n.includes('fra') || n.includes('špa')) return { bg: 'bg-emerald-500/16', text: app.lightMode ? 'text-emerald-600' : 'text-emerald-400', dot: 'bg-emerald-400', icon: 'globe' };
        if (n.includes('bio') || n.includes('přír') || n.includes('pří') || n.includes('che')) return { bg: 'bg-teal-500/16', text: app.lightMode ? 'text-teal-600' : 'text-teal-400', dot: 'bg-teal-400', icon: 'leaf' };
        if (n.includes('inf') || n.includes('výp') || n.includes('it')) return { bg: 'bg-violet-500/16', text: app.lightMode ? 'text-violet-600' : 'text-violet-400', dot: 'bg-violet-400', icon: 'code' };
        if (n.includes('tě') || n.includes('tv') || n.includes('spor')) return { bg: 'bg-orange-500/16', text: app.lightMode ? 'text-orange-600' : 'text-orange-400', dot: 'bg-orange-400', icon: 'activity' };
        if (n.includes('zem')) return { bg: 'bg-sky-500/16', text: app.lightMode ? 'text-sky-600' : 'text-sky-400', dot: 'bg-sky-400', icon: 'map' };
        return { bg: 'bg-blue-500/16', text: app.lightMode ? 'text-blue-600' : 'text-blue-400', dot: 'bg-blue-400', icon: 'book' };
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
                                <div class="w-9 h-9 icon-squircle bg-blue-500/16 {app.lightMode ? 'text-blue-600' : 'text-blue-400'} flex items-center justify-center shrink-0">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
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
                            <button onclick={() => { haptic('tick'); app.selectedSub = 'Vše'; app.expandedSubject = null; app.isSubjectDropdownOpen = false; }} class="py-2.5 px-3 sm:py-3 sm:px-3.5 text-left border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} transition-colors flex items-center solid-no-blur gap-2.5 {app.selectedSub === 'Vše' ? 'bg-blue-500/12 text-blue-500' : (app.lightMode ? 'text-black/80' : 'text-white/80')}">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m11.99 18.54-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z"/></svg>
                                <span class="text-[13px] sm:text-[14px] font-black">Všechny předměty</span>
                            </button>
                            {#each app.subjectsListWithCount as sub}
                            <button onclick={() => { haptic('tick'); app.selectedSub = sub.name; app.expandedSubject = sub.name; app.isSubjectDropdownOpen = false; }} class="py-2.5 px-3 sm:py-3 sm:px-3.5 solid-no-blur text-left border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} flex justify-between items-center transition-colors {app.selectedSub === sub.name ? 'bg-blue-500/12 text-blue-500' : (app.lightMode ? 'text-black/80' : 'text-white/80')}">
                                <span class="text-[13px] sm:text-[14px] font-black truncate pr-4">{sub.name}</span>
                                <span class="text-[10px] sm:text-[11px] font-black {app.selectedSub === sub.name ? 'bg-blue-500/20 text-blue-500' : (app.lightMode ? 'bg-black/5 text-black/50' : 'bg-white/5 text-white/50')} px-1.5 py-0.5 rounded-md">{sub.count}</span>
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
                                <div class="w-16 h-16 icon-squircle bg-blue-500/15 {app.lightMode ? 'text-blue-600' : 'text-blue-400'} flex items-center justify-center mb-4">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
                                </div>
                                <h3 class="text-[clamp(14px,4vw,16px)] font-bold {app.lightMode ? 'text-black' : 'text-white'}">Zatím žádné známky</h3>
                                <p class="text-[clamp(11px,3vw,13px)] font-medium mt-1.5 max-w-[200px] {app.lightMode ? 'text-black/50' : 'text-white/40'}">Vyber jiný předmět nebo počkej na nové hodnocení od učitelů.</p>
                            </div>
                            {/if}
                        {:else}
                        <div class="space-y-2 no-blur-list">
                            {#each visibleSubjects as subject (subject.subjectName)}
                                {@const iconStyle = getSubjectIconStyle(subject.subjectName)}

                                <div class="cv-item {app.lightMode ? 'bg-white rounded-xl border border-black/5' : 'surface-card'} overflow-hidden {app.highlightedSubject === subject.subjectName ? 'border-blue-500' : ''} relative">

                                    <button use:longPress={() => openSubjectContextMenu(subject)} onclick={() => toggleSubject(subject.subjectName)} class="w-full py-2.5 px-3 text-left flex justify-between items-center active:bg-black/5 transition-colors relative z-10">
                                        <div class="flex items-center gap-2.5 sm:gap-3">
                                            <div class="w-9 h-9 icon-squircle {iconStyle.bg} {iconStyle.text} flex items-center justify-center shrink-0">
                                                {#if iconStyle.icon === 'calculator'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5.97 4.06L14.09 6l1.41 1.41L16.91 6l1.06 1.06-1.41 1.41 1.41 1.41-1.06 1.06-1.41-1.4-1.41 1.41-1.06-1.06 1.41-1.41-1.41-1.42zm-6.78.66h5v1.5h-5v-1.5zM11.5 16h-2v2H8v-2H6v-1.5h2v-2h1.5v2h2V16zm6.5 1.25h-5v-1.5h5v1.5zm0-2.5h-5v-1.5h5v1.5z"/></svg>
                                                {:else if iconStyle.icon === 'history'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>
                                                {:else if iconStyle.icon === 'globe'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
                                                {:else if iconStyle.icon === 'leaf'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z"/></svg>
                                                {:else if iconStyle.icon === 'code'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/></svg>
                                                {:else if iconStyle.icon === 'activity'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7"/></svg>
                                                {:else if iconStyle.icon === 'map'}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>
                                                {:else}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg>
                                                {/if}
                                            </div>
                                            <div>
                                                <h3 class="text-[14px] sm:text-[16px] font-black tracking-tight {app.lightMode ? 'text-black' : 'text-white'}">{subject.subjectName}</h3>
                                                <p class="text-[11px] sm:text-[12px] font-bold mt-0.5 {app.lightMode ? 'text-black/50' : 'text-white/40'}">{subject.marks.length} {subject.marks.length === 1 ? 'známka' : subject.marks.length > 1 && subject.marks.length < 5 ? 'známky' : 'známek'}</p>
                                            </div>
                                        </div>
                                        <div role="presentation" onclick={(e) => { if(app.isPrivacyBlurred) { e.stopPropagation(); app.isPrivacyBlurred = false; } }} class="px-2.5 py-1 rounded-lg {(app.simulations[subject.subjectName] || []).length > 0 ? 'bg-blue-500 text-white' : (app.lightMode ? 'bg-black/5 text-black/80' : 'bg-white/5 text-white')} text-[13px] sm:text-[14px] font-black {app.isPrivacyBlurred ? 'blur-md opacity-30 select-none cursor-pointer' : ''}">
                                            {app.getSubjectAverage(subject)}
                                        </div>
                                    </button>

                                    {#if app.expandedSubject === subject.subjectName}
                                    <div in:waapiExpandIn class="px-2.5 pb-2.5 border-t {app.lightMode ? 'border-slate-100' : 'border-white/5'} pt-2.5 space-y-2 relative z-10">
                                        {#if !subject.isPointsOnly}
                                        <div class="{app.lightMode ? 'bg-slate-100/80 border border-slate-200/80' : 'bg-[#18181b]/80 border border-white/5'} rounded-xl p-3 relative overflow-hidden">
                                             <div class="flex items-center justify-between mb-2.5 z-30 relative">
                                                <h4 class="text-[12px] font-bold {app.lightMode ? 'text-slate-700' : 'text-white/80'} flex items-center gap-1.5">
                                                    <div class="p-1 rounded-md bg-blue-500/18 {app.lightMode ? 'text-blue-600' : 'text-blue-400'}">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg>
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
                                                    <button onclick={() => { haptic('tick'); app.editMarksMode[subject.subjectName] = !app.editMarksMode[subject.subjectName]; }} class="px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors border {app.editMarksMode[subject.subjectName] ? 'bg-blue-500 text-white border-blue-500' : (app.lightMode ? 'bg-white text-slate-700 border-slate-200' : 'bg-white/5 text-white/90 border-white/10')} active:scale-95 flex items-center gap-1">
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
                                            <div class="anim-fade bg-blue-500/10 border-blue-500/20 p-2.5 rounded-lg border mb-2 flex items-start gap-2">
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="text-blue-500 shrink-0 mt-0.5"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>
                                                <p class="text-[12px] font-medium {app.lightMode ? 'text-blue-800' : 'text-blue-200'} leading-snug">
                                                    Kliknutím na známky v seznamu je dočasně <strong>vyškrtneš</strong> z průměru.
                                                </p>
                                            </div>
                                            {:else}
                                            <div class="anim-fade">
                                                <div class="flex flex-col gap-1 z-30 relative">
                                                    <label class="text-[10.5px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/40'} px-0.5">Přidat známku</label>
                                                    <div class="flex gap-1.5 overflow-x-auto no-scrollbar py-1 -mx-1 px-1 smooth-scroll">
                                                        {#each [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5] as g}
                                                        <button onclick={() => { haptic('tick'); app.simGrade = g.toString(); }} class="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-[14px] font-bold transition-transform active:scale-90 {app.simGrade === g.toString() ? 'bg-blue-500 text-white scale-105' : (app.lightMode ? 'bg-white border border-slate-200 text-slate-800' : 'bg-white/5 border border-white/10 text-white/80')}">
                                                            {g === 1.5 ? '1-' : g === 2.5 ? '2-' : g === 3.5 ? '3-' : g === 4.5 ? '4-' : g}
                                                        </button>
                                                        {/each}
                                                    </div>
                                                </div>
                                                <div class="flex gap-2 items-end mt-2 z-30 relative">
                                                    {#if app.schoolUsesWeights}
                                                    <div class="flex flex-col gap-1 w-14 shrink-0">
                                                        <label class="text-[10.5px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/40'} px-0.5">Váha</label>
                                                        <input type="number" bind:value={app.simWeight} class="w-full {app.lightMode ? 'bg-white border-slate-200 text-slate-900 focus:border-blue-500' : 'bg-white/5 border-white/10 text-white focus:border-blue-500'} px-2 py-2 rounded-lg border text-[14px] font-bold text-center outline-none" min="1" />
                                                    </div>
                                                    {/if}
                                                    <button onclick={() => { haptic('light'); app.addSimulation(subject.subjectName); }} class="bg-blue-600 text-white h-[38px] rounded-lg font-bold flex-1 active:scale-95 transition-transform text-[12px] flex items-center justify-center gap-1.5">
                                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                                                        Simulovat
                                                    </button>
                                                </div>
                                            </div>
                                            {/if}

                                            {#if (app.simulations[subject.subjectName] || []).length > 0}
                                            <div class="flex flex-wrap gap-1.5 mt-2.5 pt-2.5 border-t {app.lightMode ? 'border-slate-200/80' : 'border-white/10'}">
                                                {#each app.simulations[subject.subjectName] as sim, i}
                                                <div class="anim-scale-in bg-blue-500/10 border border-blue-500/30 {app.lightMode ? 'text-blue-600' : 'text-blue-400'} pl-2 pr-1 py-0.5 rounded-md text-[12px] font-black flex items-center gap-1">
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
                                                class="w-full rounded-xl {isHighlighted ? 'border-2 border-blue-500 bg-blue-500/15' : (app.lightMode ? 'bg-white hover:bg-black/5 border border-black/5' : 'bg-white/[0.04] hover:bg-white/[0.07] border border-white/10')} py-2 px-3 flex items-center gap-3 active:scale-[0.98] transition-transform text-left relative overflow-hidden group {(app.excludedMarks[subject.subjectName] || []).includes(idx) ? 'opacity-40' : ''}"
                                            >

                                                <div class="w-10 h-10 shrink-0 rounded-lg {isHighlighted ? 'bg-blue-500/20 text-blue-400' : (app.lightMode ? 'bg-black/5' : 'bg-white/[0.05]')} flex items-center justify-center relative">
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
                                                            <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-500 text-white shrink-0">Nová</span>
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
                            <div class="w-16 h-16 rounded-full bg-blue-500/15 {app.lightMode ? 'text-blue-600' : 'text-blue-400'} flex items-center justify-center mb-4">
                                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>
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
                            class="cv-item w-full rounded-xl {isHighlighted ? 'border-2 border-blue-500 bg-blue-500/15' : (app.lightMode ? 'bg-white hover:bg-black/5 border border-black/5' : 'surface-card surface-card-interactive')} py-2 px-3 flex items-center gap-3 text-left relative overflow-hidden group"
                        >

                            <div class="w-10 h-10 shrink-0 rounded-lg {isHighlighted ? 'bg-blue-500/20 text-blue-400' : (app.lightMode ? 'bg-black/5' : 'bg-white/[0.05]')} flex items-center justify-center relative">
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
                                        <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-500 text-white shrink-0">Nová</span>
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
                                        <div class="w-11 h-11 shrink-0 rounded-xl {isHonors ? (app.lightMode ? 'bg-amber-500/15 text-amber-800' : 'bg-amber-500/15 text-amber-400') : (app.lightMode ? 'bg-blue-500/12 text-blue-700' : 'bg-blue-500/15 text-blue-400')} flex flex-col items-center justify-center relative">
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
