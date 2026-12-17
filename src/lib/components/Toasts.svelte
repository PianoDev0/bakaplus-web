<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { waapiToastIn, waapiToastOut } from '$lib/animationEngine';
</script>

<div class="fixed left-0 md:left-[84px] xl:left-[216px] right-0 z-[9800] p-4 flex flex-col items-center gap-2 pointer-events-none" style="top: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 50px + 0.5rem);">
    {#each app.toasts as toast (toast.id)}
    <div in:waapiToastIn out:waapiToastOut class="px-5 py-2.5 rounded-full shadow-lg ring-1 ring-inset pointer-events-auto flex items-center gap-2.5 transform-gpu will-change-transform {toast.type === 'success' ? 'bg-[#4f46e5] ring-white/20 text-white shadow-indigo-500/25' : (toast.type === 'error' ? 'bg-[#dc2626] ring-white/20 text-white shadow-red-500/25' : (app.lightMode ? 'bg-white ring-slate-200 text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.12)]' : 'bg-[#18181b] ring-white/15 text-white shadow-black/50'))}">
        {#if toast.type === 'success'}
            <svg class="w-4 h-4 shrink-0 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
            </svg>
        {:else if toast.type === 'error'}
            <svg class="w-4 h-4 shrink-0 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
        {:else}
            <svg class="w-4 h-4 shrink-0 {app.lightMode ? 'text-indigo-500' : 'text-white/70'}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
        {/if}
        <span class="text-[clamp(13px,3vw,14px)] font-semibold tracking-tight">{toast.text}</span>
    </div>
    {/each}
</div>
