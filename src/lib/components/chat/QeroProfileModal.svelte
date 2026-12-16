<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import type { QeroStatus } from '$lib/qero/types';
    import { haptic, waapiFade, waapiFadeOut, waapiSheetIn, waapiSheetOut } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
    import { formatQeroSessionDate, initials, parseQeroUserAgent, statusColorClass, statusLabel } from './qeroUtils';

    const STATUSES: QeroStatus[] = ['ONLINE', 'AWAY', 'BUSY', 'OFFLINE'];

    function statusShortLabel(st: QeroStatus): string {
        switch (st) {
            case 'ONLINE':
                return 'Online';
            case 'AWAY':
                return 'Pryč';
            case 'BUSY':
                return 'Nerušit';
            default:
                return 'Offline';
        }
    }

    let name = $state('');
    let status = $state<QeroStatus>('ONLINE');
    let statusText = $state('');
    let avatarUrl = $state<string | null>(null);
    let bannerUrl = $state<string | null>(null);

    let saving = $state(false);
    let uploadingAvatar = $state(false);
    let uploadingBanner = $state(false);

    let showPwChange = $state(false);
    let showSessions = $state(false);
    let oldPassword = $state('');
    let newPassword = $state('');
    let changingPw = $state(false);
    let wasOpen = false;

    const otherSessionsCount = $derived(qero.sessions.filter((s) => !s.current).length);

    $effect(() => {
        const open = qero.showProfileModal;
        if (open && !wasOpen && qero.user) {
            name = qero.user.name || '';
            status = qero.user.status || 'ONLINE';
            statusText = qero.user.statusText || '';
            avatarUrl = qero.user.avatarUrl || null;
            bannerUrl = qero.user.bannerUrl || null;
            showPwChange = false;
            showSessions = false;
            oldPassword = '';
            newPassword = '';
        }
        wasOpen = open;
    });

    function close() {
        haptic('light');
        qero.showProfileModal = false;
    }

    function handleUpload(e: Event, kind: 'PROFILE_PICTURE' | 'BANNER') {
        const input = e.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        qero.openCropper(file, kind, (croppedFile) => uploadCroppedImage(croppedFile, kind));
    }

    async function uploadCroppedImage(croppedFile: File, kind: 'PROFILE_PICTURE' | 'BANNER') {
        if (kind === 'PROFILE_PICTURE') uploadingAvatar = true;
        else uploadingBanner = true;
        try {
            const url = await qero.uploadImage(croppedFile, kind);
            if (kind === 'PROFILE_PICTURE') avatarUrl = url;
            else bannerUrl = url;
            app.addToast('Obrázek oříznut a nahrán – ulož profil pro potvrzení.', 'success');
        } catch (err: any) {
            app.addToast(err?.message || 'Nahrání obrázku se nezdařilo.', 'error');
        } finally {
            uploadingAvatar = false;
            uploadingBanner = false;
        }
    }

    async function handleSave() {
        if (saving || name.trim().length < 3 || name.trim().length > 20) {
            app.addToast('Jméno musí mít 3 až 20 znaků.', 'error');
            return;
        }
        saving = true;
        try {
            await qero.updateProfile({
                name,
                status,
                statusText: statusText.trim(),
                avatarUrl,
                bannerUrl
            });
            qero.showProfileModal = false;
        } catch (err: any) {
            app.addToast(err?.message || 'Uložení profilu selhalo.', 'error');
        } finally {
            saving = false;
        }
    }

    async function handleCopyCode() {
        const code = qero.user?.friendCode;
        if (!code) return;
        try {
            await navigator.clipboard.writeText(code);
            haptic('light');
            app.addToast(`Friend kód ${code} zkopírován.`, 'success');
        } catch {}
    }

    async function handleChangePassword() {
        if (!oldPassword || newPassword.length < 6 || changingPw) return;
        changingPw = true;
        try {
            await qero.changePassword(oldPassword, newPassword);
            oldPassword = '';
            newPassword = '';
            showPwChange = false;
        } catch (err: any) {
            app.addToast(err?.message || 'Změna hesla selhala.', 'error');
        } finally {
            changingPw = false;
        }
    }
</script>

