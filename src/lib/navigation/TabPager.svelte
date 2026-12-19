<script lang="ts">
    import { onMount, type Snippet } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { LazyViews, registerMainViewPreloader, type ViewSource } from './lazyViews.svelte';
    import { attachTabSwipe, type SwipeTarget } from './tabSwipe';

    interface Props {
        views: Record<string, ViewSource>;
        isSwipeBlocked?: () => boolean;
        children?: Snippet;
    }

    let { views, isSwipeBlocked, children }: Props = $props();

    let root: HTMLElement;
    const elements: Record<string, HTMLElement | undefined> = {};
    let peekedTab = $state('');

    const tabs = $derived(app.tabOrder.filter((tab) => views[tab]));
    const activeIndex = $derived(tabs.indexOf(app.pendingTab));

    const lazy = new LazyViews({
        views: (() => views)(),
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
        pinned: () => peekedTab,
        enabled: () => !app.loading,
        mountIdle: true
    });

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
        if (tab === 'marks') app.setSubTabImmediate('marks', goNext ? 'subjects' : 'certificates');
        else if (tab === 'homeworks') app.setSubTabImmediate('homeworks', goNext ? 'all' : 'history');
        app.setTabImmediate(tab);
    }

    function commitSub(goNext: boolean) {
        const section = app.subSection;
        if (!section) return;
        const step = goNext ? 1 : -1;
        const list = app.subTabs[section];
        const next = list[list.indexOf(app.getPendingSubTab(section) ?? '') + step];
        if (!next) return;
        app.subSlideDirection = step;
        app.setSubTabImmediate(section, next);
    }

    onMount(() => {
        const unregisterPreloader = registerMainViewPreloader((tab) => {
            if (views[tab]) void lazy.preload(tab);
        });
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
                lazy.mount(tab);
            },
            onCommitMain: commitMain,
            onCommitSub: commitSub,
            onIdle: () => {
                peekedTab = '';
            }
        });
        return () => {
            unregisterPreloader();
            detachSwipe();
        };
    });
</script>

<div bind:this={root} class="relative w-full h-full overflow-hidden">
    {@render children?.()}
    {#each tabs as tab, index (tab)}
        {@const shouldShow = lazy.has(tab)}
        {@const View = shouldShow ? lazy.component(tab) : null}
        <div
            bind:this={elements[tab]}
            class="tab-view absolute inset-0 w-full h-full"
            class:is-active={index === activeIndex}
            class:is-before={index < activeIndex}
        >
            {#if View}
                <View />
            {:else if lazy.failed(tab)}
                <div class="w-full h-full flex flex-col items-center justify-center gap-3 px-6 text-center">
                    <p class="text-sm font-bold opacity-70">Nepodařilo se načíst obrazovku</p>
                    <button type="button" onclick={() => lazy.retry(tab)} class="btn btn-primary btn-sm">Zkusit znovu</button>
                </div>
            {:else if shouldShow || app.pendingTab === tab}
                <div class="w-full h-full px-3 max-w-4xl mx-auto pt-[calc(max(0.5rem,calc(env(safe-area-inset-top)+0.25rem))+52px+0.75rem)] space-y-2.5 skeleton-group">
                    <div class="h-12 w-full rounded-xl skeleton border-0"></div>
                    <div class="h-20 w-full rounded-xl skeleton border-0 opacity-80"></div>
                    <div class="h-20 w-full rounded-xl skeleton border-0 opacity-60"></div>
                </div>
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
