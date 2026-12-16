<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { app, API_BASE } from '$lib/store.svelte';

    let status = $state<'loading' | 'success' | 'error'>('loading');
    let message = $state('Ověřuji tvůj e-mail...');
    let verifiedEmail = $state('');
    let lightMode = $state(false);

    onMount(async () => {
        if (typeof window !== 'undefined') {
            lightMode = localStorage.getItem('lightMode') === 'true';
            const params = new URLSearchParams(window.location.search);
            const token = params.get('token') || '';
            if (!token) {
                status = 'error';
                message = 'V odkazu chybí ověřovací token.';
                return;
            }
            try {
                const res = await fetch(`${API_BASE}/api/auth/verify-email-link`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    status = 'success';
                    verifiedEmail = data.email || '';
                    message = 'E-mailová adresa byla úspěšně ověřena.';
                    if (localStorage.getItem('studentPlusToken')) {
                        await app.loadCentralSession();
                    }
                } else {
                    status = 'error';
                    message = data.error || 'Ověřovací odkaz je neplatný nebo vypršel.';
                }
            } catch {
                status = 'error';
                message = 'Nepodařilo se spojit se serverem.';
            }
        }
    });
</script>

<div class="flex flex-col items-center justify-center min-h-[100dvh] bg-[var(--app-bg)] text-[var(--app-text)] p-6">
    <div class="w-full max-w-sm rounded-2xl p-6 text-center space-y-4 ring-1 ring-inset {lightMode ? 'bg-white ring-black/10 shadow-lg' : 'bg-[#121215] ring-white/10 shadow-2xl'}">
        <div class="flex items-center justify-center gap-1.5">
            <span class="text-2xl font-black tracking-tight {lightMode ? 'text-zinc-900' : 'text-white'}">Student</span>
            <span class="px-2.5 py-0.5 rounded-lg text-xs font-black bg-red-500 text-white">PLUS</span>
        </div>

        {#if status === 'loading'}
            <div class="w-9 h-9 mx-auto border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            <p class="text-sm font-semibold opacity-75">{message}</p>
        {:else if status === 'success'}
            <div class="w-12 h-12 mx-auto rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/30 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <h1 class="text-lg font-black {lightMode ? 'text-zinc-900' : 'text-white'}">E-mail ověřen</h1>
            <p class="text-xs font-medium opacity-70">{verifiedEmail ? `${verifiedEmail} · ` : ''}{message}</p>
            <button
                onclick={() => goto('/dashboard', { replaceState: true })}
                class="btn btn-primary w-full"
            >
                Pokračovat do Student+
            </button>
        {:else}
            <div class="w-12 h-12 mx-auto rounded-full bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-500/30 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </div>
            <h1 class="text-lg font-black {lightMode ? 'text-zinc-900' : 'text-white'}">Ověření se nezdařilo</h1>
            <p class="text-xs font-medium text-red-400">{message}</p>
            <button
                onclick={() => goto('/', { replaceState: true })}
                class="btn w-full {lightMode ? 'bg-zinc-900 text-white' : 'btn-secondary'}"
            >
                Zpět do aplikace
            </button>
        {/if}
    </div>
</div>