{#if qero.showProfileModal && qero.user}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9000]"
        onclick={close}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={close}
            role="dialog"
            aria-modal="true"
            aria-label="Můj Qero profil"
            tabindex="-1"
            class="w-full max-w-md md:max-w-lg {modalSheetClass(app.lightMode, app.amoledMode)} p-4 sm:p-5 pb-[calc(var(--sab)+1.25rem)] sm:pb-5 space-y-2.5 rounded-t-[28px] sm:rounded-[28px] max-h-[90vh] overflow-y-auto no-scrollbar"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => { if (e.key === 'Escape') close(); }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>
            <div class="flex items-center justify-between gap-2">
                <h2 class="text-base sm:text-lg font-black tracking-tight">Můj Qero profil</h2>
                <button
                    type="button"
                    aria-label="Zavřít"
                    onclick={close}
                    class="w-9 h-9 rounded-xl text-lg flex items-center justify-center active:scale-95 transition-transform {app.lightMode ? 'bg-black/5 text-zinc-600' : 'bg-white/10 text-white/70'}"
                >
                    ×
                </button>
            </div>

            <div class="rounded-2xl overflow-hidden ring-1 ring-inset {app.lightMode ? 'bg-white ring-black/10' : 'bg-[#18181d] ring-white/10'}">
                <div class="h-20 sm:h-24 relative bg-gradient-to-r from-indigo-600/35 via-sky-500/25 to-purple-600/35">
                    {#if bannerUrl}
                        <button
                            type="button"
                            aria-label="Náhled banneru"
                            onclick={() => { haptic('tick'); qero.openImagePreview(bannerUrl, 'Můj Qero profil', 'banner'); }}
                            class="w-full h-full block cursor-zoom-in"
                        >
                            <img src={bannerUrl} alt="Banner" class="w-full h-full object-cover" />
                        </button>
                    {/if}
                    <div class="absolute top-2 right-2 z-10 flex items-center gap-1.5 justify-end">
                        <label
                            class="min-h-[34px] px-2.5 py-1 rounded-xl text-[11.5px] font-bold bg-black/75 text-white inline-flex items-center justify-center cursor-pointer active:scale-95 transition-transform {uploadingBanner ? 'pointer-events-none opacity-45' : ''}"
                        >
                            <input type="file" accept="image/*" disabled={uploadingBanner} onchange={(e) => handleUpload(e, 'BANNER')} class="sr-only" />
                            {uploadingBanner ? '…' : 'Banner'}
                        </label>
                        {#if bannerUrl}
                            <button
                                type="button"
                                aria-label="Smazat banner"
                                onclick={() => { bannerUrl = null; void qero.deleteBanner(); }}
                                class="min-w-[34px] min-h-[34px] px-2.5 py-1 rounded-xl text-[13px] font-bold bg-black/75 text-rose-300 active:scale-95 transition-transform"
                            >
                                ×
                            </button>
                        {/if}
                    </div>
                </div>

                <div class="relative z-10 px-3.5 pb-3 pt-2">
                    <div class="flex items-end justify-between gap-2.5">
                        <div class="flex items-end gap-2.5 min-w-0">
                            {#if avatarUrl}
                                <button
                                    type="button"
                                    aria-label="Náhled profilovky"
                                    onclick={() => { haptic('tick'); qero.openImagePreview(avatarUrl, name.trim() || qero.user?.name || 'Můj Qero profil', 'avatar'); }}
                                    class="block relative shrink-0 -mt-8 cursor-zoom-in active:scale-95 transition-transform"
                                >
                                    <img src={avatarUrl} alt={name} class="w-16 h-16 rounded-2xl object-cover ring-4 {app.lightMode ? 'ring-white' : 'ring-[#18181d]'}" />
                                    <span class="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center ring-2 {app.lightMode ? 'ring-white' : 'ring-[#18181d]'}">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                                            <circle cx="11" cy="11" r="8" />
                                            <path d="m21 21-4.3-4.3" />
                                            <path d="M11 8v6" />
                                            <path d="M8 11h6" />
                                        </svg>
                                    </span>
                                    <span class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full {statusColorClass(status)} ring-2 {app.lightMode ? 'ring-white' : 'ring-[#18181d]'}"></span>
                                </button>
                            {:else}
                                <label
                                    title="Nahrát profilovku"
                                    class="block relative shrink-0 -mt-8 cursor-pointer active:scale-95 transition-transform {uploadingAvatar ? 'pointer-events-none opacity-75' : ''}"
                                >
                                    <input type="file" accept="image/*" disabled={uploadingAvatar} onchange={(e) => handleUpload(e, 'PROFILE_PICTURE')} class="sr-only" />
                                    <div class="w-16 h-16 rounded-2xl bg-indigo-600 text-white font-black text-lg flex items-center justify-center ring-4 {app.lightMode ? 'ring-white' : 'ring-[#18181d]'}">
                                        {initials(name)}
                                    </div>
                                    <span class="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center ring-2 {app.lightMode ? 'ring-white' : 'ring-[#18181d]'}">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                                            <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                                            <circle cx="12" cy="13" r="3" />
                                        </svg>
                                    </span>
                                    <span class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full {statusColorClass(status)} ring-2 {app.lightMode ? 'ring-white' : 'ring-[#18181d]'}"></span>
                                </label>
                            {/if}

                            <div class="min-w-0 pb-0.5">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <p class="text-[14.5px] font-black leading-tight truncate {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                                        {name.trim() || qero.user.name}
                                    </p>
                                    {#if qero.accountLinked}
                                        <span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-black bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25">
                                            Synchronizováno se Student+
                                        </span>
                                    {/if}
                                </div>
                                <p class="text-[11px] font-semibold truncate mt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                                    {statusLabel(status)}{statusText.trim() ? ` · ${statusText.trim()}` : ''}
                                </p>
                            </div>
                        </div>

                        <div class="flex items-center gap-1.5 shrink-0 pb-0.5">
                            <label
                                class="min-h-[34px] px-2.5 py-1 rounded-xl text-[11.5px] font-bold inline-flex items-center justify-center cursor-pointer active:scale-95 transition-transform {uploadingAvatar ? 'pointer-events-none opacity-45' : ''} {app.lightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white/85'}"
                            >
                                <input type="file" accept="image/*" disabled={uploadingAvatar} onchange={(e) => handleUpload(e, 'PROFILE_PICTURE')} class="sr-only" />
                                {uploadingAvatar ? '…' : 'Avatar'}
                            </label>
                            {#if avatarUrl}
                                <button
                                    type="button"
                                    aria-label="Smazat profilovku"
                                    onclick={() => { avatarUrl = null; void qero.deleteAvatar(); }}
                                    class="min-w-[34px] min-h-[34px] px-2.5 py-1 rounded-xl text-[13px] font-bold bg-rose-500/15 text-rose-400 active:scale-95 transition-transform"
                                >
                                    ×
                                </button>
                            {/if}
                        </div>
                    </div>
                </div>
            </div>

            <div class="rounded-2xl px-3 py-2 flex items-center justify-between gap-2 {app.lightMode ? 'bg-white ring-1 ring-black/10' : 'bg-white/[0.05] ring-1 ring-white/10'}">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="text-[11px] font-bold shrink-0 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">Kód:</span>
                    <button type="button" onclick={handleCopyCode} class="min-h-[32px] py-0.5 font-mono text-[14px] font-black text-indigo-400 text-left truncate">
                        {qero.user.friendCode || '—'}
                    </button>
                </div>
                <button
                    type="button"
                    onclick={() => qero.regenerateFriendCode()}
                    class="min-h-[32px] px-3 py-1 rounded-xl text-[11.5px] font-bold shrink-0 active:scale-95 transition-transform {app.lightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white/85'}"
                >
                    Nový kód
                </button>
            </div>

            <div class="space-y-2">
                <div>
                    <label for="qero-prof-name" class="block text-[11px] font-bold mb-0.5 {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">Jméno (3–20 znaků)</label>
                    <input
                        id="qero-prof-name"
                        type="text"
                        bind:value={name}
                        minlength={3}
                        maxlength={20}
                        class="w-full min-h-[40px] px-3 py-2 rounded-xl text-[13.5px] font-semibold outline-none border {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/25 border-white/10 text-white'}"
                    />
                </div>

                <div>
                    <span class="block text-[11px] font-bold mb-1 {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">Stav</span>
                    <div class="grid grid-cols-4 gap-1.5">
                        {#each STATUSES as st}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); status = st; }}
                                class="min-h-[36px] py-1.5 px-1.5 rounded-xl text-[11px] sm:text-[12px] font-bold flex items-center justify-center gap-1.5 ring-1 ring-inset active:scale-95 transition-transform {status === st
                                    ? 'bg-indigo-600 text-white ring-indigo-500'
                                    : app.lightMode ? 'bg-white text-slate-700 ring-slate-200' : 'bg-white/[0.05] text-white/75 ring-white/10'}"
                            >
                                <span class="w-2 h-2 rounded-full shrink-0 {statusColorClass(st)}"></span>
                                <span class="truncate">{statusShortLabel(st)}</span>
                            </button>
                        {/each}
                    </div>
                </div>

                <div>
                    <label for="qero-prof-status-text" class="block text-[11px] font-bold mb-0.5 {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">Stavová zpráva (max 100)</label>
                    <input
                        id="qero-prof-status-text"
                        type="text"
                        bind:value={statusText}
                        maxlength={100}
                        placeholder="Co právě děláš?"
                        class="w-full min-h-[40px] px-3 py-2 rounded-xl text-[13.5px] font-semibold outline-none border {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/25 border-white/10 text-white'}"
                    />
                </div>
            </div>

            <button
                type="button"
                disabled={saving}
                onclick={handleSave}
                class="btn btn-primary w-full font-black text-[14px]"
            >
                {saving ? 'Ukládám…' : 'Uložit profil'}
            </button>

            <div class="pt-2 border-t {app.lightMode ? 'border-black/10' : 'border-white/10'} space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onclick={() => {
                                haptic('tick');
                                showPwChange = !showPwChange;
                                if (showPwChange) showSessions = false;
                            }}
                            class="min-h-[38px] px-3 py-1.5 rounded-xl text-[12px] font-bold text-indigo-400 active:scale-95 transition-transform {app.lightMode ? 'bg-indigo-50' : 'bg-indigo-500/10'}"
                        >
                            {showPwChange ? 'Skrýt heslo' : 'Změnit heslo'}
                        </button>
                        <button
                            type="button"
                            onclick={() => {
                                haptic('tick');
                                showSessions = !showSessions;
                                if (showSessions) {
                                    showPwChange = false;
                                    void qero.fetchSessions();
                                }
                            }}
                            class="min-h-[38px] px-3 py-1.5 rounded-xl text-[12px] font-bold active:scale-95 transition-transform {app.lightMode ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-white/85'}"
                        >
                            {showSessions ? 'Skrýt zařízení' : 'Zařízení'}
                        </button>
                    </div>
                    <button
                        type="button"
                        onclick={() => void qero.logout()}
                        class="min-h-[38px] px-3 py-1.5 rounded-xl text-[12px] font-bold text-rose-400 active:scale-95 transition-transform {app.lightMode ? 'bg-rose-50' : 'bg-rose-500/10'}"
                    >
                        {qero.accountLinked ? 'Odpojit Qero' : 'Odhlásit se'}
                    </button>
                </div>

                {#if showSessions}
                    <div class="rounded-2xl p-3 space-y-2.5 ring-1 ring-inset {app.lightMode ? 'bg-slate-50 ring-slate-200' : 'bg-black/25 ring-white/10'}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[12px] font-black {app.lightMode ? 'text-slate-700' : 'text-white/80'}">
                                Přihlášená zařízení ({qero.sessions.length})
                            </span>
                            {#if otherSessionsCount > 0}
                                <button
                                    type="button"
                                    onclick={() => void qero.revokeOtherSessions()}
                                    class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 text-rose-400 active:scale-95 transition-transform"
                                >
                                    Odhlásit ostatní
                                </button>
                            {/if}
                        </div>

                        {#if qero.sessionsLoading && qero.sessions.length === 0}
                            <p class="text-[12px] font-semibold py-2 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                Načítám zařízení…
                            </p>
                        {:else if qero.sessions.length === 0}
                            <p class="text-[12px] font-semibold py-2 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                Žádné aktivní relace.
                            </p>
                        {:else}
                            <div class="space-y-1.5">
                                {#each qero.sessions as sess (sess.id)}
                                    {@const info = parseQeroUserAgent(sess.userAgent)}
                                    <div class="rounded-xl p-2.5 flex items-center justify-between gap-2 {app.lightMode ? 'bg-white ring-1 ring-slate-200/80' : 'bg-white/[0.04] ring-1 ring-white/10'}">
                                        <div class="min-w-0">
                                            <div class="flex items-center gap-1.5 flex-wrap">
                                                <span class="text-[12.5px] font-bold truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">
                                                    {info.label}
                                                </span>
                                                {#if sess.current}
                                                    <span class="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-400">
                                                        Toto zařízení
                                                    </span>
                                                {/if}
                                            </div>
                                            <p class="text-[11px] font-semibold mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                                Aktivní: {formatQeroSessionDate(sess.lastUsedAt)} · Přihlášení: {formatQeroSessionDate(sess.createdAt)}
                                            </p>
                                        </div>
                                        {#if !sess.current}
                                            <button
                                                type="button"
                                                onclick={() => void qero.revokeSession(sess.id)}
                                                class="min-h-[34px] px-2.5 py-1 rounded-lg text-[11.5px] font-bold bg-rose-500/15 text-rose-400 shrink-0 active:scale-95 transition-transform"
                                            >
                                                Odhlásit
                                            </button>
                                        {/if}
                                    </div>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {/if}

                {#if showPwChange}
                    <div class="space-y-2.5 pt-1">
                        <input
                            type="password"
                            bind:value={oldPassword}
                            placeholder="Současné heslo"
                            class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-[14px] outline-none border {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/25 border-white/10 text-white'}"
                        />
                        <input
                            type="password"
                            bind:value={newPassword}
                            placeholder="Nové heslo (6–50 znaků)"
                            class="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-[14px] outline-none border {app.lightMode ? 'bg-white border-slate-200 text-zinc-900' : 'bg-black/25 border-white/10 text-white'}"
                        />
                        <button
                            type="button"
                            disabled={changingPw || !oldPassword || newPassword.length < 6}
                            onclick={handleChangePassword}
                            class="w-full min-h-[44px] py-2.5 rounded-xl text-[13.5px] font-bold disabled:opacity-45 {app.lightMode ? 'bg-slate-200 text-slate-800' : 'bg-white/10 text-white'}"
                        >
                            {changingPw ? 'Měním…' : 'Potvrdit změnu hesla'}
                        </button>
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}
