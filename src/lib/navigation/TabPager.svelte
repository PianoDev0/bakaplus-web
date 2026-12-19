<script lang="ts">
    import { onMount, untrack, type Component, type Snippet } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { attachTabSwipe, type SwipeTarget } from './tabSwipe';

    interface Props {
        views: Record<string, Component<any>>;
        isSwipeBlocked?: () => boolean;
        children?: Snippet;
    }

    let { views, isSwipeBlocked, children }: Props = $props();

    let root: HTMLElement;
    let track: HTMLElement;
    let pagerReady = $state(false);
    let peekedTab = $state('');

    const tabs = $derived(app.tabOrder.filter((tab) => views[tab]));
    const activeIndex = $derived(Math.max(0, tabs.indexOf(app.pendingTab)));

    let mounted = $state<Record<string, boolean>>({});
    $effect(() => {
        const active = app.activeTab;
        if (active && views[active] && !untrack(() => mounted[active])) {
            mounted[active] = true;
        }
    });

    function hasView(tab: string): boolean {
        return Boolean(mounted[tab] || tab === app.activeTab || tab === peekedTab);
    }

    function resolveTarget(goNext: boolean): SwipeTarget {
        const step = goNext ? 1 : -1;
        const subTabs = app.getCurrentSubTabs();
        const activeSubTab = app.getActiveSubTab();
        if (subTabs && activeSubTab) {
            const next = subTabs.indexOf(activeSubTab) + step;
            if (next >= 0 && next < subTabs.length) return { mode: 'sub' };
        }
        const isDeepMenu = app.pendingTab === 'menu' && app.pendingMenuView !== 'main';
        const targetIndex = activeIndex + step;
        const tab = isDeepMenu ? undefined : tabs[targetIndex];
        return tab ? { mode: 'main', tab, index: targetIndex } : { mode: 'edge' };
    }

    function commitMain(tab: string, goNext: boolean) {
        if (tab === 'marks') app.switchSubTab('marks', goNext ? 'subjects' : 'certificates', true);
        else if (tab === 'homeworks') app.switchSubTab('homeworks', goNext ? 'all' : 'history', true);
        app.setTabImmediate(tab);
    }

    function commitSub(goNext: boolean) {
        const section = app.subSection;
        if (!section) return;
        const step = goNext ? 1 : -1;
        const list = app.subTabs[section];
        const next = list[list.indexOf(app.getSubTab(section)) + step];
        if (!next) return;
        app.subSlideDirection = step;
        app.switchSubTab(section, next, true);
    }

    onMount(() => {
        const readyRaf = requestAnimationFrame(() => {
            pagerReady = true;
        });
        const detachSwipe = attachTabSwipe(root, {
            getTrack: () => track ?? null,
            getActiveIndex: () => activeIndex,
            canStart: () =>
                !app.contextMenu &&
                !(app.pendingTab === 'menu' && app.pendingMenuView !== 'main' && !app.subSection) &&
                !isSwipeBlocked?.(),
            resolveTarget,
            onPeek: (tab) => {
                peekedTab = tab;
                if (tab && views[tab] && !mounted[tab]) mounted[tab] = true;
            },
            onCommitMain: commitMain,
            onCommitSub: commitSub,
            onIdle: () => {
                peekedTab = '';
            }
        });
        return () => {
            cancelAnimationFrame(readyRaf);
            detachSwipe();
        };
    });
</script>

<div bind:this={root} class="relative w-full h-full overflow-hidden">
    {@render children?.()}
    <div
        bind:this={track}
        class="pager-track flex w-full h-full"
        class:is-ready={pagerReady}
        style="transform: translate3d({-activeIndex * 100}%, 0, 0);"
    >
        {#each tabs as tab, index (tab)}
            {@const View = hasView(tab) ? views[tab] : null}
            <div
                class="tab-page relative shrink-0 w-full h-full overflow-hidden"
                class:is-active={index === activeIndex}
                aria-hidden={index !== activeIndex}
            >
                {#if View}<View />{/if}
            </div>
        {/each}
    </div>
</div>

<style>
    .pager-track {
        backface-visibility: hidden;
    }
    .pager-track.is-ready {
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .pager-track:global(.is-swiping) {
        transition: none;
        will-change: transform;
    }
    .pager-track:global(.is-settling) {
        transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: transform;
    }
    .tab-page {
        flex: 0 0 100%;
        contain: strict;
        pointer-events: none;
    }
    .tab-page.is-active {
        pointer-events: auto;
    }
</style>
