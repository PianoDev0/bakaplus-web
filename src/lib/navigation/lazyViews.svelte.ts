import { untrack } from 'svelte';
import { app } from '$lib/store.svelte';
import { afterNextPaint, warmWhenIdle } from './idleWarmer';

interface LazyViewsOptions {
    active: () => string;
    warm: string[] | (() => string[]);
    initial: string;
    persistent?: string[];
    pinned?: () => string;
    enabled?: () => boolean;
}

export class LazyViews {
    #mountedAt = $state<Record<string, number>>({});
    #options: LazyViewsOptions;
    #epoch = $derived(app.data ? 1 : 0);

    constructor(options: LazyViewsOptions) {
        this.#options = options;
        this.#mountedAt[options.initial] = untrack(() => this.#epoch);

        $effect(() => {
            const view = options.active();
            const epoch = this.#epoch;
            const at = this.#mountedAt[view];
            if (!view || at === epoch) return;
            if (this.has(view)) {
                this.mount(view);
                return;
            }
            return afterNextPaint(() => this.mount(view));
        });

        $effect(() => {
            const epoch = this.#epoch;
            if (app.loading) return;
            if (options.enabled && !options.enabled()) return;
            const candidates = typeof options.warm === 'function' ? options.warm() : options.warm;
            const pending = candidates.filter((view) => untrack(() => this.#mountedAt[view]) !== epoch);
            if (pending.length === 0) return;
            return warmWhenIdle(pending.map((view) => () => this.mount(view)));
        });
    }

    has(view: string): boolean {
        const at = this.#mountedAt[view];
        if (at === undefined) return false;
        return (
            at === this.#epoch ||
            view === this.#options.active() ||
            view === this.#options.pinned?.() ||
            Boolean(this.#options.persistent?.includes(view))
        );
    }

    mount(view: string) {
        this.#mountedAt[view] = untrack(() => this.#epoch);
    }
}
