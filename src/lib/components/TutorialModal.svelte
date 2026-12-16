<script lang="ts">
    import { app } from '$lib/store.svelte';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
    import { TUTORIAL_STEPS, DID_YOU_KNOW_TIPS, type TipAction } from '$lib/data/tips';

    let {
        swipeToDismiss
    }: {
        swipeToDismiss?: (node: HTMLElement, onClose: () => void) => any;
    } = $props();

    function maybeSwipe(node: HTMLElement, onClose: () => void) {
        return swipeToDismiss ? swipeToDismiss(node, onClose) : undefined;
    }

    let activeTab = $state<'guide' | 'tips'>('guide');
    let stepIndex = $state(0);

    $effect(() => {
        if (app.showTutorialModal) {
            activeTab = app.tutorialInitialTab;
            stepIndex = 0;
        }
    });

    const currentStep = $derived(TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0]);
    const isLastStep = $derived(stepIndex >= TUTORIAL_STEPS.length - 1);

    function closeModal() {
        haptic('light');
        app.closeTutorial(true);
    }

    function prevStep() {
        if (stepIndex <= 0) return;
        haptic('tick');
        stepIndex -= 1;
    }

    function nextStep() {
        if (isLastStep) {
            closeModal();
            return;
        }
        haptic('tick');
        stepIndex += 1;
    }

    function selectTab(tab: 'guide' | 'tips') {
        if (activeTab === tab) return;
        haptic('tick');
        activeTab = tab;
    }

    function triggerAction(action?: TipAction) {
        if (!action) return;
        app.runTipAction(action);
    }
</script>

