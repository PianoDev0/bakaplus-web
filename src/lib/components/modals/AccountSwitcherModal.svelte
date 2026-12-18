<script lang="ts">
    import { app } from '$lib/store.svelte';
    import {
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';

    let switchingAccountId = $state<string | null>(null);

    function formatSchoolAccountSubtitle(schoolInfo: any): string {
        const providerLabel = schoolInfo?.provider === 'edupage' ? 'EduPage' : 'Bakaláři';
        const rawName = String(schoolInfo?.name || schoolInfo?.username || '').trim();
        const rawClass = String(schoolInfo?.className || '').trim();
        if (!rawClass) {
            return `${providerLabel}: ${rawName}`;
        }
        const classBase = rawClass.replace(/\.+$/, '').trim();
        const classCompact = classBase.replace(/[\s.]+/g, '');
        const classPattern = classCompact
            ? classCompact
                  .split('')
                  .map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                  .join('[.\\s]*')
            : '';
        let cleanedName = rawName;
        if (classPattern) {
            const leadingRe = new RegExp(`^(?:${classPattern}\\.?\\s+)+`, 'i');
            const trailingRe = new RegExp(`\\s*\\(\\s*${classPattern}\\.?\\s*\\)$`, 'i');
            cleanedName = cleanedName.replace(leadingRe, '').replace(trailingRe, '').trim();
        }
        const displaySchoolName = cleanedName || rawName;
        const classPrefix = rawClass.endsWith('.') || (rawClass.includes('.') && /[a-zA-Z]$/.test(rawClass))
            ? rawClass
            : `${classBase}.`;
        return `${providerLabel}: ${classPrefix} ${displaySchoolName}`;
    }

    async function handleSwitchCentralAccount(acc: any) {
        switchingAccountId = acc.userId;
        await app.switchCentralAccount(acc);
        switchingAccountId = null;
    }
</script>

{#if app.showAccountSwitcher}
    {@const centralList = app.centralAccounts.length > 0
        ? app.centralAccounts
        : (app.centralUser ? [{
            userId: app.centralUser.id,
            username: app.centralUser.username,
            email: app.centralUser.email,
            displayName: app.centralUser.displayName,
            token: app.getSessionToken(),
            linkedSchool: app.linkedSchool
        }] : [])}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.closeAccountSwitcher()} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.closeAccountSwitcher()} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.25rem)] sm:pb-6 flex flex-col gap-3.5 text-left rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>

            <div class="flex justify-between items-center pb-2.5 border-b {app.lightMode ? 'border-black/[0.06]' : 'border-white/[0.06]'}">
                <div class="min-w-0">
                    <h2 class="text-lg sm:text-xl font-black tracking-tight {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate">
                        {app.isGuest ? 'Jednorázové přihlášení' : `Účty (${centralList.length})`}
                    </h2>
                    {#if app.isGuest}
                        <p class="text-[11px] font-semibold {app.lightMode ? 'text-amber-700' : 'text-amber-300/80'} truncate mt-0.5">
                            Dočasná relace hosta · smaže se po zavření
                        </p>
                    {:else if app.centralUser}
                        <p class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate mt-0.5">
                            Přihlášen @{app.centralUser.username}
                        </p>
                    {/if}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button
                        onclick={() => app.logoutCentralAccount(app.isGuest ? 'Jednorázová relace ukončena' : 'Odhlášeno ze Student+')}
                        class="btn btn-xs btn-danger"
                    >
                        Odhlásit se
                    </button>
                    <button aria-label="Zavřít" onclick={() => app.closeAccountSwitcher()} class="btn btn-secondary btn-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
            </div>

            {#if app.isGuest}
                <div class="space-y-3">
                    <div class="rounded-xl p-3.5 ring-1 ring-inset {app.lightMode ? 'bg-white ring-black/[0.08]' : 'bg-white/[0.04] ring-white/[0.08]'} space-y-1.5">
                        <div class="text-[13px] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                            {app.linkedSchool ? formatSchoolAccountSubtitle(app.linkedSchool) : (app.cleanName || 'Školní účet')}
                        </div>
                        <p class="text-[11.5px] font-medium leading-relaxed {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                            Používáš omezený jednorázový režim. Strava.cz, spoje, notifikace, synchronizace a chat vyžadují účet Student+.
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
            {@const hasPrimary = Boolean(app.primaryCentralUserId && centralList.some((a) => a.userId === app.primaryCentralUserId))}
            {#if centralList.length > 1 && !hasPrimary}
                <div class="rounded-xl p-3 ring-1 ring-inset flex items-center justify-between gap-2.5 {app.lightMode ? 'bg-zinc-900/[0.04] ring-zinc-900/10 text-zinc-800' : 'bg-white/[0.05] ring-white/12 text-white/90'}">
                    <div class="min-w-0 space-y-0.5">
                        <div class="text-[12px] font-black">Vyber primární účet</div>
                        <p class="text-[11px] font-medium leading-snug {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">
                            Pro automatické přihlášení je třeba zvolit primární účet.
                        </p>
                    </div>
                    {#if app.centralUser?.id}
                        <button
                            type="button"
                            onclick={() => app.setPrimaryCentralAccount(app.centralUser!.id)}
                            class="btn btn-xs btn-secondary shrink-0"
                        >
                            Aktivní
                        </button>
                    {/if}
                </div>
            {/if}
            <div class="space-y-2 max-h-[38vh] overflow-y-auto no-scrollbar smooth-scroll overscroll-contain p-0.5">
                {#each centralList as cAcc (cAcc.userId)}
                    {@const isActive = cAcc.userId === app.centralUser?.id}
                    {@const isPrimary = app.primaryCentralUserId === cAcc.userId || (centralList.length === 1 && isActive)}
                    {@const isSwitching = switchingAccountId === cAcc.userId}
                    {@const schoolInfo = isActive ? app.linkedSchool : cAcc.linkedSchool}
                    {@const notifsOn = app.notifPrefsVersion >= 0 && app.isCentralAccountNotificationsEnabled(cAcc.userId, schoolInfo?.id)}
                    <div
                        role="presentation"
                        onclick={() => { if (!isActive && !isSwitching) handleSwitchCentralAccount(cAcc); }}
                        class="w-full rounded-xl p-3.5 ring-1 ring-inset transition-[transform,background-color] active:scale-[0.98] cursor-pointer flex flex-col gap-2.5 {isSwitching ? 'ring-blue-500/60 scale-[0.98] shadow-md' : isActive ? (app.lightMode ? 'bg-white ring-blue-500/35 shadow-sm' : 'bg-[#1a1a20] ring-white/20 shadow-md') : (app.lightMode ? 'bg-white/75 hover:bg-white ring-black/[0.07]' : 'bg-white/[0.03] hover:bg-white/[0.06] ring-white/[0.08]')}"
                    >
                        <div class="flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0 flex-1">
                                <div class="w-10 h-10 rounded-lg flex items-center justify-center font-black text-base shrink-0 ring-1 ring-inset {isActive ? (app.lightMode ? 'bg-blue-500/10 text-blue-600 ring-blue-500/25' : 'bg-white/10 text-white ring-white/20') : (app.lightMode ? 'bg-black/[0.04] text-zinc-500 ring-black/[0.06]' : 'bg-white/5 text-white/40 ring-white/[0.06]')}">
                                    {#if isSwitching}
                                        <svg class="animate-spin text-blue-500" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                                    {:else}
                                        {(cAcc.displayName || cAcc.username || '?').charAt(0).toUpperCase()}
                                    {/if}
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-1.5">
                                        <span class="text-[13.5px] sm:text-[14.5px] font-black truncate leading-tight {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                                            {cAcc.displayName || cAcc.username}
                                        </span>
                                        <span class="text-[10.5px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate">@{cAcc.username}</span>
                                    </div>
                                    <p class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate mt-0.5">
                                        {#if schoolInfo}
                                            {formatSchoolAccountSubtitle(schoolInfo)}
                                        {:else}
                                            Škola zatím nepřipojena
                                        {/if}
                                    </p>
                                </div>
                            </div>

                            {#if isSwitching}
                                <span class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-blue-500/15 text-blue-500 ring-1 ring-inset ring-blue-500/30 shrink-0">
                                    Přepínám...
                                </span>
                            {:else if isActive}
                                <span class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-emerald-500/15 {app.lightMode ? 'text-emerald-700 ring-emerald-500/30' : 'text-emerald-400 ring-emerald-500/30'} ring-1 ring-inset shrink-0">
                                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Aktivní
                                </span>
                            {/if}
                        </div>

                        <div class="flex items-center justify-between gap-2 pt-2 border-t {app.lightMode ? 'border-black/[0.05]' : 'border-white/[0.05]'}">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                {#if isPrimary}
                                    {#if centralList.length > 1}
                                        <button
                                            type="button"
                                            aria-label="Zrušit primární účet"
                                            onclick={(e) => { e.stopPropagation(); app.unsetPrimaryCentralAccount(e); }}
                                            class="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg ring-1 ring-inset transition-transform active:scale-95 {app.lightMode ? 'bg-zinc-900/[0.06] text-zinc-700 ring-zinc-900/12 hover:bg-zinc-900/[0.1]' : 'bg-white/[0.08] text-white/80 ring-white/15 hover:bg-white/[0.12]'}"
                                        >
                                            <span>Primární</span>
                                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" class="opacity-50"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                        </button>
                                    {:else}
                                        <span class="inline-flex items-center text-[11px] font-bold px-2.5 py-1 rounded-lg ring-1 ring-inset cursor-default {app.lightMode ? 'bg-zinc-900/[0.05] text-zinc-600 ring-zinc-900/10' : 'bg-white/[0.06] text-white/65 ring-white/12'}">Primární</span>
                                    {/if}
                                {:else}
                                    <button
                                        aria-label="Nastavit jako primární"
                                        onclick={(e) => { e.stopPropagation(); app.setPrimaryCentralAccount(cAcc.userId, e); }}
                                        class="btn btn-xs btn-secondary"
                                    >
                                        Nastavit jako primární
                                    </button>
                                {/if}

                                <button
                                    type="button"
                                    aria-label={notifsOn ? 'Ztlumit notifikace tohoto účtu na tomto zařízení' : 'Povolit notifikace tohoto účtu na tomto zařízení'}
                                    onclick={(e) => {
                                        e.stopPropagation();
                                        app.toggleCentralAccountNotifications(cAcc.userId, schoolInfo?.id, cAcc.displayName || cAcc.username);
                                    }}
                                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black ring-1 ring-inset transition-transform active:scale-95 {notifsOn
                                        ? (app.lightMode ? 'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25' : 'bg-emerald-500/12 text-emerald-400 ring-emerald-500/25')
                                        : (app.lightMode ? 'bg-amber-500/12 text-amber-700 ring-amber-500/25' : 'bg-amber-500/12 text-amber-400 ring-amber-500/25')}"
                                >
                                    {#if notifsOn}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                                        <span>Notifikace</span>
                                    {:else}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                                        <span>Ztlumeno</span>
                                    {/if}
                                </button>
                            </div>

                            {#if !isActive}
                                <button
                                    aria-label="Odebrat účet ze zařízení"
                                    onclick={(e) => { e.stopPropagation(); app.removeCentralAccount(cAcc.userId, e); }}
                                    class="btn btn-xs btn-ghost hover:text-red-500 hover:bg-red-500/10 shrink-0"
                                >
                                    Odebrat
                                </button>
                            {/if}
                        </div>
                    </div>
                {/each}
            </div>

            <div class="{app.lightMode ? 'bg-white ring-black/[0.07]' : 'bg-white/[0.03] ring-white/[0.08]'} rounded-xl p-3.5 ring-1 ring-inset grid grid-cols-2 gap-2.5">
                <div class="min-w-0">
                    <div class="text-[10.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Škola</div>
                    <div class="text-[12px] font-bold truncate mt-0.5">
                        {#if app.linkedSchool}
                            {app.linkedSchool.provider === 'edupage' ? 'EduPage' : 'Bakaláři'} · {app.linkedSchool.name || app.linkedSchool.username}
                        {:else}
                            Nepřipojeno
                        {/if}
                    </div>
                </div>
                <div class="min-w-0">
                    <div class="text-[10.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Strava.cz</div>
                    <div class="text-[12px] font-bold truncate mt-0.5">
                        {#if app.isStravaLinked}
                            {app.stravaMeta.jmeno || 'Připojeno'}
                        {:else}
                            Nepřipojeno
                        {/if}
                    </div>
                </div>
            </div>

            <div class="flex flex-col gap-2 pt-0.5">
                {#if !app.linkedSchool}
                    <button onclick={() => { app.showAccountSwitcher = false; app.showLinkBakalariModal = true; }} class="btn btn-secondary w-full">
                        Připojit školní účet (Bakaláři / EduPage)
                    </button>
                {/if}
                <button onclick={() => app.addAnotherCentralAccount()} class="btn btn-primary btn-lg w-full">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    <span>Přidat další účet</span>
                </button>
            </div>
            {/if}
        </div>
    </div>
{/if}
