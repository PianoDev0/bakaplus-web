<script lang="ts">
    import { onDestroy, tick } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { haptic } from '$lib/animationEngine';
    let fileInput = $state<HTMLInputElement>();

    let verifyCodeInput = $state('');
    let isVerifyingEmail = $state(false);
    let verifyEmailError = $state('');
    let resendCooldown = $state(0);
    let resendTimer: any = null;
    let highlightedSection = $state<string | null>(null);
    let highlightScrollTimer: any = null;
    let highlightClearTimer: any = null;

    let showDeleteConfirm = $state(false);
    let deletePassword = $state('');
    let isDeletingAccount = $state(false);
    let deleteAccountError = $state('');

    let showEditProfile = $state(false);
    let editDisplayName = $state('');
    let editUsername = $state('');
    let editEmail = $state('');
    let editCurrentPassword = $state('');
    let isSavingProfile = $state(false);
    let editProfileError = $state('');
    let syncedProfileUserId = $state(app.centralUser?.id || '');

    let profileEmailChanged = $derived(Boolean(
        app.centralUser && editEmail.trim().toLowerCase() !== String(app.centralUser.email || '').trim().toLowerCase()
    ));
    let profileDirty = $derived(Boolean(
        app.centralUser && (
            editDisplayName.trim() !== String(app.centralUser.displayName || '').trim() ||
            editUsername.trim() !== String(app.centralUser.username || '').trim() ||
            profileEmailChanged
        )
    ));

    $effect(() => {
        const uid = app.centralUser?.id || '';
        if (uid !== syncedProfileUserId) {
            syncedProfileUserId = uid;
            showEditProfile = false;
            editDisplayName = '';
            editUsername = '';
            editEmail = '';
            editCurrentPassword = '';
            editProfileError = '';
        }
    });

    $effect(() => {
        const section = app.settingsHighlightSection;
        const nonce = app.settingsHighlightNonce;
        if (!section || nonce === 0) return;

        if (highlightScrollTimer) clearTimeout(highlightScrollTimer);
        if (highlightClearTimer) clearTimeout(highlightClearTimer);

        let cancelled = false;
        tick().then(() => {
            if (cancelled) return;
            highlightScrollTimer = setTimeout(() => {
                if (cancelled) return;
                const el = document.querySelector(`[data-settings-section="${section}"]`) as HTMLElement | null;
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    highlightedSection = section;
                    haptic('tick');
                }
                highlightClearTimer = setTimeout(() => {
                    if (cancelled) return;
                    highlightedSection = null;
                    if (app.settingsHighlightSection === section) {
                        app.settingsHighlightSection = null;
                    }
                }, 2600);
            }, 220);
        });

        return () => {
            cancelled = true;
            if (highlightScrollTimer) clearTimeout(highlightScrollTimer);
            if (highlightClearTimer) clearTimeout(highlightClearTimer);
        };
    });

    onDestroy(() => {
        if (resendTimer) clearInterval(resendTimer);
        if (highlightScrollTimer) clearTimeout(highlightScrollTimer);
        if (highlightClearTimer) clearTimeout(highlightClearTimer);
    });

    async function handleVerifyCode() {
        if (isVerifyingEmail || !verifyCodeInput.trim()) return;
        verifyEmailError = '';
        isVerifyingEmail = true;
        const res = await app.verifyEmailCode(verifyCodeInput);
        isVerifyingEmail = false;
        if (res.ok) {
            verifyCodeInput = '';
        } else {
            verifyEmailError = res.error || 'Neplatný kód.';
        }
    }

    async function handleResendEmail() {
        if (resendCooldown > 0) return;
        verifyEmailError = '';
        const res = await app.resendVerificationEmail();
        if (!res.ok) {
            verifyEmailError = res.error || 'Odeslání selhalo.';
            return;
        }
        resendCooldown = 60;
        if (resendTimer) clearInterval(resendTimer);
        resendTimer = setInterval(() => {
            if (resendCooldown > 1) resendCooldown--;
            else {
                resendCooldown = 0;
                clearInterval(resendTimer);
                resendTimer = null;
            }
        }, 1000);
    }

    function openEditProfile() {
        if (!app.centralUser) return;
        if (showEditProfile) {
            showEditProfile = false;
            editCurrentPassword = '';
            editProfileError = '';
            return;
        }
        editDisplayName = app.centralUser.displayName || '';
        editUsername = app.centralUser.username || '';
        editEmail = app.centralUser.email || '';
        editCurrentPassword = '';
        editProfileError = '';
        showEditProfile = true;
    }

    async function handleSaveProfile() {
        if (isSavingProfile || !app.centralUser) return;
        editProfileError = '';
        const cleanDisplayName = editDisplayName.trim();
        const cleanUsername = editUsername.trim();
        const cleanEmail = editEmail.trim().toLowerCase();

        if (!cleanDisplayName || cleanDisplayName.length > 64) {
            editProfileError = 'Zobrazované jméno musí mít 1–64 znaků.';
            return;
        }
        if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUsername)) {
            editProfileError = 'Uživatelské jméno musí mít 3–32 znaků (písmena, čísla, ., _, -).';
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            editProfileError = 'Zadej platný e-mail.';
            return;
        }
        if (profileEmailChanged && !editCurrentPassword) {
            editProfileError = 'Pro změnu e-mailu zadej své současné heslo.';
            return;
        }

        isSavingProfile = true;
        const res = await app.updateCentralProfile({
            displayName: cleanDisplayName,
            username: cleanUsername,
            email: cleanEmail,
            ...(profileEmailChanged ? { currentPassword: editCurrentPassword } : {})
        });
        isSavingProfile = false;

        if (!res.ok) {
            editProfileError = res.error || 'Uložení údajů se nezdařilo.';
            return;
        }

        showEditProfile = false;
        editCurrentPassword = '';
        editProfileError = '';
        if (res.emailChanged) {
            verifyCodeInput = '';
            verifyEmailError = '';
        }
    }

    async function handleDeleteAccount() {
        if (isDeletingAccount) return;
        deleteAccountError = '';
        if (!deletePassword) {
            deleteAccountError = 'Pro potvrzení smazání zadej své heslo.';
            return;
        }
        isDeletingAccount = true;
        const res = await app.deleteCentralAccount(deletePassword);
        isDeletingAccount = false;
        if (!res.ok) {
            deleteAccountError = res.error || 'Smazání účtu se nezdařilo.';
        }
    }
