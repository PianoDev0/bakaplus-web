<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { API_BASE } from '$lib/store.svelte';

    let status = $state<'form' | 'success' | 'error'>('form');
    let token = $state('');
    let newPassword = $state('');
    let confirmPassword = $state('');
    let showPassword = $state(false);
    let isSubmitting = $state(false);
    let message = $state('');
    let lightMode = $state(false);

    onMount(() => {
        if (typeof window !== 'undefined') {
            lightMode = localStorage.getItem('lightMode') === 'true';
            const params = new URLSearchParams(window.location.search);
            token = params.get('token') || '';
            if (!token) {
                status = 'error';
                message = 'V odkazu chybí token pro obnovení hesla.';
            }
        }
    });

    async function handleReset(e: SubmitEvent) {
        e.preventDefault();
        if (isSubmitting) return;
        message = '';

        if (newPassword.length < 6) {
            message = 'Nové heslo musí mít alespoň 6 znaků.';
            return;
        }
        if (newPassword !== confirmPassword) {
            message = 'Hesla se neshodují.';
            return;
        }

        isSubmitting = true;
        try {
            const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                status = 'success';
                message = data.email ? `Heslo pro ${data.email} bylo úspěšně změněno.` : 'Heslo bylo úspěšně změněno.';
            } else {
                status = 'error';
                message = data.error || 'Odkaz pro obnovení hesla je neplatný nebo vypršel.';
            }
        } catch {
            message = 'Nepodařilo se spojit se serverem.';
        } finally {
            isSubmitting = false;
        }
    }
</script>

<div class="flex flex-col items-center justify-center min-h-[100dvh] bg-[var(--app-bg)] text-[var(--app-text)] p-6">
    <div class="w-full max-w-sm rounded-2xl p-6 text-center space-y-4 ring-1 ring-inset {lightMode ? 'bg-white ring-black/10 shadow-lg' : 'bg-[#121215] ring-white/10 shadow-2xl'}">
        <div class="flex items-center justify-center gap-1.5">
            <span class="text-2xl font-black tracking-tight {lightMode ? 'text-zinc-900' : 'text-white'}">Student</span>
            <span class="px-2.5 py-0.5 rounded-lg text-xs font-black bg-red-500 text-white">PLUS</span>
        </div>

        {#if status === 'success'}
            <div class="w-12 h-12 mx-auto rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/30 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <h1 class="text-lg font-black {lightMode ? 'text-zinc-900' : 'text-white'}">Heslo změněno</h1>
            <p class="text-xs font-medium opacity-70">{message}</p>
            <button
                onclick={() => goto('/', { replaceState: true })}
                class="btn btn-primary w-full"
            >
                Přihlásit se
            </button>
        {:else if status === 'error'}
            <div class="w-12 h-12 mx-auto rounded-full bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-500/30 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </div>
            <h1 class="text-lg font-black {lightMode ? 'text-zinc-900' : 'text-white'}">Obnovení se nezdařilo</h1>
            <p class="text-xs font-medium text-red-400">{message}</p>
            <button
                onclick={() => goto('/', { replaceState: true })}
                class="btn w-full {lightMode ? 'bg-zinc-900 text-white' : 'btn-secondary'}"
            >
                Zpět na přihlášení
            </button>
        {:else}
            <h1 class="text-lg font-black {lightMode ? 'text-zinc-900' : 'text-white'}">Nastavení nového hesla</h1>
            <form onsubmit={handleReset} class="space-y-3 text-left">
                <div class="relative">
                    <input
                        bind:value={newPassword}
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Nové heslo (min. 6 znaků)"
                        class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 pr-11 py-3 outline-none font-semibold text-[13.5px] focus:ring-indigo-500/50"
                    />
                    {#if newPassword}
                        <button
                            type="button"
                            aria-label={showPassword ? 'Skrýt heslo' : 'Zobrazit heslo'}
                            onclick={() => showPassword = !showPassword}
                            class="absolute inset-y-0 right-0 pr-3.5 flex items-center {lightMode ? 'text-zinc-400 hover:text-zinc-700' : 'text-white/35 hover:text-white/75'}"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                        </button>
                    {/if}
                </div>
                <input
                    bind:value={confirmPassword}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Potvrzení nového hesla"
                    class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3 outline-none font-semibold text-[13.5px] focus:ring-indigo-500/50"
                />
                {#if message}
                    <p class="text-xs font-bold text-red-400 text-center">{message}</p>
                {/if}
                <button
                    type="submit"
                    disabled={isSubmitting}
                    class="btn btn-primary w-full"
                >
                    {isSubmitting ? 'Ukládám...' : 'Uložit nové heslo'}
                </button>
            </form>
        {/if}
    </div>
</div>
