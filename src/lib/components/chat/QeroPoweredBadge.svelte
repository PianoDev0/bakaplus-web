<script lang="ts">
    import { app } from '$lib/store.svelte';

    function handleOpenQero(e: MouseEvent) {
        if (typeof window === 'undefined') return;
        const android = (window as any).AndroidApp;
        if (android?.openUrl) {
            e.preventDefault();
            android.openUrl('https://qero.chat');
        }
    }
</script>

<a
    href="https://qero.chat"
    target="_blank"
    rel="external noopener noreferrer"
    onclick={handleOpenQero}
    class="inline-flex items-center gap-1.5 py-0.5 text-[10.5px] font-semibold tracking-tight opacity-45 hover:opacity-80 transition-opacity select-none {app.lightMode
        ? 'text-slate-600'
        : 'text-white/60'}"
>
    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-80">
        <circle cx="11.5" cy="11.5" r="6.5" />
        <path d="m16 16 4 4" />
    </svg>
    <span>Powered by <strong class="font-bold">Qero chat</strong></span>
    <span class="text-[9px] font-black uppercase tracking-wider opacity-75">BETA</span>
</a>
