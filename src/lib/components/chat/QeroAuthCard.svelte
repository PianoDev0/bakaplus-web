<script lang="ts">
    import { onDestroy, untrack } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { qero, validateQeroPassword } from '$lib/qero/qero.svelte';
    import { haptic, waapiFade } from '$lib/animationEngine';
    import QeroPoweredBadge from './QeroPoweredBadge.svelte';

    type AuthMode = 'login' | 'register' | 'forgot' | 'invite' | 'token';

    let mode = $state<AuthMode>('login');
    let hostInput = $state(qero.apiHost);
    let showMoreOptions = $state(false);
    let showAdvancedConfig = $state(false);

    let email = $state('');
    let password = $state('');
    let showPassword = $state(false);
    let remember = $state(true);

    let regName = $state('');
    let regPasswordConfirm = $state('');
    let agreeTerms = $state(false);
    let ageConfirmed = $state(false);
    let agreeNews = $state(false);

    let manualCaptcha = $state('');
    let siteKeyInput = $state(qero.turnstileSiteKey);

    let inviteToken = $state('');
    let inviteName = $state('');
    let invitePassword = $state('');

    let jwtToken = $state('');

    let forgotStep = $state<'email' | 'reset'>('email');
    let resetToken = $state('');
    let resetNewPassword = $state('');
    let infoMsg = $state('');

    let turnstileWidgetEl = $state<HTMLElement | null>(null);
    let turnstileToken = $state('');
    let turnstileStatus = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
    let turnstileErrorCode = $state<string>('');
    let turnstileWidgetId: any = null;
    let lastRenderedSig = '';
    let renderSeq = 0;
    let scriptLoadPromise: Promise<void> | null = null;

    const currentHostname = $derived(typeof window !== 'undefined' ? window.location.hostname : '');
    const isIpLoopback = $derived(currentHostname === '127.0.0.1');
    const localhostUrl = $derived(
        typeof window !== 'undefined'
            ? `${window.location.protocol}//localhost${window.location.port ? ':' + window.location.port : ''}${window.location.pathname}`
            : ''
    );

    const headerSubtitle = $derived.by(() => {
        switch (mode) {
            case 'register':
                return 'Vytvoř si účet v Qero';
            case 'forgot':
                return 'Obnovení hesla';
            case 'invite':
                return 'Přijetí pozvánky';
            case 'token':
                return 'Přihlášení tokenem';
            default:
                return 'Přihlas se ke svému účtu';
        }
    });

    const canSubmitRegister = $derived(
        !qero.authLoading &&
            regName.trim().length >= 3 &&
            email.trim().length > 0 &&
            password.length >= 6 &&
            regPasswordConfirm.length > 0 &&
            agreeTerms &&
            ageConfirmed
    );

    const turnstileErrorHint = $derived.by(() => {
        const code = turnstileErrorCode;
        if (!code) return '';
        if (code === 'script') {
            return 'Nepodařilo se načíst ověření proti robotům (zkontroluj síť nebo adblocker).';
        }
        if (code === '110200') {
            return `Doména „${currentHostname}“ není u tohoto Turnstile klíče povolená (chyba 110200).`;
        }
        if (code === '110100' || code === '400020') {
            return `Neplatný Turnstile site key (chyba ${code}).`;
        }
        return `Ověření proti robotům selhalo (${code}). Zkus to znovu.`;
    });

    $effect(() => {
        if (qero.turnstileSiteKey && !siteKeyInput) {
            siteKeyInput = qero.turnstileSiteKey;
        }
    });

    function applyHost(next: string) {
        haptic('tick');
        qero.setApiHost(next);
        hostInput = qero.apiHost;
    }

    function switchMode(next: AuthMode) {
        if (mode === next) return;
        haptic('tick');
        mode = next;
        qero.authError = '';
        infoMsg = '';
        turnstileToken = '';
        if (next === 'forgot') {
            forgotStep = 'email';
        }
    }

    function clearRenderedTurnstile() {
        const ts = (window as any)?.turnstile;
        if (ts && turnstileWidgetId !== null) {
            try { ts.remove(turnstileWidgetId); } catch {}
        }
        turnstileWidgetId = null;
        lastRenderedSig = '';
        turnstileToken = '';
    }

    function resetTurnstileIfActive() {
        turnstileToken = '';
        manualCaptcha = '';
        const ts = (window as any)?.turnstile;
        if (ts && turnstileWidgetId !== null) {
            try { ts.reset(turnstileWidgetId); } catch {}
        }
    }

    function loadTurnstileScript(): Promise<void> {
        if ((window as any).turnstile) return Promise.resolve();
        if (scriptLoadPromise) return scriptLoadPromise;

        scriptLoadPromise = new Promise<void>((resolve, reject) => {
            const existing = document.querySelector('script[data-qero-turnstile]') as HTMLScriptElement | null;
            if (existing) {
                existing.addEventListener('load', () => resolve(), { once: true });
                existing.addEventListener('error', () => {
                    existing.remove();
                    scriptLoadPromise = null;
                    reject(new Error('Turnstile script failed'));
                }, { once: true });
                return;
            }
            const s = document.createElement('script');
            s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            s.async = true;
            s.defer = true;
            s.dataset.qeroTurnstile = '1';
            s.onload = () => resolve();
            s.onerror = () => {
                s.remove();
                scriptLoadPromise = null;
                reject(new Error('Turnstile se nepodařilo načíst.'));
            };
            document.head.appendChild(s);
        });
        return scriptLoadPromise;
    }

    async function ensureTurnstileRendered(force = false) {
        const key = siteKeyInput.trim();
        const el = turnstileWidgetEl;
        if (!key || !el) return;
        qero.setTurnstileSiteKey(key);

        const sig = `${key}|${app.lightMode ? 'light' : 'dark'}|${mode}|${forgotStep}`;
        if (!force && sig === lastRenderedSig && turnstileWidgetId !== null) return;

        const seq = ++renderSeq;
        turnstileStatus = 'loading';
        turnstileErrorCode = '';
        try {
            await loadTurnstileScript();
        } catch {
            if (seq !== renderSeq) return;
            turnstileStatus = 'error';
            turnstileErrorCode = 'script';
            return;
        }
        if (seq !== renderSeq) return;

        const ts = (window as any).turnstile;
        if (!ts || !turnstileWidgetEl) {
            turnstileStatus = 'error';
            turnstileErrorCode = 'script';
            return;
        }

        if (typeof ts.ready === 'function') {
            await new Promise<void>((res) => {
                try { ts.ready(() => res()); } catch { res(); }
            });
            if (seq !== renderSeq || !turnstileWidgetEl) return;
        }

        clearRenderedTurnstile();
        turnstileWidgetEl.innerHTML = '';
        try {
            turnstileWidgetId = ts.render(turnstileWidgetEl, {
                sitekey: key,
                theme: app.lightMode ? 'light' : 'dark',
                callback: (tok: string) => {
                    turnstileToken = tok;
                    turnstileErrorCode = '';
                    turnstileStatus = 'ready';
                },
                'expired-callback': () => {
                    turnstileToken = '';
                },
                'error-callback': (code: unknown) => {
                    turnstileToken = '';
                    turnstileStatus = 'error';
                    turnstileErrorCode = code !== undefined && code !== null ? String(code) : 'unknown';
                    return true;
                }
            });
            lastRenderedSig = sig;
            if (turnstileStatus !== 'error') {
                turnstileStatus = 'ready';
            }
        } catch (err: any) {
            turnstileStatus = 'error';
            turnstileErrorCode = err?.message || 'render';
        }
    }

    const needsCaptchaWidget = $derived(
        mode === 'login' || mode === 'register' || (mode === 'forgot' && forgotStep === 'email')
    );

    $effect(() => {
        const el = turnstileWidgetEl;
        const key = siteKeyInput.trim();
        const theme = app.lightMode ? 'light' : 'dark';
        const m = mode;
        const fs = forgotStep;
        const active = needsCaptchaWidget;
        if (!active || !el || !key) {
            if (!active) untrack(() => clearRenderedTurnstile());
            return;
        }
        void theme;
        void m;
        void fs;
        untrack(() => {
            void ensureTurnstileRendered(false);
        });
    });

    onDestroy(() => {
        clearRenderedTurnstile();
    });

    async function submitLogin() {
        qero.setApiHost(hostInput);
        const cap = turnstileToken || manualCaptcha;
        const ok = await qero.loginWithPassword(email, password, cap, remember);
        if (!ok) resetTurnstileIfActive();
    }

    async function submitRegister() {
        qero.setApiHost(hostInput);
        qero.authError = '';
        if (regName.trim().length < 3 || regName.trim().length > 20) {
            qero.authError = 'Přezdívka musí mít 3 až 20 znaků.';
            return;
        }
        const pwErr = validateQeroPassword(password);
        if (pwErr) {
            qero.authError = pwErr;
            return;
        }
        if (password !== regPasswordConfirm) {
            qero.authError = 'Hesla se neshodují.';
            return;
        }
        const cap = turnstileToken || manualCaptcha;
        const ok = await qero.register({
            name: regName,
            email,
            password,
            agreeTerms,
            ageConfirmed,
            agreeNews,
            remember,
            captchaToken: cap
        });
        if (!ok) resetTurnstileIfActive();
    }

    async function submitInvite() {
        qero.setApiHost(hostInput);
        await qero.acceptInvite(inviteToken, inviteName, invitePassword, remember);
    }

    async function submitToken() {
        qero.setApiHost(hostInput);
        await qero.loginWithToken(jwtToken);
    }

    async function submitForgot() {
        qero.setApiHost(hostInput);
        qero.authError = '';
        infoMsg = '';
        qero.authLoading = true;
        try {
            if (forgotStep === 'email') {
                const cap = turnstileToken || manualCaptcha;
                infoMsg = await qero.forgotPassword(email, cap);
                forgotStep = 'reset';
                resetTurnstileIfActive();
            } else {
                infoMsg = await qero.resetPassword(resetToken, resetNewPassword);
                mode = 'login';
            }
        } catch (err: any) {
            qero.authError = err?.message || 'Akce se nezdařila.';
            resetTurnstileIfActive();
        } finally {
            qero.authLoading = false;
        }
    }

    const inputClass = $derived(
        `w-full min-h-[42px] sm:min-h-[46px] px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl text-[14px] sm:text-[14.5px] font-semibold outline-none border transition-colors ${
            app.lightMode
                ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500 focus:bg-white'
                : 'bg-black/25 border-white/10 text-white focus:border-indigo-500'
        }`
    );

    const labelClass = $derived(
        `block text-[11.5px] sm:text-[12px] font-bold mb-0.5 sm:mb-1 ${app.lightMode ? 'text-slate-600' : 'text-white/65'}`
    );
