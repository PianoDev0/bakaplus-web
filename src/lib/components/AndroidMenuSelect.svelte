<script lang="ts">
    import { tick } from 'svelte';
    import { haptic } from '$lib/animationEngine';

    export interface AndroidMenuOption {
        id: string;
        label: string;
        desc?: string;
    }

    let {
        options,
        value,
        onchange,
        lightMode = false,
        amoledMode = true,
        title = '',
        desc = '',
        icon = '',
        compact = false,
        ariaLabel = ''
    }: {
        options: AndroidMenuOption[];
        value: string;
        onchange: (id: string) => void;
        lightMode?: boolean;
        amoledMode?: boolean;
        title?: string;
        desc?: string;
        icon?: string;
        compact?: boolean;
        ariaLabel?: string;
    } = $props();

    let open = $state(false);
    let triggerEl = $state<HTMLButtonElement | null>(null);
    let menuEl = $state<HTMLDivElement | null>(null);
    let posStyle = $state('');

    const selected = $derived(options.find((o) => o.id === value) || options[0]);

    function portal(node: HTMLElement) {
        document.body.appendChild(node);
        return { destroy() { node.remove(); } };
    }

    async function computePosition() {
        if (!triggerEl || typeof window === 'undefined') return;
        const r = triggerEl.getBoundingClientRect();
        const estH = menuEl?.offsetHeight || Math.min(340, options.length * 48 + 12);
        const openUp = window.innerHeight - r.bottom < estH + 14 && r.top > estH + 14;
        const right = Math.max(12, Math.round(window.innerWidth - r.right + (compact ? 0 : 12)));
        const top = openUp ? Math.max(12, Math.round(r.top - estH - 4)) : Math.round(r.bottom + 4);
        posStyle = `top: ${top}px; right: ${right}px;`;
        await tick();
        if (!menuEl || !open) return;
        const realH = menuEl.offsetHeight;
        if (realH !== estH) {
            const flip = window.innerHeight - r.bottom < realH + 14 && r.top > realH + 14;
            const exactTop = flip ? Math.max(12, Math.round(r.top - realH - 4)) : Math.round(r.bottom + 4);
            posStyle = `top: ${exactTop}px; right: ${right}px;`;
        }
    }

    function toggle(e: Event) {
        e.stopPropagation();
        haptic('tick');
        open = !open;
        if (open) void computePosition();
    }

    function pick(id: string) {
        haptic('tick');
        open = false;
        if (id !== value) onchange(id);
    }

    $effect(() => {
        if (!open || typeof window === 'undefined') return;
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node | null;
            if (menuEl?.contains(t) || triggerEl?.contains(t)) return;
            open = false;
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') open = false;
        };
        const onScroll = (e: Event) => {
            if (e.target instanceof Node && menuEl?.contains(e.target)) return;
            open = false;
        };
        window.addEventListener('pointerdown', onDown, true);
        window.addEventListener('keydown', onKey);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onKey as any);
        return () => {
            window.removeEventListener('pointerdown', onDown, true);
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onKey as any);
        };
    });
</script>

<button
    bind:this={triggerEl}
    type="button"
    data-no-press-scale
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={ariaLabel || title || 'Vybrat možnost'}
    onclick={toggle}
    class={compact
        ? `w-full pt-3 pb-0.5 border-t ${lightMode ? 'border-slate-200/80 hover:bg-black/[0.02] active:bg-black/[0.04]' : 'border-white/[0.06] hover:bg-white/[0.02] active:bg-white/[0.04]'} flex items-center justify-between gap-3 text-left transition-colors rounded-b-lg`
        : `w-full p-3.5 sm:p-4 flex justify-between items-center gap-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl ${open
            ? (lightMode ? 'bg-black/[0.03]' : 'bg-white/[0.04]')
            : (lightMode ? 'hover:bg-slate-50/70 active:bg-black/[0.04]' : 'hover:bg-white/[0.02] active:bg-white/[0.04]')}`}
>
    {#if compact}
        <span class="text-[12px] font-bold {lightMode ? 'text-slate-700' : 'text-white/80'}">{title}</span>
    {:else}
        <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
            {#if icon}
                <div class="w-9 h-9 icon-squircle mu-icon shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d={icon} />
                    </svg>
                </div>
            {/if}
            <div class="text-left min-w-0">
                <h3 class="text-[clamp(12px,3vw,14px)] font-black {lightMode ? 'text-zinc-900' : 'text-white/90'}">{title}</h3>
                {#if desc}
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold {lightMode ? 'text-zinc-500' : 'text-white/40'} mt-0.5">{desc}</p>
                {/if}
            </div>
        </div>
    {/if}
    <span class="inline-flex items-center gap-1 text-[12.5px] font-semibold shrink-0 transition-colors {open
        ? (lightMode ? 'text-blue-600' : 'text-blue-400')
        : (lightMode ? 'text-zinc-500' : 'text-white/50')}">
        <span>{selected?.label || value}</span>
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="opacity-75 shrink-0" aria-hidden="true">
            <path d="m7 15 5 5 5-5" />
            <path d="m7 9 5-5 5 5" />
        </svg>
    </span>
</button>

{#if open}
    <div
        use:portal
        bind:this={menuEl}
        role="menu"
        style={posStyle}
        class="fixed z-[9600] min-w-[210px] max-w-[calc(100vw-24px)] rounded-2xl p-1.5 shadow-2xl ring-1 ring-inset {lightMode
            ? 'bg-white text-zinc-900 ring-black/12'
            : (amoledMode ? 'bg-[#1b1b20] text-white ring-white/16' : 'bg-[#282830] text-white ring-white/18')}"
    >
        {#each options as opt (opt.id)}
            {@const active = opt.id === value}
            <button
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onclick={(e) => { e.stopPropagation(); pick(opt.id); }}
                class="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors {active
                    ? (lightMode ? 'bg-blue-50 text-blue-700' : 'bg-blue-500/18 text-blue-300')
                    : (lightMode ? 'hover:bg-slate-100 text-zinc-800' : 'hover:bg-white/[0.08] text-white/90')}"
            >
                <div class="min-w-0">
                    <span class="block text-[13px] font-bold leading-tight">{opt.label}</span>
                    {#if opt.desc}
                        <span class="block text-[10.5px] opacity-60 leading-tight mt-0.5">{opt.desc}</span>
                    {/if}
                </div>
                {#if active}
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
                        <polyline points="20 6 9 17 4 12" />
                    </svg>
                {/if}
            </button>
        {/each}
    </div>
{/if}
