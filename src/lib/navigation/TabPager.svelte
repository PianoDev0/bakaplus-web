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
    const elements: Record<string, HTMLElement | undefined> = {};
    let peekedTab = $state('');

    const tabs = $derived(app.tabOrder.filter((tab) => views[tab]));
    const activeIndex = $derived(tabs.indexOf(app.pendingTab));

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
        const tab = isDeepMenu ? undefined : tabs[activeIndex + step];
        return tab ? { mode: 'main', tab } : { mode: 'edge' };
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
        const detachSwipe = attachTabSwipe(root, {
            canStart: () =>
                !app.contextMenu &&
                !(app.pendingTab === 'menu' && app.pendingMenuView !== 'main' && !app.subSection) &&
                !isSwipeBlocked?.(),
            getActiveView: () => elements[app.pendingTab] ?? null,
            getView: (tab) => elements[tab] ?? null,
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
        return detachSwipe;
    });
</script>

<div bind:this={root} class="relative w-full h-full overflow-hidden">
    {@render children?.()}
    {#each tabs as tab, index (tab)}
        {@const View = hasView(tab) ? views[tab] : null}
        <div
            bind:this={elements[tab]}
            class="tab-view absolute inset-0 w-full h-full"
            class:is-active={index === activeIndex}
            class:is-before={index < activeIndex}
        >
            {#if View}<View />{/if}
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
