<script lang="ts">
    import { onMount, type Component, type Snippet } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { LazyViews } from './lazyViews.svelte';
    import { attachTabSwipe, type SwipeTarget } from './tabSwipe';

    interface Props {
        views: Record<string, Component>;
        isSwipeBlocked?: () => boolean;
        children?: Snippet;
    }

    let { views, isSwipeBlocked, children }: Props = $props();

    let root: HTMLElement;
    const elements: Record<string, HTMLElement | undefined> = {};
    let peekedTab = $state('');

    const tabs = $derived(app.tabOrder.filter((tab) => views[tab]));
    const activeIndex = $derived(tabs.indexOf(app.activeTab));

    const lazy = new LazyViews({
        active: () => app.activeTab,
        warm: () => {
            const list = tabs;
            const cur = Math.max(0, list.indexOf(app.activeTab));
            return list
                .map((tab, idx) => ({ tab, dist: Math.abs(idx - cur) }))
                .filter((item) => item.dist > 0)
                .sort((a, b) => a.dist - b.dist)
                .map((item) => item.tab);
        },
        initial: app.activeTab || 'dashboard',
        persistent: ['menu', 'chat'],
        pinned: () => peekedTab
    });

    function resolveTarget(goNext: boolean): SwipeTarget {
        const step = goNext ? 1 : -1;
        const subTabs = app.getCurrentSubTabs();
        const activeSubTab = app.getActiveSubTab();
        if (subTabs && activeSubTab) {
            const next = subTabs.indexOf(activeSubTab) + step;
            if (next >= 0 && next < subTabs.length) return { mode: 'sub' };
        }
        const isDeepMenu = app.activeTab === 'menu' && app.menuView !== 'main';
        const tab = isDeepMenu ? undefined : tabs[activeIndex + step];
        return tab ? { mode: 'main', tab } : { mode: 'edge' };
    }

    function commitMain(tab: string, goNext: boolean) {
        if (tab === 'marks') app.marksTab = goNext ? 'subjects' : 'certificates';
        else if (tab === 'homeworks') app.homeworksTab = goNext ? 'all' : 'history';
        app.switchTab(tab);
    }

    function commitSub(goNext: boolean) {
        const section = app.subSection;
        if (!section) return;
        const step = goNext ? 1 : -1;
        const list = app.subTabs[section];
        const next = list[list.indexOf(app.getActiveSubTab() ?? '') + step];
        if (!next) return;
        app.slideDirection = step;
        app.switchSubTab(section, next);
    }

    onMount(() =>
        attachTabSwipe(root, {
            canStart: () =>
                !app.contextMenu &&
                !(app.activeTab === 'menu' && app.menuView !== 'main' && !app.subSection) &&
                !isSwipeBlocked?.(),
            getActiveView: () => elements[app.activeTab] ?? null,
            getView: (tab) => elements[tab] ?? null,
            resolveTarget,
            onPeek: (tab) => {
                peekedTab = tab;
                if (!lazy.has(tab)) lazy.mount(tab);
            },
            onCommitMain: commitMain,
            onCommitSub: commitSub,
            onIdle: () => {
                peekedTab = '';
            }
        })
    );
</script>

<div bind:this={root} class="relative w-full h-full overflow-hidden">
    {@render children?.()}
    {#each tabs as tab, index (tab)}
        {@const View = views[tab]}
        <div
            bind:this={elements[tab]}
            class="tab-view absolute inset-0 w-full h-full"
            class:is-active={index === activeIndex}
            class:is-before={index < activeIndex}
        >
            {#if lazy.has(tab)}
                <View />
            {/if}
        </div>
    {/each}
</div>

<style>
    .tab-view {
        contain: strict;
        backface-visibility: hidden;
        visibility: hidden;
        opacity: 0;
        transform: translate3d(18px, 0, 0);
        pointer-events: none;
        z-index: 0;
        transition:
            opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.18s cubic-bezier(0.22, 1, 0.36, 1),
            visibility 0s 0.18s;
    }
    .tab-view.is-before {
        transform: translate3d(-18px, 0, 0);
    }
    .tab-view.is-active {
        will-change: transform, opacity;
        visibility: visible;
        opacity: 1;
        transform: translate3d(0, 0, 0);
        pointer-events: auto;
        z-index: 10;
        transition-delay: 0s;
    }
    .tab-view:global(.is-swiping),
    .tab-view:global(.is-settling) {
        will-change: transform, opacity;
        visibility: visible;
    }
    .tab-view:global(.is-swiping) {
        transition: none;
    }
    .tab-view:global(.is-settling) {
        transition:
            transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
</style>
