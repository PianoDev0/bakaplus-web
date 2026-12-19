import { untrack, type Component } from 'svelte';
import { warmWhenIdle } from './idleWarmer';

export type ViewLoader = { loader: () => Promise<{ default: Component<any> }> };
export type ViewSource = Component<any> | ViewLoader;

interface LazyViewsOptions {
    views: Record<string, ViewSource>;
    active: () => string;
    warm?: string[] | (() => string[]);
    initial: string;
    persistent?: string[];
    pinned?: () => string;
    enabled?: () => boolean;
    mountIdle?: boolean;
}

const mainPreloaders = new Set<(view: string) => void>();

export function registerMainViewPreloader(fn: (view: string) => void): () => void {
    mainPreloaders.add(fn);
    return () => mainPreloaders.delete(fn);
}

export function warmMainView(view: string) {
    for (const fn of mainPreloaders) fn(view);
}

function isLoader(src: ViewSource | undefined): src is ViewLoader {
    return typeof src === 'object' && src !== null && typeof (src as ViewLoader).loader === 'function';
}

export class LazyViews {
    #mounted = $state<Record<string, boolean>>({});
    #loaded = $state.raw<Record<string, Component<any>>>({});
    #failed = $state<Record<string, boolean>>({});
    #pending = new Map<string, Promise<Component<any> | null>>();
    #options: LazyViewsOptions;

    constructor(options: LazyViewsOptions) {
        this.#options = options;

        for (const [key, src] of Object.entries(options.views)) {
            if (!isLoader(src)) {
                this.#loaded[key] = src;
            }
        }

        if (options.initial && options.views[options.initial]) {
            this.mount(options.initial);
        }

        $effect(() => {
            const view = options.active();
            if (!view || !options.views[view]) return;
            this.mount(view);
        });

        $effect(() => {
            if (!options.warm) return;
            if (options.enabled && !options.enabled()) return;
            const candidates = typeof options.warm === 'function' ? options.warm() : options.warm;
            const unloaded = candidates.filter((v) => !untrack(() => this.#loaded[v]) && options.views[v]);
            if (unloaded.length === 0) return;
            return warmWhenIdle(
                unloaded.map((view) => () => { void this.preload(view); }),
                { initialDelayMs: 900, stepGapMs: 220, inputQuietMs: 650 }
            );
        });

        $effect(() => {
            if (!options.mountIdle || !options.warm) return;
            if (options.enabled && !options.enabled()) return;
            const candidates = typeof options.warm === 'function' ? options.warm() : options.warm;
            const unmounted = candidates.filter((v) => !untrack(() => this.#mounted[v]) && options.views[v]);
            if (unmounted.length === 0) return;
            return warmWhenIdle(
                unmounted.map((view) => () => { this.mount(view); }),
                { initialDelayMs: 2200, stepGapMs: 650, inputQuietMs: 1100, minIdleRemainingMs: 16 }
            );
        });
    }

    preload(view: string): Promise<Component<any> | null> {
        const ready = untrack(() => this.#loaded[view]);
        if (ready) return Promise.resolve(ready);
        const existing = this.#pending.get(view);
        if (existing) return existing;

        const src = this.#options.views[view];
        if (!src) return Promise.resolve(null);
        if (!isLoader(src)) {
            this.#loaded = { ...this.#loaded, [view]: src };
            return Promise.resolve(src);
        }

        if (untrack(() => this.#failed[view])) {
            this.#failed = { ...this.#failed, [view]: false };
        }

        const promise = src
            .loader()
            .then((mod) => {
                const comp = mod?.default ?? (mod as unknown as Component<any>);
                if (comp) {
                    this.#loaded = { ...this.#loaded, [view]: comp };
                    return comp;
                }
                this.#failed = { ...this.#failed, [view]: true };
                return null;
            })
            .catch(() => {
                this.#failed = { ...this.#failed, [view]: true };
                return null;
            })
            .finally(() => {
                this.#pending.delete(view);
            });

        this.#pending.set(view, promise);
        return promise;
    }

    component(view: string): Component<any> | null {
        return this.#loaded[view] ?? null;
    }

    failed(view: string): boolean {
        return Boolean(this.#failed[view] && !this.#loaded[view]);
    }

    isMounted(view: string): boolean {
        return Boolean(this.#mounted[view]);
    }

    has(view: string): boolean {
        return Boolean(
            this.#mounted[view] ||
            view === this.#options.active() ||
            view === this.#options.pinned?.() ||
            this.#options.persistent?.includes(view)
        );
    }

    mount(view: string) {
        if (!view || !this.#options.views[view]) return;
        if (!untrack(() => this.#mounted[view])) {
            this.#mounted[view] = true;
        }
        if (!untrack(() => this.#loaded[view])) {
            void this.preload(view);
        }
    }

    retry(view: string) {
        if (!view || !this.#options.views[view]) return;
        this.#failed = { ...this.#failed, [view]: false };
        this.mount(view);
    }
}
