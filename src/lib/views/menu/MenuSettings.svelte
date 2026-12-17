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

{#snippet settingIcon(svgPath: string)}
    <div class="w-8 h-8 rounded-[0.55rem] bw-icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            {@html svgPath}
        </svg>
    </div>
{/snippet}

<div class="anim-fade space-y-6 mt-2 pb-10">

    <div>
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">{app.isGuest ? 'Jednorázový režim (Host)' : 'Centrální účet Student+'}</h2>
        {#if app.isGuest}
            <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/10 p-4 sm:p-5 space-y-3">
                <div class="flex items-start gap-3">
                    <div class="w-9 h-9 rounded-xl bw-icon mt-0.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    </div>
                    <div class="space-y-1 min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-[clamp(13px,3.2vw,15px)] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                                {app.cleanName || app.centralUser?.displayName || 'Host'}
                            </h3>
                            <span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/25">Dočasná relace</span>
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
        <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 space-y-4">
            <div class="flex items-start justify-between gap-2.5 flex-wrap">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div class="w-9 h-9 rounded-xl bw-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-[clamp(13px,3.2vw,15px)] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate">
                                {app.centralUser?.displayName || app.centralUser?.username || 'Student+ účet'}
                            </h3>
                            {#if app.centralUser}
                                {#if app.centralUser.emailVerified}
                                    <span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25">✓ Ověřený e-mail</span>
                                {:else}
                                    <span class="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/25">Neověřený e-mail</span>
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
                <div class="shrink-0 flex items-center gap-1.5">
                    {#if app.centralUser}
                        <button
                            type="button"
                            onclick={openEditProfile}
                            class="btn btn-sm {showEditProfile ? 'btn-soft' : 'btn-secondary'}"
                        >
                            {showEditProfile ? 'Zavřít' : 'Upravit'}
                        </button>
                    {/if}
                    <button
                        type="button"
                        onclick={() => app.logoutCentralAccount('Odhlášeno ze Student+')}
                        class="btn btn-sm btn-danger"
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
                            class="w-full {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/35 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500"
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
                            class="w-full {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/35 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500"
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
                            class="w-full {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/35 border-white/10 text-white'} border rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500"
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
                    {@render settingIcon('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>')}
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
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">Vzhled a chování</h2>
        <div data-settings-section="appearance" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'appearance' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>')}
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
                    {@render settingIcon('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>')}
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
                    {@render settingIcon('<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Barevné známky</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zvýrazní známky barvou podle hodnoty</p>
                    </div>
                </div>
                <button aria-label="Přepnout barevné známky" onclick={() => { app.colorMarks = !app.colorMarks; app.saveSettings(); }} class="toggle-switch {app.colorMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="m2 8 2 2-2 2 2 2-2 2"/><path d="m22 8-2 2 2 2-2 2 2 2"/><rect width="8" height="14" x="8" y="5" rx="1"/>')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Haptická odezva (vibrace)</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Jemné vibrace při podržení, splnění úkolu a důležitých akcích</p>
                    </div>
                </div>
                <button aria-label="Přepnout haptickou odezvu" onclick={() => app.toggleHaptics()} class="toggle-switch {app.hapticsEnabled ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-4 sm:p-5 flex flex-col gap-3">
                <div class="flex items-center gap-3">
                    {@render settingIcon('<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>')}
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
                    {@render settingIcon('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>')}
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
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">Widgety a prvky na stránce</h2>
        <div data-settings-section="widgets" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'widgets' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>')}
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
                    {@render settingIcon('<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>')}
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
                    {@render settingIcon('<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>')}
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
                    {@render settingIcon('<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>')}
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
                    {@render settingIcon('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>')}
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
                    {@render settingIcon('<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>')}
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
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">Výpočty a Simulátor</h2>
        <div data-settings-section="calculations" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'calculations' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<line x1="19" x2="5" y1="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Bodové známky v průměru</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zahrnout testy v % do celkového průměru</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.includePointMarks = !app.includePointMarks; app.saveSettings(); }} class="toggle-switch {app.includePointMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/>')}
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
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">Soukromí a zabezpečení</h2>
        <div data-settings-section="privacy" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'privacy' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Skrýt jméno uživatele</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Rozmaže jméno v hlavičce proti nechtěným pohledům</p>
                    </div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.blurName = !app.blurName; app.isNameBlurred = app.blurName; app.saveSettings(); }} class="toggle-switch {app.blurName ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>')}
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
                    {@render settingIcon('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>')}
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
            <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50">Notifikace účtu na tomto zařízení</h2>
            {#if app.centralUser?.username || app.linkedSchool?.name}
                <span class="px-2 py-0.5 rounded-md text-[10px] font-black {app.lightMode ? 'bg-zinc-900/[0.06] text-zinc-700 ring-zinc-900/12' : 'bg-white/10 text-white/75 ring-white/15'} ring-1 ring-inset truncate max-w-[160px]">
                    @{app.centralUser?.username || app.linkedSchool?.name}
                </span>
            {/if}
        </div>
        <div data-settings-section="notifications" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'notifications' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>')}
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
                    {@render settingIcon('<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/>')}
                    <div class="text-left min-w-0"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Nové známky</h3></div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifMarks = !app.notifMarks; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>')}
                    <div class="text-left min-w-0"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Domácí úkoly</h3></div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifTasks = !app.notifTasks; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifTasks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>')}
                    <div class="text-left min-w-0"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Zprávy v Komens</h3></div>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifMessages = !app.notifMessages; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifMessages ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 space-y-3">
                <div class="flex justify-between items-center gap-3">
                    <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                        {@render settingIcon('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>')}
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
                    {@render settingIcon('<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>')}
                    <div class="text-left min-w-0">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Minimální váha</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Upozornit pouze na známky s touto nebo vyšší váhou</p>
                    </div>
                </div>
                <input type="number" min="1" max="100" bind:value={app.notifWeightThreshold} onchange={() => app.saveCurrentAccountNotificationPrefs()} class="w-16 bg-black/30 p-2.5 rounded-lg text-center font-black text-white outline-none ring-1 ring-inset ring-white/10 appearance-none" />
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="flex items-center gap-3 min-w-0 flex-1 pr-2">
                    {@render settingIcon('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/><path d="M19 3v4"/><path d="M21 5h-4"/>')}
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
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">Integrace</h2>
        <div class="space-y-3">
            <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-5">
                <div class="flex items-center justify-between gap-3 mb-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl bw-icon">
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                        </div>
                        <div class="min-w-0">
                            <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Škola (Bakaláři / EduPage)</h3>
                            <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 truncate">Rozvrh, známky, absence a zprávy</p>
                        </div>
                    </div>
                    {#if app.linkedSchool}
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase {app.lightMode ? 'bg-zinc-900/[0.06] text-zinc-700 ring-zinc-900/12' : 'bg-white/10 text-white/75 ring-white/15'} ring-1 ring-inset shrink-0">
                            {app.linkedSchool.provider === 'edupage' ? 'EduPage' : 'Bakaláři'}
                        </span>
                    {/if}
                </div>

                {#if app.linkedSchool}
                    {@const schoolAcc = app.linkedSchool}
                    <div class="space-y-3">
                        <div class="{app.lightMode ? 'bg-zinc-900/[0.04] ring-zinc-900/10' : 'bg-white/[0.04] ring-white/10'} ring-1 ring-inset rounded-xl p-3.5 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                                <div class="font-bold text-[clamp(12px,3vw,13.5px)] {app.lightMode ? 'text-zinc-900' : 'text-white/95'} truncate {app.isNameBlurred ? 'blur-sm select-none' : ''}">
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
                    <button onclick={() => app.showLinkBakalariModal = true} class="btn btn-secondary w-full">
                        Připojit Bakaláři / EduPage
                    </button>
                {/if}
            </div>

            <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-xl bw-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>
                    </div>
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Strava.cz</h3>
                            <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase {app.isStravaLinked ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25' : (app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-white/10 text-white/50')}">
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
                <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                            <div class="w-10 h-10 rounded-xl bw-icon">
                                <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Chat (Qero)</h3>
                                    <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-black uppercase tracking-wider {app.lightMode ? 'bg-zinc-900/[0.07] text-zinc-600 ring-zinc-900/12' : 'bg-white/10 text-white/60 ring-white/15'} ring-1 ring-inset">BETA</span>
                                    <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase {app.chatPlacement === 'hidden'
                                        ? (app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-white/10 text-white/50')
                                        : qero.isAuthenticated
                                          ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25'
                                          : (app.lightMode ? 'bg-zinc-900/[0.06] text-zinc-700 ring-zinc-900/12' : 'bg-white/10 text-white/75 ring-white/15')} ring-1 ring-inset">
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
        <h2 class="text-[11px] font-black uppercase tracking-wider text-white/50 px-1 mb-2.5">Data a Záloha</h2>
        <div class="grid {app.isImportSupported ? 'grid-cols-2' : 'grid-cols-1'} gap-3 mb-3">
            <button onclick={() => app.exportSettings()} class="btn btn-secondary flex-col py-4 gap-2 h-auto">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span class="text-[clamp(12px,3vw,13px)] font-bold">Exportovat</span>
            </button>
            {#if app.isImportSupported}
            <button onclick={() => { if(typeof window !== 'undefined' && (window as any).AndroidApp?.importBackup) (window as any).AndroidApp.importBackup(); else fileInput.click(); }} class="btn btn-secondary flex-col py-4 gap-2 h-auto">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                <span class="text-[clamp(12px,3vw,13px)] font-bold">Importovat</span>
            </button>
            <input type="file" accept=".json" bind:this={fileInput} onchange={(e) => app.importSettings(e)} class="hidden" />
            {/if}
        </div>
        <button onclick={() => app.clearCache()} class="btn btn-danger w-full py-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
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
            box-shadow: 0 0 0 0 rgba(255, 255, 255, 0), inset 0 0 0 0 rgba(255, 255, 255, 0);
            background-color: rgba(255, 255, 255, 0);
        }
        20% {
            box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.7), 0 0 22px 0 rgba(255, 255, 255, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.35);
            background-color: rgba(255, 255, 255, 0.08);
        }
        42% {
            box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.25), inset 0 0 0 1px rgba(255, 255, 255, 0.12);
            background-color: rgba(255, 255, 255, 0.02);
        }
        64% {
            box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.65), 0 0 20px 0 rgba(255, 255, 255, 0.14), inset 0 0 0 1px rgba(255, 255, 255, 0.3);
            background-color: rgba(255, 255, 255, 0.07);
        }
        100% {
            box-shadow: 0 0 0 0 rgba(255, 255, 255, 0), inset 0 0 0 0 rgba(255, 255, 255, 0);
            background-color: transparent;
        }
    }

    :global(.settings-section-highlight) {
        animation: settings-highlight-pulse 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
</style>