</script>

{#snippet settingIcon(d: string)}
    <div class="w-9 h-9 icon-squircle mu-icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path {d} />
        </svg>
    </div>
{/snippet}

<div class="anim-fade space-y-6 mt-2 pb-10">

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">{app.isGuest ? 'Jednorázový režim (Host)' : 'Centrální účet Student+'}</h2>
        {#if app.isGuest}
            <div class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/10 p-4 sm:p-5 space-y-3">
                <div class="flex items-start gap-3">
                    <div class="w-10 h-10 icon-squircle mu-icon mt-0.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                    </div>
                    <div class="space-y-1 min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-[clamp(13px,3.2vw,15px)] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                                {app.cleanName || app.centralUser?.displayName || 'Host'}
                            </h3>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/25 whitespace-nowrap">Dočasná relace</span>
                        </div>
                        <p class="text-[11.5px] font-medium leading-relaxed {app.lightMode ? 'text-slate-600' : 'text-white/55'}">
                            Relace se po zavření aplikace nebo záložky automaticky smaže. Integrace Strava.cz, spojů, notifikací, synchronizace nastavení i chatu jsou dostupné až s účtem Student+.
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onclick={() => app.logoutCentralAccount('', '/?mode=register')}
                    class="btn btn-primary w-full"
                >
                    Vytvořit účet Student+
                </button>
            </div>
        {:else}
        <div class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div class="w-10 h-10 icon-squircle mu-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 min-w-0">
                            <h3 class="text-[clamp(14px,3.4vw,15.5px)] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate">
                                {app.centralUser?.displayName || app.centralUser?.username || 'Student+ účet'}
                            </h3>
                            {#if app.centralUser}
                                {#if app.centralUser.emailVerified}
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 {app.lightMode ? 'text-emerald-700' : 'text-emerald-400'} ring-1 ring-inset ring-emerald-500/25 whitespace-nowrap shrink-0">✓ Ověřený e-mail</span>
                                {:else}
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 {app.lightMode ? 'text-amber-700' : 'text-amber-400'} ring-1 ring-inset ring-amber-500/25 whitespace-nowrap shrink-0">Neověřený e-mail</span>
                                {/if}
                            {/if}
                        </div>
                        {#if app.centralUser}
                            <p class="text-[11.5px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate mt-0.5">
                                @{app.centralUser.username} · {app.centralUser.email}
                            </p>
                        {/if}
                    </div>
                </div>
                <div class="flex items-center gap-2 sm:shrink-0">
                    {#if app.centralUser}
                        <button
                            type="button"
                            onclick={openEditProfile}
                            class="btn btn-sm flex-1 sm:flex-initial {showEditProfile ? 'btn-soft' : 'btn-secondary'}"
                        >
                            {showEditProfile ? 'Zavřít' : 'Upravit'}
                        </button>
                    {/if}
                    <button
                        type="button"
                        onclick={() => app.logoutCentralAccount('Odhlášeno ze Student+')}
                        class="btn btn-sm btn-danger flex-1 sm:flex-initial"
                    >
                        Odhlásit se
                    </button>
                </div>
            </div>
            {#if showEditProfile && app.centralUser}
                <div class="p-3.5 rounded-xl space-y-3 ring-1 ring-inset {app.lightMode ? 'bg-slate-50/90 ring-slate-200' : 'bg-black/25 ring-white/10'}">
                    <div class="space-y-1">
                        <label for="profile-display-name" class="block text-[11px] font-bold {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">
                            Zobrazované jméno
                        </label>
                        <input
                            id="profile-display-name"
                            type="text"
                            maxlength="64"
                            bind:value={editDisplayName}
                            onkeydown={(e) => e.key === 'Enter' && handleSaveProfile()}
                            placeholder="Jméno (např. Pepa Novák)"
                            class="w-full {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/35 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                        />
                    </div>
                    <div class="space-y-1">
                        <label for="profile-username" class="block text-[11px] font-bold {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">
                            Uživatelské jméno
                        </label>
                        <input
                            id="profile-username"
                            type="text"
                            maxlength="32"
                            autocapitalize="none"
                            spellcheck="false"
                            bind:value={editUsername}
                            onkeydown={(e) => e.key === 'Enter' && handleSaveProfile()}
                            placeholder="Uživatelské jméno (3–32 znaků)"
                            class="w-full {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/35 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                        />
                        <p class="text-[10.5px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">
                            Písmena, čísla a znaky . _ - (pouze pokud není obsazené).
                        </p>
                    </div>
                    <div class="space-y-1">
                        <label for="profile-email" class="block text-[11px] font-bold {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">
                            E-mail
                        </label>
                        <input
                            id="profile-email"
                            type="email"
                            autocapitalize="none"
                            bind:value={editEmail}
                            onkeydown={(e) => e.key === 'Enter' && handleSaveProfile()}
                            placeholder="tvuj@email.cz"
                            class="w-full {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/35 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                        />
                    </div>
                    {#if profileEmailChanged}
                        <div class="space-y-1.5 pt-1">
                            <label for="profile-current-password" class="block text-[11px] font-bold {app.lightMode ? 'text-amber-800' : 'text-amber-300'}">
                                Současné heslo Student+ (pro změnu e-mailu)
                            </label>
                            <input
                                id="profile-current-password"
                                type="password"
                                bind:value={editCurrentPassword}
                                onkeydown={(e) => e.key === 'Enter' && handleSaveProfile()}
                                placeholder="Zadej současné heslo"
                                class="w-full {app.lightMode ? 'bg-white border-amber-500/35 text-zinc-900' : 'bg-black/35 border-amber-500/30 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-amber-500"
                            />
                            <p class="text-[10.5px] font-medium {app.lightMode ? 'text-amber-700' : 'text-amber-200/70'}">
                                Po změně e-mailu bude potřeba novou adresu znovu ověřit kódem.
                            </p>
                        </div>
                    {/if}
                    {#if editProfileError}
                        <p class="text-[11.5px] font-bold text-red-400">{editProfileError}</p>
                    {/if}
                    <div class="grid grid-cols-2 gap-2 pt-1">
                        <button
                            type="button"
                            disabled={isSavingProfile}
                            onclick={() => { showEditProfile = false; editCurrentPassword = ''; editProfileError = ''; }}
                            class="btn btn-secondary btn-sm"
                        >
                            Zrušit
                        </button>
                        <button
                            type="button"
                            disabled={isSavingProfile || !profileDirty}
                            onclick={handleSaveProfile}
                            class="btn btn-primary btn-sm"
                        >
                            {isSavingProfile ? 'Ukládám...' : 'Uložit změny'}
                        </button>
                    </div>
                </div>
            {/if}
            {#if app.centralUser && !app.centralUser.emailVerified}
                <div class="p-3.5 rounded-xl space-y-2.5 ring-1 ring-inset {app.lightMode ? 'bg-amber-50/90 ring-amber-500/25' : 'bg-amber-500/5 ring-amber-500/20'}">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-[12px] font-bold {app.lightMode ? 'text-amber-900' : 'text-amber-300'}">Ověření e-mailu</p>
                        <button
                            type="button"
                            disabled={resendCooldown > 0}
                            onclick={handleResendEmail}
                            class="text-[11px] font-bold {resendCooldown > 0 ? 'opacity-45' : 'underline'} {app.lightMode ? 'text-amber-700' : 'text-amber-400'}"
                        >
                            {resendCooldown > 0 ? `Znovu za ${resendCooldown}s` : 'Poslat znovu'}
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <input
                            type="text"
                            inputmode="numeric"
                            maxlength="6"
                            bind:value={verifyCodeInput}
                            onkeydown={(e) => e.key === 'Enter' && handleVerifyCode()}
                            placeholder="6místný kód z e-mailu"
                            class="flex-1 min-w-0 {app.lightMode ? 'bg-white border-amber-500/30 text-zinc-900' : 'bg-black/30 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold tracking-widest outline-none focus:border-amber-500"
                        />
                        <button
                            type="button"
                            disabled={isVerifyingEmail || verifyCodeInput.trim().length < 6}
                            onclick={handleVerifyCode}
                            class="btn btn-sm btn-soft-amber"
                        >
                            {isVerifyingEmail ? 'Ověřuji...' : 'Ověřit'}
                        </button>
                    </div>
                    {#if app.devVerificationCode}
                        <p class="text-[11px] font-mono {app.lightMode ? 'text-amber-800/80' : 'text-amber-200/75'}">
                            Vývojářský režim (console mailer): kód je <strong>{app.devVerificationCode}</strong>
                        </p>
                    {/if}
                    {#if verifyEmailError}
                        <p class="text-[11px] font-bold text-red-400">{verifyEmailError}</p>
                    {/if}
                </div>
            {/if}
            <div class="pt-3 border-t {app.lightMode ? 'border-black/5' : 'border-white/5'} flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    {@render settingIcon('M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z')}
                    <div class="min-w-0">
                        <p class="text-[12px] font-bold {app.lightMode ? 'text-zinc-700' : 'text-white/80'}">Účty na tomto zařízení ({app.centralAccounts.length || 1})</p>
                        <p class="text-[11px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">Přepínání mezi centrálními účty Student+</p>
                    </div>
                </div>
                <button
                    onclick={() => app.showAccountSwitcher = true}
                    class="btn btn-sm btn-primary shrink-0"
                >
                    Přepnout účet
                </button>
            </div>
        </div>
        {/if}
    </div>

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">Vzhled a chování</h2>
        <div data-settings-section="appearance" class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'appearance' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0a.996.996 0 0 0 0-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Světlý režim</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Světlé barvy aplikace</p>
                    </div>
                </div>
                <button aria-label="Přepnout světlý režim" onclick={() => { app.lightMode = !app.lightMode; app.saveSettings(); }} class="toggle-switch {app.lightMode ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {#if !app.lightMode}
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">AMOLED režim</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Čistě černý režim</p>
                    </div>
                </div>
                <button aria-label="Přepnout AMOLED režim" onclick={() => { app.amoledMode = !app.amoledMode; app.saveSettings(); }} class="toggle-switch {app.amoledMode ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {/if}
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10c1.38 0 2.5-1.12 2.5-2.5 0-.61-.23-1.2-.64-1.67a.528.528 0 0 1-.13-.33c0-.28.22-.5.5-.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 8 6.5 8 8 8.67 8 9.5 7.33 11 6.5 11zm3-4C8.67 7 8 6.33 8 5.5S8.67 4 9.5 4s1.5.67 1.5 1.5S10.33 7 9.5 7zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 4 14.5 4s1.5.67 1.5 1.5S15.33 7 14.5 7zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 8 17.5 8s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Barevné známky</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zvýrazní známky barvou podle hodnoty</p>
                    </div>
                </div>
                <button aria-label="Přepnout barevné známky" onclick={() => { app.colorMarks = !app.colorMarks; app.saveSettings(); }} class="toggle-switch {app.colorMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M0 15h2V9H0v6zm3 2h2V7H3v10zm19-8v6h2V9h-2zm-3 8h2V7h-2v10zM16.5 3h-9C6.67 3 6 3.67 6 4.5v15c0 .83.67 1.5 1.5 1.5h9c.83 0 1.5-.67 1.5-1.5v-15c0-.83-.67-1.5-1.5-1.5zM16 19H8V5h8v14z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Haptická odezva (vibrace)</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Jemné vibrace při podržení, splnění úkolu a důležitých akcích</p>
                    </div>
                </div>
                <button aria-label="Přepnout haptickou odezvu" onclick={() => app.toggleHaptics()} class="toggle-switch {app.hapticsEnabled ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-4 sm:p-5 flex flex-col gap-3">
                <div class="flex items-center gap-3">
                    {@render settingIcon('M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Výchozí obrazovka</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Co se otevře po spuštění</p>
                    </div>
                </div>
                <div class="seg-group">
                    <button onclick={() => { app.defaultTab = 'dashboard'; app.saveSettings(); }} class="seg-btn {app.defaultTab === 'dashboard' ? 'is-active' : ''}">Přehled</button>
                    <button onclick={() => { app.defaultTab = 'marks'; app.saveSettings(); }} class="seg-btn {app.defaultTab === 'marks' ? 'is-active' : ''}">Známky</button>
                    <button onclick={() => { app.defaultTab = 'homeworks'; app.saveSettings(); }} class="seg-btn {app.defaultTab === 'homeworks' ? 'is-active' : ''}">Úkoly</button>
                </div>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Nejnovější známky první</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Výchozí rozložení pro známky</p>
                    </div>
                </div>
                <button aria-label="Přepnout výchozí pohled známek" onclick={() => { app.defaultMarksView = app.defaultMarksView === 'recent' ? 'subjects' : 'recent'; app.saveSettings(); }} class="toggle-switch {app.defaultMarksView === 'recent' ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">Widgety a prvky na stránce</h2>
        <div data-settings-section="widgets" class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'widgets' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M4 9h4v11H4V9zm12 4h4v7h-4v-7zm-6-9h4v16h-4V4z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Průměr na Přehledu</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Dlaždice celkového průměru známek</p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout widget průměru"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('average', !app.dashboardWidgets.average); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.average ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm-2 14-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Úkoly na Přehledu</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Dlaždice s počtem nesplněných úkolů</p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout widget úkolů"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('homeworks', !app.dashboardWidgets.homeworks); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.homeworks ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            {#if !app.isGuest}
            <div data-settings-section="transit" class="p-3.5 sm:p-4 flex justify-between items-center gap-3 {highlightedSection === 'transit' ? 'settings-section-highlight' : ''}">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z')}
                    <div class="text-left min-w-0 flex-1">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Spoje na Přehledu</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5 truncate">
                            {app.transitConfig.fromStop && app.transitConfig.toStop
                                ? `${app.transitConfig.fromStop.name} ↔ ${app.transitConfig.toStop.name}`
                                : 'Zobrazovat dlaždici dalšího odjezdu na Přehledu'}
                        </p>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); app.switchTab('menu', 'transit'); }}
                        class="btn btn-xs btn-secondary"
                    >
                        {app.transitConfig.fromStop && app.transitConfig.toStop ? 'Trasa' : 'Nastavit'}
                    </button>
                    <button
                        type="button"
                        aria-label="Přepnout widget spojů na Přehledu"
                        onclick={() => {
                            haptic('tick');
                            const next = !app.transitConfig.enabled;
                            app.transitConfig.enabled = next;
                            app.saveSettings();
                            if (next) {
                                if (!app.transitConfig.fromStop || !app.transitConfig.toStop) {
                                    app.addToast('Vyber zastávky v sekci Spoje', 'info');
                                    app.switchTab('menu', 'transit');
                                } else {
                                    void app.fetchTransitConnections(true);
                                }
                            }
                        }}
                        class="toggle-switch {app.transitConfig.enabled ? 'is-on' : ''}"
                    ><div class="toggle-thumb"></div></button>
                </div>
            </div>
            {/if}

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2zm-8 4H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Tlačítko „Stálý rozvrh“</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Přepínání mezi aktuálním týdnem a stálým rozvrhem</p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout tlačítko Stálý rozvrh"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('permanentTimetableBtn', !app.dashboardWidgets.permanentTimetableBtn); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.permanentTimetableBtn ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Tlačítko „Stáhnout rozvrh“</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Export rozvrhu jako obrázek přímo z Přehledu</p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout tlačítko Stáhnout rozvrh"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('downloadTimetableBtn', !app.dashboardWidgets.downloadTimetableBtn); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.downloadTimetableBtn ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Karta tipů „Víš, že…?“</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zobrazovat tipy a průvodce v Menu</p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout kartu tipů"
                    onclick={() => { haptic('tick'); app.setHideTips(!app.hideTips); }}
                    class="toggle-switch shrink-0 {!app.hideTips ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">Výpočty a Simulátor</h2>
        <div data-settings-section="calculations" class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'calculations' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M7.5 4C5.57 4 4 5.57 4 7.5S5.57 11 7.5 11 11 9.43 11 7.5 9.43 4 7.5 4zm0 5C6.67 9 6 8.33 6 7.5S6.67 6 7.5 6 9 6.67 9 7.5 8.33 9 7.5 9zm9 4c-1.93 0-3.5 1.57-3.5 3.5s1.57 3.5 3.5 3.5 3.5-1.57 3.5-3.5-1.57-3.5-3.5-3.5zm0 5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm2.79-13.29L4.71 19.29l1.41 1.41L20.71 6.12l-1.42-1.41z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Bodové známky v průměru</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zahrnout testy v % do celkového průměru</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.includePointMarks = !app.includePointMarks; app.saveSettings(); }} class="toggle-switch {app.includePointMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Výchozí váha simulátoru</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Váha nově přidané simulované známky</p>
                    </div>
                </div>
                <input type="number" min="1" max="100" bind:value={app.defaultSimWeight} onchange={() => app.saveSettings()} class="w-16 bg-black/30 p-2.5 rounded-lg text-center font-black text-white outline-none ring-1 ring-inset ring-white/10 appearance-none" />
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">Soukromí a zabezpečení</h2>
        <div data-settings-section="privacy" class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'privacy' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46A11.804 11.804 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Skrýt jméno uživatele</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Rozmaže jméno v hlavičce proti nechtěným pohledům</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.blurName = !app.blurName; app.isNameBlurred = app.blurName; app.saveSettings(); }} class="toggle-switch {app.blurName ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Rozostření známek</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Skryje hodnotu známek dokud na ni nekliknete</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.privacyBlur = !app.privacyBlur; app.isPrivacyBlurred = app.privacyBlur; app.saveSettings(); }} class="toggle-switch {app.privacyBlur ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {#if app.isBiometricSupported}
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Zamykání aplikace</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Vyžadovat biometriku při startu</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => app.toggleBiometricLock()} class="toggle-switch {app.biometricLock ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {/if}
        </div>
    </div>

    {#if !app.isGuest}
    <div>
        <div class="flex items-center justify-between gap-2 px-1 mb-2.5">
            <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'}">Notifikace účtu na tomto zařízení</h2>
            {#if app.centralUser?.username || app.linkedSchool?.name}
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black {app.lightMode ? 'bg-blue-50 text-blue-700 ring-blue-500/20' : 'bg-blue-500/15 text-blue-400 ring-blue-500/25'} ring-1 ring-inset truncate max-w-[160px]">
                    @{app.centralUser?.username || app.linkedSchool?.name}
                </span>
            {/if}
        </div>
        <div data-settings-section="notifications" class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'notifications' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Povolit notifikace pro tento účet</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Ztlumí nebo povolí všechna oznámení tohoto účtu jen na tomto zařízení</p>
                    </div>
                </div>
                <button
                    aria-label="Povolit notifikace pro tento účet"
                    onclick={() => app.toggleCentralAccountNotifications(
                        app.centralUser?.id || app.linkedSchool?.id || '',
                        app.linkedSchool?.id,
                        app.centralUser?.displayName || app.centralUser?.username || app.linkedSchool?.name
                    )}
                    class="toggle-switch {app.notifEnabled ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>
            <div class="divide-y divide-white/5 transition-opacity {app.notifEnabled ? '' : 'opacity-45 pointer-events-none'}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z')}
                    <div class="text-left min-w-0"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Nové známky</h3></div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifMarks = !app.notifMarks; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.11 0 2-.9 2-2V5c0-1.1-.89-2-2-2zm-9 14-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z')}
                    <div class="text-left min-w-0"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Domácí úkoly</h3></div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifTasks = !app.notifTasks; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifTasks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z')}
                    <div class="text-left min-w-0"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Zprávy v Komens</h3></div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifMessages = !app.notifMessages; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifMessages ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 space-y-3">
                <div class="flex justify-between items-center gap-3">
                    <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                        {@render settingIcon('M22 5.72l-4.6-3.86-1.29 1.53 4.6 3.86L22 5.72zM7.88 3.39L6.6 1.86 2 5.71l1.29 1.53 4.59-3.85zM12.5 8H11v6l4.75 2.85.75-1.23-4-2.37V8zM12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9a9 9 0 0 0 0-18zm0 16c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z')}
                        <div class="text-left min-w-0">
                            <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Oznámení o další hodině</h3>
                            <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">
                                Upozornění {app.notifNextLessonMinutes} {app.notifNextLessonMinutes === 1 ? 'minutu' : app.notifNextLessonMinutes < 5 ? 'minuty' : 'minut'} před začátkem hodiny s učebnou a předmětem
                            </p>
                        </div>
                    </div>
                    <button aria-label="Toggle" onclick={async () => {
                        app.notifNextLesson = !app.notifNextLesson;
                        if (app.notifNextLesson && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                            try { await Notification.requestPermission(); } catch {}
                        }
                        app.saveCurrentAccountNotificationPrefs();
                        if (app.notifNextLesson) app.checkNextLessonNotification();
                    }} class="toggle-switch {app.notifNextLesson ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
                </div>
                {#if app.notifNextLesson}
                    <div class="pt-2.5 border-t {app.lightMode ? 'border-slate-200/80' : 'border-white/[0.06]'} flex items-center justify-between gap-2 flex-wrap">
                        <span class="text-[11px] font-bold {app.lightMode ? 'text-slate-500' : 'text-white/55'}">Předstih upozornění</span>
                        <div class="flex items-center gap-1.5 flex-wrap">
                            {#each [5, 10, 15, 20, 30] as mins}
                                <button
                                    type="button"
                                    onclick={() => {
                                        app.notifNextLessonMinutes = mins;
                                        app.saveCurrentAccountNotificationPrefs();
                                        app.checkNextLessonNotification();
                                    }}
                                    class="btn btn-xs {app.notifNextLessonMinutes === mins ? 'btn-primary' : 'btn-secondary'}"
                                >{mins} min</button>
                            {/each}
                            <div class="flex items-center gap-1 ml-0.5">
                                <input
                                    type="number"
                                    min="1"
                                    max="60"
                                    aria-label="Předstih upozornění v minutách"
                                    bind:value={app.notifNextLessonMinutes}
                                    onchange={() => {
                                        app.notifNextLessonMinutes = app.normalizeNextLessonMinutes(app.notifNextLessonMinutes);
                                        app.saveCurrentAccountNotificationPrefs();
                                        app.checkNextLessonNotification();
                                    }}
                                    class="w-12 {app.lightMode ? 'bg-slate-100 text-slate-900 ring-slate-300/80' : 'bg-black/30 text-white ring-white/10'} px-1.5 py-1 rounded-lg text-center font-black text-[12px] outline-none ring-1 ring-inset appearance-none"
                                />
                                <span class="text-[11px] font-bold {app.lightMode ? 'text-slate-500' : 'text-white/45'}">min</span>
                            </div>
                        </div>
                    </div>
                {/if}
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Minimální váha</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Upozornit pouze na známky s touto nebo vyšší váhou</p>
                    </div>
                </div>
                <input type="number" min="1" max="100" bind:value={app.notifWeightThreshold} onchange={() => app.saveCurrentAccountNotificationPrefs()} class="w-16 bg-black/30 p-2.5 rounded-lg text-center font-black text-white outline-none ring-1 ring-inset ring-white/10 appearance-none" />
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('M12.34 2.02C6.59 1.82 2 6.42 2 12c0 5.52 4.48 10 10 10 3.71 0 6.93-2.02 8.66-5.02-7.51-.25-12.09-8.43-8.32-14.96z')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Noční klid</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Ztišit upozornění mezi 22:00 a 06:00</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifQuietHours = !app.notifQuietHours; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifQuietHours ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">Integrace</h2>
        <div class="space-y-3">
            <div class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 p-5">
                <div class="flex items-center justify-between gap-3 mb-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 icon-squircle {app.lightMode ? 'bg-blue-100 text-blue-700' : 'bg-blue-500/18 text-blue-300'} flex items-center justify-center shrink-0">
                            <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z"/></svg>
                        </div>
                        <div class="min-w-0">
                            <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Škola (Bakaláři / EduPage)</h3>
                            <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 truncate">Rozvrh, známky, absence a zprávy</p>
                        </div>
                    </div>
                    {#if app.linkedSchool}
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase {app.lightMode ? 'bg-blue-50 text-blue-700 ring-blue-500/20' : 'bg-blue-500/15 text-blue-400 ring-blue-500/25'} ring-1 ring-inset shrink-0 whitespace-nowrap">
                            {app.linkedSchool.provider === 'edupage' ? 'EduPage' : 'Bakaláři'}
                        </span>
                    {/if}
                </div>

                {#if app.linkedSchool}
                    {@const schoolAcc = app.linkedSchool}
                    <div class="space-y-3">
                        <div class="{app.lightMode ? 'bg-blue-50/70 ring-blue-500/20' : 'bg-blue-500/10 ring-blue-500/20'} ring-1 ring-inset rounded-xl p-3.5 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                                <div class="font-bold text-[clamp(12px,3vw,13.5px)] {app.lightMode ? 'text-blue-800' : 'text-white/95'} truncate {app.isNameBlurred ? 'blur-sm select-none' : ''}">
                                    {schoolAcc.name || schoolAcc.username}
                                </div>
                                <div class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate">
                                    {schoolAcc.username}{schoolAcc.className ? ` · ${schoolAcc.className}` : ''}
                                </div>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <button onclick={() => app.showLinkBakalariModal = true} class="btn btn-xs btn-secondary">Změnit</button>
                                <button onclick={() => app.unlinkSchoolAccount()} class="btn btn-xs btn-danger">Odpojit</button>
                            </div>
                        </div>
                        <div class="grid grid-cols-2 gap-2">
                            <div class="flex items-center justify-between {app.lightMode ? 'bg-black/[0.03]' : 'bg-black/25'} px-3 py-2 rounded-lg ring-1 ring-inset ring-white/5">
                                <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-zinc-700' : 'text-white/80'}">Upozornění</span>
                                <button aria-label="Toggle notifications for school account" onclick={() => app.toggleAccountNotifications(schoolAcc.id)} class="toggle-switch toggle-switch-sm {app.notifEnabled ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
                            </div>
                            <div class="flex items-center justify-between {app.lightMode ? 'bg-black/[0.03]' : 'bg-black/25'} px-3 py-2 rounded-lg ring-1 ring-inset ring-white/5">
                                <span class="text-[clamp(11px,2.5vw,12px)] font-bold {app.lightMode ? 'text-zinc-700' : 'text-white/80'}">Sync nastavení</span>
                                <button aria-label="Toggle settings sync for school account" onclick={() => app.toggleAccountSync(schoolAcc.id)} class="toggle-switch toggle-switch-sm {schoolAcc.syncSettingsEnabled !== false ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
                            </div>
                        </div>
                    </div>
                {:else}
                    <button onclick={() => app.showLinkBakalariModal = true} class="btn btn-soft w-full">
                        Připojit Bakaláři / EduPage
                    </button>
                {/if}
            </div>

            <div class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 icon-squircle {app.lightMode ? 'bg-orange-100 text-orange-700' : 'bg-orange-500/18 text-orange-300'} flex items-center justify-center shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/></svg>
                    </div>
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Strava.cz</h3>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase {app.isStravaLinked ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25' : (app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-white/10 text-white/50')} whitespace-nowrap">
                                {app.isStravaLinked ? 'Připojeno' : 'Nepřipojeno'}
                            </span>
                        </div>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 truncate">
                            {app.isStravaLinked && app.stravaMeta.jmeno
                                ? `${app.stravaMeta.jmeno}${app.stravaMeta.cislo ? ` · č. ${app.stravaMeta.cislo}` : ''}`
                                : 'Přihlášení a správa jídelny v sekci Jídelna'}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onclick={() => { haptic('tick'); app.switchTab('menu', 'strava'); }}
                    class="btn btn-sm btn-secondary shrink-0"
                >
                    {app.isStravaLinked ? 'Otevřít Jídelnu' : 'Připojit'}
                </button>
            </div>

            {#if app.chatEnabled}
                <div class="bg-zinc-900/30 settings-card rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                            <div class="w-10 h-10 icon-squircle {app.lightMode ? 'bg-sky-100 text-sky-700' : 'bg-sky-500/18 text-sky-300'} flex items-center justify-center shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Chat (Qero)</h3>
                                    <span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider {app.lightMode ? 'bg-zinc-900/[0.07] text-zinc-600 ring-zinc-900/12' : 'bg-white/10 text-white/60 ring-white/15'} ring-1 ring-inset">BETA</span>
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase {app.chatPlacement === 'hidden'
                                        ? (app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-white/10 text-white/50')
                                        : qero.isAuthenticated
                                          ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25'
                                          : (app.lightMode ? 'bg-blue-50 text-blue-700 ring-blue-500/20' : 'bg-blue-500/15 text-blue-400 ring-blue-500/25')} ring-1 ring-inset whitespace-nowrap">
                                        {app.chatPlacement === 'hidden' ? 'Skryto' : (qero.isAuthenticated ? 'Připojeno' : 'Nepřihlášeno')}
                                    </span>
                                </div>
                                <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 truncate">
                                    {app.chatPlacement === 'navbar'
                                        ? 'Připnuto ve spodní liště i pro swipe navigaci'
                                        : app.chatPlacement === 'menu'
                                          ? 'Přístupné pouze jako sekce v Menu'
                                          : 'Ikona chatu je v aplikaci zcela skryta'}
                                </p>
                            </div>
                        </div>
                        {#if app.chatPlacement !== 'hidden'}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); app.switchTab('chat', 'main', true); }}
                                class="btn btn-sm btn-secondary shrink-0"
                            >
                                Otevřít
                            </button>
                        {/if}
                    </div>

                    <div class="seg-group">
                        {#each [
                            { id: 'navbar', label: 'Spodní lišta' },
                            { id: 'menu', label: 'Jen v Menu' },
                            { id: 'hidden', label: 'Skryto' }
                        ] as opt (opt.id)}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); app.setChatPlacement(opt.id as any, { silent: true }); }}
                                class="seg-btn {app.chatPlacement === opt.id ? 'is-active' : ''}"
                            >
                                {opt.label}
                            </button>
                        {/each}
                    </div>
                </div>
            {/if}
        </div>
    </div>

    <div data-settings-section="backup" class="rounded-xl {highlightedSection === 'backup' ? 'settings-section-highlight p-2 -m-2' : ''}">
        <h2 class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-blue-600' : 'text-blue-400'} px-1 mb-2.5">Data a Záloha</h2>
        <div class="grid {app.isImportSupported ? 'grid-cols-2' : 'grid-cols-1'} gap-3 mb-3">
            <button onclick={() => app.exportSettings()} class="btn btn-secondary flex-col py-4 gap-2 h-auto">
                <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z"/></svg>
                <span class="text-[clamp(12px,3vw,13px)] font-bold">Exportovat</span>
            </button>
            {#if app.isImportSupported}
            <button onclick={() => { if(typeof window !== 'undefined' && (window as any).AndroidApp?.importBackup) (window as any).AndroidApp.importBackup(); else fileInput.click(); }} class="btn btn-secondary flex-col py-4 gap-2 h-auto">
                <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 20h14v-2H5v2zm0-10h4v6h6v-6h4l-7-7-7 7z"/></svg>
                <span class="text-[clamp(12px,3vw,13px)] font-bold">Importovat</span>
            </button>
            <input type="file" accept=".json" bind:this={fileInput} onchange={(e) => app.importSettings(e)} class="hidden" />
            {/if}
        </div>
        <button onclick={() => app.clearCache()} class="btn btn-danger w-full py-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
            <span class="text-[clamp(12px,3vw,14px)] font-bold">Vymazat mezipaměť</span>
        </button>
    </div>

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider text-red-500 px-1 mb-2.5">Právo na výmaz (GDPR)</h2>
        <div class="bg-red-500/[0.06] rounded-xl ring-1 ring-inset ring-red-500/20 p-4 sm:p-5 space-y-3">
            {#if !showDeleteConfirm}
                <div class="space-y-1">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black {app.lightMode ? 'text-rose-700' : 'text-red-400'}">Smazat účet a všechna data</h3>
                    <p class="text-[11.5px] font-medium {app.lightMode ? 'text-slate-600' : 'text-white/55'} leading-relaxed">
                        Trvale odstraní tvůj centrální účet Student+, všechny aktivní relace, připojené školy, propojení se Strava.cz i uložené preference. Tuto akci nelze vrátit zpět.
                    </p>
                </div>
                <button
                    type="button"
                    onclick={() => { showDeleteConfirm = true; deleteAccountError = ''; deletePassword = ''; }}
                    class="btn btn-danger-solid w-full"
                >
                    Smazat účet a všechna data
                </button>
            {:else}
                <div class="space-y-2.5">
                    <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-rose-700' : 'text-red-400'}">Potvrzení trvalého smazání</h3>
                    <ul class="text-[11.5px] space-y-1 list-disc list-inside {app.lightMode ? 'text-slate-600' : 'text-white/65'}">
                        <li>Centrální účet @{app.centralUser?.username || 'student'} a všechny aktivní relace</li>
                        <li>Všechny připojené školní účty a jejich přístupové tokeny</li>
                        <li>Propojení se Strava.cz a notifikační hashe na serveru</li>
                        <li>Veškerá lokální mezipaměť v tomto prohlížeči</li>
                    </ul>
                    <input
                        type="password"
                        bind:value={deletePassword}
                        onkeydown={(e) => e.key === 'Enter' && handleDeleteAccount()}
                        placeholder="Zadej heslo ke Student+ pro potvrzení"
                        class="w-full {app.lightMode ? 'bg-white border-red-500/30 text-zinc-900' : 'bg-black/40 border-red-500/30 text-white'} border rounded-xl px-4 py-3 text-sm font-semibold outline-none focus:border-red-500"
                    />
                    {#if deleteAccountError}
                        <p class="text-[12px] font-bold text-red-400">{deleteAccountError}</p>
                    {/if}
                    <div class="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                            type="button"
                            disabled={isDeletingAccount}
                            onclick={() => { showDeleteConfirm = false; deletePassword = ''; deleteAccountError = ''; }}
                            class="btn btn-secondary"
                        >
                            Zrušit
                        </button>
                        <button
                            type="button"
                            disabled={isDeletingAccount}
                            onclick={handleDeleteAccount}
                            class="btn btn-danger-solid"
                        >
                            {isDeletingAccount ? 'Mažu...' : 'Trvale smazat vše'}
                        </button>
                    </div>
                </div>
            {/if}
        </div>
    </div>
    {/if}
</div>

<style>
    @keyframes settings-highlight-pulse {
        0% {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0), inset 0 0 0 0 rgba(59, 130, 246, 0);
            background-color: rgba(59, 130, 246, 0);
        }
        20% {
            box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.85), 0 0 22px 0 rgba(59, 130, 246, 0.25), inset 0 0 0 1px rgba(59, 130, 246, 0.4);
            background-color: rgba(59, 130, 246, 0.1);
        }
        42% {
            box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.28), inset 0 0 0 1px rgba(59, 130, 246, 0.14);
            background-color: rgba(59, 130, 246, 0.03);
        }
        64% {
            box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.8), 0 0 20px 0 rgba(59, 130, 246, 0.22), inset 0 0 0 1px rgba(59, 130, 246, 0.35);
            background-color: rgba(59, 130, 246, 0.09);
        }
        100% {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0), inset 0 0 0 0 rgba(59, 130, 246, 0);
            background-color: transparent;
        }
    }

    :global(.settings-section-highlight) {
        animation: settings-highlight-pulse 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
</style>
