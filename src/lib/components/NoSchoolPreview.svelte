<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { haptic } from '$lib/animationEngine';

    interface PreviewItem {
        label: string;
        value: string;
    }

    let {
        title,
        subtitle,
        previewItems = []
    }: {
        title: string;
        subtitle: string;
        previewItems?: PreviewItem[];
    } = $props();
</script>

<div class="w-full max-w-xl mx-auto py-3">
    <div class="surface-card rounded-2xl p-5 sm:p-6 ring-1 ring-inset {app.lightMode ? 'ring-slate-200/90' : 'ring-white/10'} space-y-4 relative overflow-hidden">
        {#if previewItems.length > 0}
            <div class="relative rounded-xl p-3 space-y-2 {app.lightMode ? 'bg-slate-100/80 ring-1 ring-inset ring-slate-200' : 'bg-white/[0.03] ring-1 ring-inset ring-white/[0.07]'} select-none pointer-events-none">
                <span class="inline-block px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25">
                    Náhled po připojení
                </span>
                <div class="space-y-1.5 blur-[1.5px] opacity-60">
                    {#each previewItems as item}
                        <div class="flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg {app.lightMode ? 'bg-white' : 'bg-black/30'}">
                            <span class="text-xs font-bold truncate {app.lightMode ? 'text-zinc-800' : 'text-white/85'}">{item.label}</span>
                            <span class="text-xs font-black text-indigo-400 shrink-0">{item.value}</span>
                        </div>
                    {/each}
                </div>
            </div>
        {/if}

        <div class="space-y-1.5">
            <h2 class="text-lg font-black tracking-tight {app.lightMode ? 'text-slate-900' : 'text-white'}">{title}</h2>
            <p class="text-[12.5px] font-medium leading-relaxed {app.lightMode ? 'text-slate-500' : 'text-white/55'}">{subtitle}</p>
        </div>

        <button
            type="button"
            onclick={() => { haptic('medium'); app.showLinkBakalariModal = true; }}
            class="btn btn-soft w-full"
        >
            Připojit Bakaláři / EduPage
        </button>
    </div>
</div>
