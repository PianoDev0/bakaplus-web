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

<div class="anim-fade space-y-6 mt-2 pb-10">

    <div>
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500 px-1 mb-2.5">{app.isGuest ? 'Jednorázový režim (Host)' : 'Centrální účet Student+'}</h2>
        {#if app.isGuest}
            <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-amber-500/25 p-4 sm:p-5 space-y-3">
                <div class="space-y-1">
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
                <div>
                    <p class="text-[12px] font-bold {app.lightMode ? 'text-zinc-700' : 'text-white/80'}">Účty na tomto zařízení ({app.centralAccounts.length || 1})</p>
                    <p class="text-[11px] font-medium {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">Přepínání mezi centrálními účty Student+</p>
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
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500 px-1 mb-2.5">Vzhled a chování</h2>
        <div data-settings-section="appearance" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'appearance' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Světlý režim</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Světlé barvy aplikace</p>
                </div>
                <button aria-label="Přepnout světlý režim" onclick={() => { app.lightMode = !app.lightMode; app.saveSettings(); }} class="toggle-switch {app.lightMode ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {#if !app.lightMode}
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">AMOLED režim</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Čistě černý režim</p>
                </div>
                <button aria-label="Přepnout AMOLED režim" onclick={() => { app.amoledMode = !app.amoledMode; app.saveSettings(); }} class="toggle-switch {app.amoledMode ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {/if}
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Barevné známky</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zvýrazní známky barvou podle hodnoty</p>
                </div>
                <button aria-label="Přepnout barevné známky" onclick={() => { app.colorMarks = !app.colorMarks; app.saveSettings(); }} class="toggle-switch {app.colorMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Haptická odezva (vibrace)</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Jemné vibrace při podržení, splnění úkolu a důležitých akcích</p>
                </div>
                <button aria-label="Přepnout haptickou odezvu" onclick={() => app.toggleHaptics()} class="toggle-switch {app.hapticsEnabled ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-5 flex flex-col gap-3">
                <div class="text-left">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Výchozí obrazovka</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Co se otevře po spuštění</p>
                </div>
                <div class="seg-group">
                    <button onclick={() => { app.defaultTab = 'dashboard'; app.saveSettings(); }} class="seg-btn {app.defaultTab === 'dashboard' ? 'is-active' : ''}">Přehled</button>
                    <button onclick={() => { app.defaultTab = 'marks'; app.saveSettings(); }} class="seg-btn {app.defaultTab === 'marks' ? 'is-active' : ''}">Známky</button>
                    <button onclick={() => { app.defaultTab = 'homeworks'; app.saveSettings(); }} class="seg-btn {app.defaultTab === 'homeworks' ? 'is-active' : ''}">Úkoly</button>
                </div>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Nejnovější známky první</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Výchozí rozložení pro známky</p>
                </div>
                <button aria-label="Přepnout výchozí pohled známek" onclick={() => { app.defaultMarksView = app.defaultMarksView === 'recent' ? 'subjects' : 'recent'; app.saveSettings(); }} class="toggle-switch {app.defaultMarksView === 'recent' ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500 px-1 mb-2.5">Widgety a prvky na stránce</h2>
        <div data-settings-section="widgets" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'widgets' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="text-left pr-2 min-w-0">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Průměr na Přehledu</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Dlaždice celkového průměru známek</p>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout widget průměru"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('average', !app.dashboardWidgets.average); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.average ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="text-left pr-2 min-w-0">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Úkoly na Přehledu</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Dlaždice s počtem nesplněných úkolů</p>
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
                <div class="text-left pr-2 min-w-0 flex-1">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Spoje na Přehledu</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5 truncate">
                        {app.transitConfig.fromStop && app.transitConfig.toStop
                            ? `${app.transitConfig.fromStop.name} ↔ ${app.transitConfig.toStop.name}`
                            : 'Zobrazovat dlaždici dalšího odjezdu na Přehledu'}
                    </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); app.switchTab('menu', 'transit'); }}
                        class="btn btn-xs btn-soft-sky"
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
                <div class="text-left pr-2 min-w-0">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Tlačítko „Stálý rozvrh“</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Přepínání mezi aktuálním týdnem a stálým rozvrhem</p>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout tlačítko Stálý rozvrh"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('permanentTimetableBtn', !app.dashboardWidgets.permanentTimetableBtn); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.permanentTimetableBtn ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="text-left pr-2 min-w-0">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Tlačítko „Stáhnout rozvrh“</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Export rozvrhu jako obrázek přímo z Přehledu</p>
                </div>
                <button
                    type="button"
                    aria-label="Přepnout tlačítko Stáhnout rozvrh"
                    onclick={() => { haptic('tick'); app.setDashboardWidget('downloadTimetableBtn', !app.dashboardWidgets.downloadTimetableBtn); }}
                    class="toggle-switch shrink-0 {app.dashboardWidgets.downloadTimetableBtn ? 'is-on' : ''}"
                ><div class="toggle-thumb"></div></button>
            </div>

            <div class="p-3.5 sm:p-4 flex justify-between items-center gap-3">
                <div class="text-left pr-2 min-w-0">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Karta tipů „Víš, že…?“</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zobrazovat tipy a průvodce v Menu</p>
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
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500 px-1 mb-2.5">Výpočty a Simulátor</h2>
        <div data-settings-section="calculations" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'calculations' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Bodové známky v průměru</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Zahrnout testy v % do celkového průměru</p>
                </div>
                <button aria-label="Toggle" onclick={() => { app.includePointMarks = !app.includePointMarks; app.saveSettings(); }} class="toggle-switch {app.includePointMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Výchozí váha simulátoru</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Váha nově přidané simulované známky</p>
                </div>
                <input type="number" min="1" max="100" bind:value={app.defaultSimWeight} onchange={() => app.saveSettings()} class="w-16 bg-black/30 p-2.5 rounded-lg text-center font-black text-white outline-none ring-1 ring-inset ring-white/10 appearance-none" />
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500 px-1 mb-2.5">Soukromí a zabezpečení</h2>
        <div data-settings-section="privacy" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'privacy' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Skrýt jméno uživatele</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Rozmaže jméno v hlavičce proti nechtěným pohledům</p>
                </div>
                <button aria-label="Toggle" onclick={() => { app.blurName = !app.blurName; app.isNameBlurred = app.blurName; app.saveSettings(); }} class="toggle-switch {app.blurName ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Rozostření známek</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Skryje hodnotu známek dokud na ni nekliknete</p>
                </div>
                <button aria-label="Toggle" onclick={() => { app.privacyBlur = !app.privacyBlur; app.isPrivacyBlurred = app.privacyBlur; app.saveSettings(); }} class="toggle-switch {app.privacyBlur ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {#if app.isBiometricSupported}
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Zamykání aplikace</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Vyžadovat biometriku při startu</p>
                </div>
                <button aria-label="Toggle" onclick={() => app.toggleBiometricLock()} class="toggle-switch {app.biometricLock ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            {/if}
        </div>
    </div>

    {#if !app.isGuest}
    <div>
        <div class="flex items-center justify-between gap-2 px-1 mb-2.5">
            <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500">Notifikace účtu na tomto zařízení</h2>
            {#if app.centralUser?.username || app.linkedSchool?.name}
                <span class="px-2 py-0.5 rounded-md text-[10px] font-black {app.lightMode ? 'bg-indigo-50 text-indigo-700 ring-indigo-500/20' : 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/25'} ring-1 ring-inset truncate max-w-[160px]">
                    @{app.centralUser?.username || app.linkedSchool?.name}
                </span>
            {/if}
        </div>
        <div data-settings-section="notifications" class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 divide-y divide-white/5 {highlightedSection === 'notifications' ? 'settings-section-highlight' : ''}">
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Povolit notifikace pro tento účet</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Ztlumí nebo povolí všechna oznámení tohoto účtu jen na tomto zařízení</p>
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
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Nové známky</h3></div>
                <button aria-label="Toggle" onclick={() => { app.notifMarks = !app.notifMarks; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifMarks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Domácí úkoly</h3></div>
                <button aria-label="Toggle" onclick={() => { app.notifTasks = !app.notifTasks; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifTasks ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4"><h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Zprávy v Komens</h3></div>
                <button aria-label="Toggle" onclick={() => { app.notifMessages = !app.notifMessages; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifMessages ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            <div class="p-3.5 sm:p-4 space-y-3">
                <div class="flex justify-between items-center">
                    <div class="text-left pr-4">
                        <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Oznámení o další hodině</h3>
                        <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">
                            Upozornění {app.notifNextLessonMinutes} {app.notifNextLessonMinutes === 1 ? 'minutu' : app.notifNextLessonMinutes < 5 ? 'minuty' : 'minut'} před začátkem hodiny s učebnou a předmětem
                        </p>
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
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Minimální váha</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Upozornit pouze na známky s touto nebo vyšší váhou</p>
                </div>
                <input type="number" min="1" max="100" bind:value={app.notifWeightThreshold} onchange={() => app.saveCurrentAccountNotificationPrefs()} class="w-16 bg-black/30 p-2.5 rounded-lg text-center font-black text-white outline-none ring-1 ring-inset ring-white/10 appearance-none" />
            </div>
            <div class="p-3.5 sm:p-4 flex justify-between items-center">
                <div class="text-left pr-4">
                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Noční klid</h3>
                    <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 mt-0.5">Ztišit upozornění mezi 22:00 a 06:00</p>
                </div>
                <button aria-label="Toggle" onclick={() => { app.notifQuietHours = !app.notifQuietHours; app.saveCurrentAccountNotificationPrefs(); }} class="toggle-switch {app.notifQuietHours ? 'is-on' : ''}"><div class="toggle-thumb"></div></button>
            </div>
            </div>
        </div>
    </div>

    <div>
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-orange-500 px-1 mb-2.5">Integrace</h2>
        <div class="space-y-3">
            <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-5">
                <div class="flex items-center justify-between gap-3 mb-4">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400 shrink-0">
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                        </div>
                        <div class="min-w-0">
                            <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Škola (Bakaláři / EduPage)</h3>
                            <p class="text-[clamp(11px,2.5vw,12px)] font-bold text-white/40 truncate">Rozvrh, známky, absence a zprávy</p>
                        </div>
                    </div>
                    {#if app.linkedSchool}
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25 shrink-0">
                            {app.linkedSchool.provider === 'edupage' ? 'EduPage' : 'Bakaláři'}
                        </span>
                    {/if}
                </div>

                {#if app.linkedSchool}
                    {@const schoolAcc = app.linkedSchool}
                    <div class="space-y-3">
                        <div class="bg-indigo-500/10 ring-1 ring-inset ring-indigo-500/20 rounded-xl p-3.5 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                                <div class="font-bold text-[clamp(12px,3vw,13.5px)] {app.lightMode ? 'text-indigo-700' : 'text-white/90'} truncate {app.isNameBlurred ? 'blur-sm select-none' : ''}">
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

            <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 bg-orange-500/10 rounded-full flex items-center justify-center text-orange-500 shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>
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
                    class="btn btn-sm btn-soft-orange shrink-0"
                >
                    {app.isStravaLinked ? 'Otevřít Jídelnu' : 'Připojit'}
                </button>
            </div>

            {#if app.chatEnabled}
                <div class="bg-zinc-900/30 rounded-xl ring-1 ring-inset ring-white/5 p-4 sm:p-5 space-y-3">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                            <div class="w-10 h-10 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400 shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                            </div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <h3 class="text-[clamp(12px,3vw,14px)] font-black text-white/90">Chat (Qero)</h3>
                                    <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/30">BETA</span>
                                    <span class="px-2 py-0.5 rounded-md text-[10px] font-black uppercase {app.chatPlacement === 'hidden'
                                        ? (app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-white/10 text-white/50')
                                        : qero.isAuthenticated
                                          ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25'
                                          : 'bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25'}">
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
                                class="btn btn-sm btn-soft shrink-0"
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
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-indigo-500 px-1 mb-2.5">Data a Záloha</h2>
        <div class="grid {app.isImportSupported ? 'grid-cols-2' : 'grid-cols-1'} gap-3 mb-3">
            <button onclick={() => app.exportSettings()} class="bg-zinc-900/30 rounded-xl p-5 ring-1 ring-inset ring-white/5 active:scale-95 transition-transform flex flex-col items-center justify-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-indigo-500"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span class="text-[clamp(12px,3vw,13px)] font-bold">Exportovat</span>
            </button>
            {#if app.isImportSupported}
            <button onclick={() => { if(typeof window !== 'undefined' && (window as any).AndroidApp?.importBackup) (window as any).AndroidApp.importBackup(); else fileInput.click(); }} class="bg-zinc-900/30 rounded-xl p-5 ring-1 ring-inset ring-white/5 active:scale-95 transition-transform flex flex-col items-center justify-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-indigo-500"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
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
        <h2 class="text-[clamp(11px,3vw,13px)] font-bold text-red-500 px-1 mb-2.5">Právo na výmaz (GDPR)</h2>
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
            box-shadow: 0 0 0 0 rgba(99, 102, 241, 0), inset 0 0 0 0 rgba(99, 102, 241, 0);
            background-color: rgba(99, 102, 241, 0);
        }
        20% {
            box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.85), 0 0 24px 0 rgba(99, 102, 241, 0.28), inset 0 0 0 1px rgba(99, 102, 241, 0.4);
            background-color: rgba(99, 102, 241, 0.12);
        }
        42% {
            box-shadow: 0 0 0 1px rgba(99, 102, 241, 0.28), inset 0 0 0 1px rgba(99, 102, 241, 0.14);
            background-color: rgba(99, 102, 241, 0.03);
        }
        64% {
            box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.8), 0 0 22px 0 rgba(99, 102, 241, 0.24), inset 0 0 0 1px rgba(99, 102, 241, 0.35);
            background-color: rgba(99, 102, 241, 0.11);
        }
        100% {
            box-shadow: 0 0 0 0 rgba(99, 102, 241, 0), inset 0 0 0 0 rgba(99, 102, 241, 0);
            background-color: transparent;
        }
    }

    :global(.settings-section-highlight) {
        animation: settings-highlight-pulse 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
</style>