{#if app.showTutorialModal}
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
            aria-label="Průvodce aplikací a tipy"
            tabindex="-1"
            class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-3.5 rounded-t-[28px] sm:rounded-[28px] max-h-[85vh] transform-gpu"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => {
                if (e.key === 'Escape') closeModal();
                else if (activeTab === 'guide' && e.key === 'ArrowRight') nextStep();
                else if (activeTab === 'guide' && e.key === 'ArrowLeft') prevStep();
            }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>

            <div class="flex items-start justify-between gap-3 shrink-0">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/25 flex items-center justify-center shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>
                    </div>
                    <div class="min-w-0">
                        <h2 class="text-lg sm:text-xl font-black tracking-tight leading-tight">Průvodce a tipy</h2>
                        <p class="text-[12px] font-semibold leading-snug mt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                            Jak ze Student+ vytěžit maximum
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

            <div class="seg-group shrink-0">
                <button
                    type="button"
                    onclick={() => selectTab('guide')}
                    class="seg-btn {activeTab === 'guide' ? 'is-active' : ''}"
                >
                    Průvodce ({TUTORIAL_STEPS.length})
                </button>
                <button
                    type="button"
                    onclick={() => selectTab('tips')}
                    class="seg-btn {activeTab === 'tips' ? 'is-active' : ''}"
                >
                    Víš, že…? ({DID_YOU_KNOW_TIPS.length})
                </button>
            </div>

            {#if activeTab === 'guide'}
                <div class="flex-auto min-h-0 overflow-y-auto no-scrollbar pr-0.5 flex flex-col gap-3">
                    <div class="flex items-center gap-1.5 px-0.5">
                        {#each TUTORIAL_STEPS as step, idx}
                            <button
                                type="button"
                                aria-label="Přejít na {step.badge}"
                                onclick={() => { haptic('tick'); stepIndex = idx; }}
                                class="h-1.5 rounded-full transition-[width,background-color] {idx === stepIndex
                                    ? 'flex-[2] bg-amber-400'
                                    : idx < stepIndex
                                      ? 'flex-1 bg-amber-400/40'
                                      : app.lightMode
                                        ? 'flex-1 bg-black/10'
                                        : 'flex-1 bg-white/10'}"
                            ></button>
                        {/each}
                    </div>

                    <div class="rounded-2xl p-4 sm:p-5 ring-1 ring-inset flex flex-col gap-3.5 {app.lightMode
                        ? 'bg-white ring-black/[0.07]'
                        : 'bg-[#18181d] ring-white/[0.08]'}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400">
                                {currentStep.badge} z {TUTORIAL_STEPS.length}
                            </span>

                            <div class="w-9 h-9 rounded-xl flex items-center justify-center {app.lightMode ? 'bg-black/[0.05] text-zinc-700' : 'bg-white/[0.07] text-white/80'}">
                                {#if currentStep.icon === 'compass'}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
                                {:else if currentStep.icon === 'calendar'}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                                {:else if currentStep.icon === 'award'}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
                                {:else if currentStep.icon === 'bus'}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
                                {:else if currentStep.icon === 'bell'}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                                {:else}
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>
                                {/if}
                            </div>
                        </div>

                        <div>
                            <h3 class="text-[17px] sm:text-[18px] font-black tracking-tight leading-snug">
                                {currentStep.title}
                            </h3>
                            <p class="text-[13px] leading-relaxed mt-1.5 {app.lightMode ? 'text-zinc-600' : 'text-white/75'}">
                                {currentStep.description}
                            </p>
                        </div>

                        <div class="rounded-xl p-3 flex items-start gap-2.5 text-[12px] leading-snug {app.lightMode
                            ? 'bg-amber-500/10 text-amber-900'
                            : 'bg-amber-500/10 text-amber-200/90'}">
                            <span class="shrink-0 mt-0.5 text-amber-400">
                                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="16" y2="12"/><line x1="12" x2="12.01" y1="8" y2="8"/></svg>
                            </span>
                            <span class="font-medium">{currentStep.highlight}</span>
                        </div>

                        {#if currentStep.action && currentStep.actionLabel}
                            <button
                                type="button"
                                onclick={() => triggerAction(currentStep.action)}
                                class="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-bold transition-colors {app.lightMode
                                    ? 'bg-black/[0.06] text-zinc-800 hover:bg-black/10'
                                    : 'bg-white/[0.08] text-white/90 hover:bg-white/15'}"
                            >
                                <span>{currentStep.actionLabel}</span>
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                            </button>
                        {/if}
                    </div>
                </div>

                <div class="flex items-center justify-between gap-2 pt-1 shrink-0">
                    <button
                        type="button"
                        disabled={stepIndex === 0}
                        onclick={prevStep}
                        class="btn btn-secondary btn-sm px-4"
                    >
                        Zpět
                    </button>

                    <button
                        type="button"
                        onclick={closeModal}
                        class="btn btn-ghost btn-sm"
                    >
                        Přeskočit
                    </button>

                    <button
                        type="button"
                        onclick={nextStep}
                        class="btn btn-soft-amber btn-sm px-5"
                    >
                        {isLastStep ? 'Hotovo' : 'Další'}
                    </button>
                </div>
            {:else}
                <div class="flex-auto min-h-0 overflow-y-auto no-scrollbar space-y-2.5 pr-0.5">
                    <div class="rounded-2xl p-3 flex items-center justify-between gap-3 ring-1 ring-inset {app.lightMode
                        ? 'bg-amber-500/10 ring-amber-500/25 text-amber-950'
                        : 'bg-amber-500/10 ring-amber-500/25 text-amber-100'}">
                        <div class="min-w-0">
                            <span class="text-[12px] font-bold block">Skrýt tipy v Menu</span>
                            <span class="text-[11px] opacity-75 block">Vypne kartu „Víš, že…?“ (lze kdykoliv vrátit zde nebo v Nastavení)</span>
                        </div>
                        <button
                            type="button"
                            aria-label="Přepnout skrytí tipů"
                            onclick={() => app.setHideTips(!app.hideTips)}
                            class="toggle-switch {app.hideTips ? 'is-on' : ''}"
                        >
                            <div class="toggle-thumb"></div>
                        </button>
                    </div>

                    {#each DID_YOU_KNOW_TIPS as tip, i}
                        <div class="rounded-2xl p-3.5 sm:p-4 ring-1 ring-inset flex flex-col gap-2 {app.lightMode
                            ? 'bg-white ring-black/[0.07]'
                            : 'bg-[#18181d] ring-white/[0.08]'}">
                            <div class="flex items-center justify-between gap-2">
                                <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider {app.lightMode
                                    ? 'bg-amber-500/15 text-amber-700'
                                    : 'bg-amber-500/15 text-amber-300'}">
                                    {tip.tag}
                                </span>
                                <span class="text-[10.5px] font-mono {app.lightMode ? 'text-zinc-400' : 'text-white/30'}">
                                    #{i + 1}
                                </span>
                            </div>

                            <div>
                                <h3 class="text-[14px] font-bold leading-snug">{tip.title}</h3>
                                <p class="text-[12.5px] leading-relaxed mt-1 {app.lightMode ? 'text-zinc-600' : 'text-white/65'}">
                                    {tip.body}
                                </p>
                            </div>

                            {#if tip.action && tip.actionLabel}
                                <button
                                    type="button"
                                    onclick={() => triggerAction(tip.action)}
                                    class="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-colors {app.lightMode
                                        ? 'bg-black/[0.05] text-zinc-800 hover:bg-black/10'
                                        : 'bg-white/[0.07] text-white/85 hover:bg-white/15'}"
                                >
                                    <span>{tip.actionLabel}</span>
                                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                                </button>
                            {/if}
                        </div>
                    {/each}
                </div>
            {/if}
        </div>
    </div>
{/if}