</script>

{#snippet eyeToggle(visible: boolean, onToggle: () => void)}
    <button
        type="button"
        aria-label={visible ? 'Skrýt heslo' : 'Zobrazit heslo'}
        onclick={() => { haptic('tick'); onToggle(); }}
        class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center transition-colors {app.lightMode
            ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/60'
            : 'text-white/45 hover:text-white/85 hover:bg-white/10'}"
    >
        {#if visible}
            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>
        {:else}
            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>
        {/if}
    </button>
{/snippet}

{#snippet turnstileBox()}
    {#if siteKeyInput.trim() || qero.captchaRequired || manualCaptcha}
        <div class="space-y-2">
            {#if siteKeyInput.trim()}
                <div bind:this={turnstileWidgetEl} class="min-h-[65px] flex items-center justify-center"></div>
            {/if}

            {#if turnstileStatus === 'error' && turnstileErrorHint}
                <div class="rounded-xl p-2.5 text-[11.5px] font-semibold space-y-2 bg-amber-500/12 text-amber-300 ring-1 ring-inset ring-amber-500/25">
                    <div class="flex items-center justify-between gap-2">
                        <p>{turnstileErrorHint}</p>
                        <button
                            type="button"
                            onclick={() => void ensureTurnstileRendered(true)}
                            class="shrink-0 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-300"
                        >
                            Zkusit znovu
                        </button>
                    </div>
                    {#if turnstileErrorCode === '110200' && isIpLoopback && localhostUrl}
                        <a
                            href={localhostUrl}
                            class="inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-black text-[11.5px]"
                        >
                            Otevřít přes localhost
                        </a>
                    {/if}
                </div>
            {/if}
        </div>
    {/if}
{/snippet}

<div class="max-w-md mx-auto w-full" in:waapiFade>
    <div
        class="rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 ring-1 ring-inset space-y-2.5 sm:space-y-4 {app.lightMode
            ? 'bg-white ring-slate-200/90 shadow-sm'
            : 'surface-card ring-white/10'}"
    >
        <div class="flex items-center gap-3">
            <div class="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25 flex items-center justify-center shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </div>
            <div class="min-w-0">
                <h2 class="text-[16px] sm:text-[18px] font-black tracking-tight leading-tight {app.lightMode ? 'text-slate-900' : 'text-white'}">
                    Qero Chat
                </h2>
                <p class="text-[11.5px] sm:text-[12.5px] font-semibold mt-0.5 truncate {app.lightMode ? 'text-slate-500' : 'text-white/55'}">
                    {headerSubtitle}
                </p>
            </div>
        </div>

        {#if !app.isGuest && app.centralUser?.username && qero.apiHost === 'https://api.qero.chat' && (mode === 'login' || mode === 'register')}
            <div class="rounded-xl px-3 py-1.5 text-[11px] font-semibold leading-snug ring-1 ring-inset {app.lightMode
                ? 'bg-indigo-50/70 text-indigo-800 ring-indigo-200/80'
                : 'bg-indigo-500/10 text-indigo-200/90 ring-indigo-400/20'}">
                Propojí se s účtem Student+ (<span class="font-black">@{app.centralUser.username}</span>) – na ostatních zařízeních se už nemusíš přihlašovat znovu.
            </div>
        {/if}

        {#if mode === 'login' || mode === 'register'}
            <div class="seg-group">
                <button
                    type="button"
                    onclick={() => switchMode('login')}
                    class="seg-btn {mode === 'login' ? 'is-active' : ''}"
                >
                    Přihlášení
                </button>
                <button
                    type="button"
                    onclick={() => switchMode('register')}
                    class="seg-btn {mode === 'register' ? 'is-active' : ''}"
                >
                    Registrace
                </button>
            </div>
        {:else if mode === 'invite' || mode === 'token'}
            <button
                type="button"
                onclick={() => switchMode('login')}
                class="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl text-[12px] font-bold transition-colors {app.lightMode
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    : 'bg-white/[0.07] hover:bg-white/12 text-white/80'}"
            >
                ← Zpět na přihlášení
            </button>
        {/if}

        {#if qero.authError}
            <div class="rounded-xl p-2.5 text-[12px] font-bold bg-rose-500/15 text-rose-400 ring-1 ring-inset ring-rose-500/25">
                {qero.authError}
            </div>
        {/if}
        {#if infoMsg}
            <div class="rounded-xl p-2.5 text-[12px] font-bold bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25">
                {infoMsg}
            </div>
        {/if}

        {#if mode === 'login'}
            <form onsubmit={(e) => { e.preventDefault(); void submitLogin(); }} class="space-y-2 sm:space-y-3">
                <div>
                    <label for="qero-login-email" class={labelClass}>E-mail</label>
                    <input
                        id="qero-login-email"
                        type="email"
                        bind:value={email}
                        placeholder="tvuj@email.cz"
                        autocomplete="email"
                        class={inputClass}
                    />
                </div>

                <div>
                    <label for="qero-login-password" class={labelClass}>Heslo</label>
                    <div class="relative">
                        <input
                            id="qero-login-password"
                            type={showPassword ? 'text' : 'password'}
                            bind:value={password}
                            placeholder="Zadej heslo"
                            autocomplete="current-password"
                            class="{inputClass} pr-12"
                        />
                        {@render eyeToggle(showPassword, () => (showPassword = !showPassword))}
                    </div>
                </div>

                <div class="flex items-center justify-between gap-2">
                    <label class="flex items-center gap-2 cursor-pointer select-none min-h-[32px]">
                        <input
                            type="checkbox"
                            bind:checked={remember}
                            class="w-4 h-4 accent-indigo-600 rounded"
                        />
                        <span class="text-[12px] font-semibold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">
                            Zůstat přihlášen
                            <span class="font-normal {app.lightMode ? 'text-slate-400' : 'text-white/40'}">(90 dní)</span>
                        </span>
                    </label>

                    <button
                        type="button"
                        onclick={() => switchMode('forgot')}
                        class="min-h-[32px] px-1 text-[12px] font-bold text-indigo-400 hover:text-indigo-300 shrink-0"
                    >
                        Zapomenuté heslo?
                    </button>
                </div>

                {@render turnstileBox()}

                <button
                    type="submit"
                    disabled={qero.authLoading}
                    class="btn btn-primary btn-lg w-full"
                >
                    {qero.authLoading ? 'Přihlašuji…' : 'Přihlásit se'}
                </button>
            </form>
        {:else if mode === 'register'}
            <form onsubmit={(e) => { e.preventDefault(); void submitRegister(); }} class="space-y-2 sm:space-y-3">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                        <label for="qero-reg-name" class={labelClass}>Přezdívka (3–20 znaků)</label>
                        <input
                            id="qero-reg-name"
                            type="text"
                            bind:value={regName}
                            minlength={3}
                            maxlength={20}
                            placeholder="Jak ti říkat"
                            autocomplete="nickname"
                            class={inputClass}
                        />
                    </div>

                    <div>
                        <label for="qero-reg-email" class={labelClass}>E-mail</label>
                        <input
                            id="qero-reg-email"
                            type="email"
                            bind:value={email}
                            placeholder="tvuj@email.cz"
                            autocomplete="email"
                            class={inputClass}
                        />
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                        <label for="qero-reg-password" class={labelClass}>Heslo (6–50, bez emoji)</label>
                        <div class="relative">
                            <input
                                id="qero-reg-password"
                                type={showPassword ? 'text' : 'password'}
                                bind:value={password}
                                placeholder="Vytvoř heslo"
                                autocomplete="new-password"
                                class="{inputClass} pr-12"
                            />
                            {@render eyeToggle(showPassword, () => (showPassword = !showPassword))}
                        </div>
                    </div>

                    <div>
                        <label for="qero-reg-password-confirm" class={labelClass}>Potvrzení hesla</label>
                        <input
                            id="qero-reg-password-confirm"
                            type={showPassword ? 'text' : 'password'}
                            bind:value={regPasswordConfirm}
                            placeholder="Heslo znovu"
                            autocomplete="new-password"
                            class={inputClass}
                        />
                    </div>
                </div>

                <div class="space-y-1.5 pt-0.5 text-[11.5px]">
                    <label class="flex items-start gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            bind:checked={agreeTerms}
                            class="mt-0.5 w-4 h-4 accent-indigo-600 rounded shrink-0"
                        />
                        <span class="leading-snug font-semibold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">
                            Souhlasím s
                            <a
                                href="https://qero.chat/conditions"
                                onclick={(e) => {
                                    e.preventDefault();
                                    app.openExternalUrl('https://qero.chat/conditions');
                                }}
                                class="text-indigo-400 underline underline-offset-2 hover:text-indigo-300"
                            >podmínkami používání</a>
                        </span>
                    </label>

                    <label class="flex items-start gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            bind:checked={ageConfirmed}
                            class="mt-0.5 w-4 h-4 accent-indigo-600 rounded shrink-0"
                        />
                        <span class="leading-snug font-semibold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">
                            Potvrzuji, že splňuji věkovou hranici dle podmínek
                        </span>
                    </label>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <label class="flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                bind:checked={agreeNews}
                                class="w-4 h-4 accent-indigo-600 rounded shrink-0"
                            />
                            <span class="leading-snug {app.lightMode ? 'text-slate-500' : 'text-white/55'}">
                                Novinky e-mailem
                            </span>
                        </label>

                        <label class="flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                bind:checked={remember}
                                class="w-4 h-4 accent-indigo-600 rounded shrink-0"
                            />
                            <span class="leading-snug {app.lightMode ? 'text-slate-600' : 'text-white/70'}">
                                Zůstat přihlášen (90 dní)
                            </span>
                        </label>
                    </div>
                </div>

                {@render turnstileBox()}

                <button
                    type="submit"
                    disabled={!canSubmitRegister}
                    class="btn btn-primary btn-lg w-full"
                >
                    {qero.authLoading ? 'Vytvářím účet…' : 'Vytvořit účet'}
                </button>
            </form>
        {:else if mode === 'forgot'}
            <form onsubmit={(e) => { e.preventDefault(); void submitForgot(); }} class="space-y-3">
                {#if forgotStep === 'email'}
                    <div>
                        <label for="qero-forgot-email" class={labelClass}>E-mail účtu Qero</label>
                        <input
                            id="qero-forgot-email"
                            type="email"
                            bind:value={email}
                            placeholder="tvuj@email.cz"
                            autocomplete="email"
                            class={inputClass}
                        />
                    </div>
                    {@render turnstileBox()}
                    <div class="flex justify-end">
                        <button
                            type="button"
                            onclick={() => { haptic('tick'); forgotStep = 'reset'; qero.authError = ''; }}
                            class="text-[12px] font-semibold text-indigo-400 hover:text-indigo-300"
                        >
                            Už mám kód z e-mailu
                        </button>
                    </div>
                {:else}
                    <div>
                        <label for="qero-reset-token" class={labelClass}>Token z odkazu v e-mailu</label>
                        <input
                            id="qero-reset-token"
                            type="text"
                            bind:value={resetToken}
                            placeholder="Vlož token z e-mailu"
                            class="{inputClass} font-mono text-[13.5px]"
                        />
                    </div>
                    <div>
                        <label for="qero-reset-pw" class={labelClass}>Nové heslo (6–50 znaků)</label>
                        <div class="relative">
                            <input
                                id="qero-reset-pw"
                                type={showPassword ? 'text' : 'password'}
                                bind:value={resetNewPassword}
                                placeholder="Zadej nové heslo"
                                autocomplete="new-password"
                                class="{inputClass} pr-12"
                            />
                            {@render eyeToggle(showPassword, () => (showPassword = !showPassword))}
                        </div>
                    </div>
                {/if}
                <div class="flex gap-2 pt-1">
                    <button
                        type="button"
                        onclick={() => switchMode('login')}
                        class="min-h-[46px] px-4 py-2.5 rounded-2xl text-[13.5px] font-bold {app.lightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white/80'}"
                    >
                        Zpět na přihlášení
                    </button>
                    <button
                        type="submit"
                        disabled={qero.authLoading}
                        class="flex-1 min-h-[46px] py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[14px] disabled:opacity-50"
                    >
                        {forgotStep === 'email' ? 'Odeslat obnovení' : 'Nastavit nové heslo'}
                    </button>
                </div>
            </form>
        {:else if mode === 'invite'}
            <form onsubmit={(e) => { e.preventDefault(); void submitInvite(); }} class="space-y-3">
                <div>
                    <label for="qero-inv-token" class={labelClass}>Token z e-mailové pozvánky</label>
                    <input
                        id="qero-inv-token"
                        type="text"
                        bind:value={inviteToken}
                        placeholder="Vlož token pozvánky"
                        class="{inputClass} font-mono text-[13.5px]"
                    />
                </div>
                <div>
                    <label for="qero-inv-name" class={labelClass}>Přezdívka (3–20 znaků)</label>
                    <input
                        id="qero-inv-name"
                        type="text"
                        bind:value={inviteName}
                        minlength={3}
                        maxlength={20}
                        placeholder="Zobrazované jméno"
                        class={inputClass}
                    />
                </div>
                <div>
                    <label for="qero-inv-pw" class={labelClass}>Nové heslo (6–50 znaků, bez emoji)</label>
                    <div class="relative">
                        <input
                            id="qero-inv-pw"
                            type={showPassword ? 'text' : 'password'}
                            bind:value={invitePassword}
                            placeholder="Zadej heslo"
                            class="{inputClass} pr-12"
                        />
                        {@render eyeToggle(showPassword, () => (showPassword = !showPassword))}
                    </div>
                </div>
                <label class="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" bind:checked={remember} class="w-4 h-4 accent-indigo-600 rounded" />
                    <span class="text-[12.5px] font-semibold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">
                        Zůstat přihlášen (až 90 dní)
                    </span>
                </label>
                <button
                    type="submit"
                    disabled={qero.authLoading}
                    class="btn btn-primary btn-lg w-full"
                >
                    {qero.authLoading ? 'Aktivuji účet…' : 'Přijmout pozvánku a přihlásit'}
                </button>
            </form>
        {:else}
            <form onsubmit={(e) => { e.preventDefault(); void submitToken(); }} class="space-y-3">
                <p class="text-[12px] leading-relaxed {app.lightMode ? 'text-slate-600' : 'text-white/60'}">
                    Pokročilé přihlášení pomocí existujícího JWT tokenu relace Qero.
                </p>
                <textarea
                    bind:value={jwtToken}
                    rows={3}
                    placeholder="eyJhbGciOiJIUzI1NiJ9..."
                    class="w-full px-3.5 py-2.5 rounded-xl text-[13px] font-mono outline-none border resize-none {app.lightMode
                        ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500'
                        : 'bg-black/25 border-white/10 text-white focus:border-indigo-500'}"
                ></textarea>
                <button
                    type="submit"
                    disabled={qero.authLoading}
                    class="btn btn-primary btn-lg w-full"
                >
                    {qero.authLoading ? 'Ověřuji token…' : 'Připojit přes JWT token'}
                </button>
            </form>
        {/if}

        <div class="pt-2 border-t space-y-2.5 {app.lightMode ? 'border-slate-100' : 'border-white/[0.07]'}">
            <div class="flex items-center justify-between gap-2">
                <button
                    type="button"
                    onclick={() => { haptic('tick'); showMoreOptions = !showMoreOptions; }}
                    class="text-[11.5px] font-semibold transition-colors {app.lightMode
                        ? 'text-slate-400 hover:text-slate-700'
                        : 'text-white/40 hover:text-white/75'}"
                >
                    {showMoreOptions ? 'Skrýt možnosti' : 'Další možnosti'}
                </button>
                <QeroPoweredBadge />
            </div>

            {#if showMoreOptions}
                <div class="rounded-2xl p-3 space-y-2.5 ring-1 ring-inset {app.lightMode ? 'bg-slate-50 ring-slate-200' : 'bg-black/25 ring-white/10'}">
                    <div class="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onclick={() => switchMode('invite')}
                            class="px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold {mode === 'invite'
                                ? 'bg-indigo-600 text-white'
                                : app.lightMode ? 'bg-white ring-1 ring-slate-200 text-slate-700' : 'bg-white/[0.06] text-white/75'}"
                        >
                            Přijmout pozvánku
                        </button>
                        <button
                            type="button"
                            onclick={() => switchMode('token')}
                            class="px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold {mode === 'token'
                                ? 'bg-indigo-600 text-white'
                                : app.lightMode ? 'bg-white ring-1 ring-slate-200 text-slate-700' : 'bg-white/[0.06] text-white/75'}"
                        >
                            Přihlásit přes JWT token
                        </button>
                        <button
                            type="button"
                            onclick={() => { haptic('tick'); showAdvancedConfig = !showAdvancedConfig; }}
                            class="px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold {showAdvancedConfig
                                ? 'bg-indigo-500/20 text-indigo-400'
                                : app.lightMode ? 'bg-white ring-1 ring-slate-200 text-slate-700' : 'bg-white/[0.06] text-white/75'}"
                        >
                            Nastavení serveru a captchy
                        </button>
                    </div>

                    {#if showAdvancedConfig}
                        <div class="space-y-2.5 pt-2 border-t {app.lightMode ? 'border-slate-200' : 'border-white/10'}">
                            <div>
                                <label for="qero-api-host" class="block text-[11px] font-bold mb-1 {app.lightMode ? 'text-slate-600' : 'text-white/60'}">
                                    URL Qero API ({qero.apiHost}{qero.useLocalProxy ? ' · proxy' : ''})
                                </label>
                                <div class="flex gap-2">
                                    <input
                                        id="qero-api-host"
                                        type="url"
                                        bind:value={hostInput}
                                        onchange={() => qero.setApiHost(hostInput)}
                                        placeholder="https://api.qero.chat"
                                        class="flex-1 min-w-0 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold outline-none border {app.lightMode
                                            ? 'bg-white border-slate-200 text-slate-900'
                                            : 'bg-white/5 border-white/10 text-white'}"
                                    />
                                    <button
                                        type="button"
                                        onclick={() => applyHost(hostInput)}
                                        class="px-3 py-1.5 rounded-xl text-[12px] font-black bg-indigo-600 text-white"
                                    >
                                        Uložit
                                    </button>
                                </div>
                                <div class="flex flex-wrap gap-1.5 mt-1.5">
                                    <button
                                        type="button"
                                        onclick={() => applyHost('https://api.qero.chat')}
                                        class="px-2 py-1 rounded-lg text-[11px] font-bold {app.lightMode ? 'bg-white ring-1 ring-slate-200 text-slate-700' : 'bg-white/5 ring-1 ring-white/10 text-white/75'}"
                                    >
                                        api.qero.chat
                                    </button>
                                    <button
                                        type="button"
                                        onclick={() => applyHost('http://localhost:8080')}
                                        class="px-2 py-1 rounded-lg text-[11px] font-bold {app.lightMode ? 'bg-white ring-1 ring-slate-200 text-slate-700' : 'bg-white/5 ring-1 ring-white/10 text-white/75'}"
                                    >
                                        localhost:8080
                                    </button>
                                </div>
                            </div>

                            {#if import.meta.env.DEV}
                                <label class="flex items-center justify-between gap-2 cursor-pointer">
                                    <span class="text-[11.5px] font-bold {app.lightMode ? 'text-slate-700' : 'text-white/80'}">
                                        Lokální CORS proxy (<code class="font-mono">/__qero_proxy</code>)
                                    </span>
                                    <input
                                        type="checkbox"
                                        checked={qero.useLocalProxy}
                                        onchange={(e) => qero.setUseLocalProxy((e.target as HTMLInputElement).checked)}
                                        class="w-4 h-4 accent-indigo-600 rounded"
                                    />
                                </label>
                            {/if}

                            <div class="space-y-1.5 pt-1 border-t {app.lightMode ? 'border-slate-200' : 'border-white/10'}">
                                <div class="flex gap-2">
                                    <input
                                        type="text"
                                        bind:value={siteKeyInput}
                                        placeholder="Turnstile site key"
                                        class="flex-1 min-w-0 min-h-[36px] px-3 py-1 rounded-xl text-[11.5px] font-mono outline-none border {app.lightMode
                                            ? 'bg-white border-slate-200 text-slate-900'
                                            : 'bg-black/30 border-white/15 text-white'}"
                                    />
                                    <button
                                        type="button"
                                        onclick={() => void ensureTurnstileRendered(true)}
                                        class="min-h-[36px] px-3 py-1 rounded-xl text-[11.5px] font-bold bg-indigo-600 text-white shrink-0"
                                    >
                                        Načíst
                                    </button>
                                </div>
                                <input
                                    type="text"
                                    bind:value={manualCaptcha}
                                    placeholder="…nebo vlož captchaToken ručně"
                                    class="w-full min-h-[36px] px-3 py-1 rounded-xl text-[11.5px] font-mono outline-none border {app.lightMode
                                        ? 'bg-white border-slate-200 text-slate-900'
                                        : 'bg-black/30 border-white/15 text-white'}"
                                />
                            </div>
                        </div>
                    {/if}
                </div>
            {/if}

            {#if app.chatEnabled}
                <div class="pt-3 mt-1 border-t {app.lightMode ? 'border-slate-200/80' : 'border-white/[0.08]'} flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span class="text-[11px] font-semibold {app.lightMode ? 'text-slate-500' : 'text-white/45'}">
                        {app.chatPlacement === 'navbar' ? 'Nechceš mít Chat ve spodní liště?' : 'Zobrazení Chatu v aplikaci'}
                    </span>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        {#if app.chatPlacement === 'navbar'}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); app.setChatPlacement('menu'); }}
                                class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold active:scale-95 transition-transform {app.lightMode ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-white/[0.06] hover:bg-white/10 text-white/80'}"
                            >
                                Přesunout do Menu
                            </button>
                        {:else if app.chatPlacement === 'menu'}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); app.setChatPlacement('navbar'); }}
                                class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold active:scale-95 transition-transform {app.lightMode ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-white/[0.06] hover:bg-white/10 text-white/80'}"
                            >
                                Připnout do lišty
                            </button>
                        {/if}
                        <button
                            type="button"
                            onclick={() => { haptic('tick'); app.setChatPlacement('hidden'); }}
                            class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold active:scale-95 transition-transform {app.lightMode ? 'bg-rose-50 hover:bg-rose-100 text-rose-600' : 'bg-rose-500/12 hover:bg-rose-500/20 text-rose-400'}"
                        >
                            Skrýt úplně
                        </button>
                    </div>
                </div>
            {/if}
        </div>
    </div>
</div>
