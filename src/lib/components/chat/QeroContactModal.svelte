<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { haptic, waapiFade, waapiFadeOut, waapiSheetIn, waapiSheetOut } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass } from '$lib/modalStyles';
    import { initials, isHttpUrl, parseQeroDate, statusColorClass, statusLabel } from './qeroUtils';

    const contact = $derived(qero.profileContact);
    const locked = $derived(qero.isContactDisabled(contact));
    const contactChats = $derived.by(() => {
        if (!contact) return [];
        return [...qero.chats.filter((c) => c.contactId === contact.id)].sort((a, b) => {
            if (a.global !== b.global) return a.global ? -1 : 1;
            return a.name.localeCompare(b.name, 'cs');
        });
    });

    const memberSinceText = $derived.by(() => {
        if (!contact?.memberSince) return '';
        const d = parseQeroDate(contact.memberSince);
        if (!d) return '';
        return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
    });

    let confirmRemove = $state(false);
    let busy = $state(false);

    $effect(() => {
        qero.profileContactId;
        confirmRemove = false;
        busy = false;
    });

    function close() {
        haptic('light');
        qero.closeContactProfile();
    }

    function openChannel(chatId: string) {
        haptic('light');
        qero.closeContactProfile();
        void qero.openChat(chatId);
    }

    async function handleToggleBlock() {
        if (!contact || busy) return;
        busy = true;
        haptic('light');
        try {
            if (contact.blocked) await qero.unblockContact(contact.id);
            else await qero.blockContact(contact.id);
        } catch (err: any) {
            app.addToast(err?.message || 'Změna blokace se nezdařila.', 'error');
        } finally {
            busy = false;
        }
    }

    async function handleRemoveFriend() {
        if (!contact || busy) return;
        if (!confirmRemove) {
            confirmRemove = true;
            return;
        }
        busy = true;
        haptic('medium');
        try {
            await qero.removeFriend(contact.id);
            confirmRemove = false;
            qero.closeContactProfile();
        } catch (err: any) {
            app.addToast(err?.message || 'Odebrání přítele se nezdařilo.', 'error');
        } finally {
            busy = false;
        }
    }
</script>

{#if contact}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9150]"
        onclick={close}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={close}
            role="dialog"
            aria-modal="true"
            aria-label="Profil uživatele"
            tabindex="-1"
            class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} rounded-t-[28px] sm:rounded-[28px] max-h-[90vh] overflow-y-auto no-scrollbar pb-[calc(var(--sab)+1.25rem)] sm:pb-5"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => { if (e.key === 'Escape') close(); }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="h-20 sm:h-24 relative bg-gradient-to-br from-indigo-600/45 via-sky-500/25 to-purple-600/40">
                <div class="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-11 h-1.5 rounded-full bg-white/45 z-10 pointer-events-none"></div>
                {#if !contact.deleted && contact.bannerUrl}
                    <button
                        type="button"
                        aria-label="Náhled banneru"
                        onclick={() => { haptic('tick'); qero.openImagePreview(contact.bannerUrl, contact.name, 'banner'); }}
                        class="w-full h-full block cursor-zoom-in"
                    >
                        <img src={contact.bannerUrl} alt="Banner" class="w-full h-full object-cover" />
                    </button>
                {/if}
                <button
                    type="button"
                    aria-label="Zavřít profil"
                    onclick={close}
                    class="absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center text-lg font-bold transition-transform active:scale-95"
                >
                    ×
                </button>
            </div>

            <div class="px-4 pt-2 relative z-10 space-y-3">
                <div class="flex items-end gap-3">
                    {#if !contact.deleted && contact.avatarUrl}
                        <button
                            type="button"
                            aria-label="Náhled profilovky"
                            onclick={() => { haptic('tick'); qero.openImagePreview(contact.avatarUrl, contact.name, 'avatar'); }}
                            class="relative inline-block -mt-8 shrink-0 cursor-zoom-in active:scale-95 transition-transform"
                        >
                            <img
                                src={contact.avatarUrl}
                                alt={contact.name}
                                class="w-16 h-16 rounded-2xl object-cover ring-4 {app.lightMode ? 'ring-[#f4f4f5]' : 'ring-[#121216]'}"
                            />
                            {#if !locked}
                                <span
                                    class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full {statusColorClass(contact.status)} ring-2 {app.lightMode ? 'ring-[#f4f4f5]' : 'ring-[#121216]'}"
                                ></span>
                            {/if}
                        </button>
                    {:else}
                        <div class="relative inline-block -mt-8 shrink-0">
                            <div
                                class="w-16 h-16 rounded-2xl bg-indigo-600 text-white font-black text-xl flex items-center justify-center ring-4 {app.lightMode ? 'ring-[#f4f4f5]' : 'ring-[#121216]'}"
                            >
                                {contact.deleted ? '×' : initials(contact.name)}
                            </div>
                            {#if !locked}
                                <span
                                    class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full {statusColorClass(contact.status)} ring-2 {app.lightMode ? 'ring-[#f4f4f5]' : 'ring-[#121216]'}"
                                ></span>
                            {/if}
                        </div>
                    {/if}
                    <div class="min-w-0 pb-0.5">
                        <h2 class="text-lg font-black tracking-tight break-words leading-tight">
                            {contact.deleted ? 'Smazaný uživatel' : contact.name}
                        </h2>
                        <p class="text-[12px] font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                            {locked ? qero.contactLockReason(contact) : statusLabel(contact.status)}
                        </p>
                    </div>
                </div>

                {#if !contact.deleted && contact.badges && contact.badges.length > 0}
                    <div class="flex flex-wrap gap-1.5">
                        {#each contact.badges as badge}
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11.5px] font-bold {app.lightMode ? 'bg-white ring-1 ring-black/10 text-zinc-800' : 'bg-white/[0.08] ring-1 ring-white/10 text-white/90'}">
                                <span>{badge.icon}</span>
                                <span>{badge.title}</span>
                            </span>
                        {/each}
                    </div>
                {/if}

                {#if contact.statusText || memberSinceText}
                    <div class="rounded-2xl p-3.5 space-y-2 {app.lightMode ? 'bg-white ring-1 ring-black/5' : 'bg-white/[0.05] ring-1 ring-white/10'}">
                        {#if contact.statusText && !locked}
                            <div>
                                <span class="block text-[10.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Stavová zpráva</span>
                                <p class="text-[13.5px] font-semibold mt-0.5">{contact.statusText}</p>
                            </div>
                        {/if}
                        {#if memberSinceText}
                            <div>
                                <span class="block text-[10.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Na Qero od</span>
                                <p class="text-[13px] font-semibold mt-0.5">{memberSinceText}</p>
                            </div>
                        {/if}
                    </div>
                {/if}

                {#if contactChats.length > 0 || !locked}
                    <div class="space-y-2">
                        <div class="flex items-center justify-between gap-2 px-1">
                            <span class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-500' : 'text-white/45'}">
                                Kanály s uživatelem ({contactChats.length})
                            </span>
                            {#if !locked}
                                <button
                                    type="button"
                                    onclick={() => { haptic('tick'); qero.openCreateChannelModal(contact); }}
                                    class="btn btn-xs btn-soft"
                                >
                                    + Kanál
                                </button>
                            {/if}
                        </div>
                        <div class="space-y-1.5">
                            {#each contactChats as ch (ch.id)}
                                <div class="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onclick={() => openChannel(ch.id)}
                                        class="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-transform active:scale-[0.985] {app.lightMode
                                            ? 'bg-white ring-1 ring-black/5 text-zinc-900 hover:bg-slate-50'
                                            : 'bg-white/[0.06] ring-1 ring-white/10 text-white hover:bg-white/10'}"
                                    >
                                        <div class="flex items-center gap-2.5 min-w-0">
                                            {#if ch.icon}
                                                {#if isHttpUrl(ch.icon)}
                                                    <img src={ch.icon} alt="" class="w-5 h-5 rounded object-cover shrink-0" />
                                                {:else}
                                                    <span class="text-[15px] shrink-0">{ch.icon}</span>
                                                {/if}
                                            {:else}
                                                <span class="text-[16px] font-black text-indigo-400 shrink-0">#</span>
                                            {/if}
                                            <span class="text-[13.5px] font-bold truncate">{ch.name}</span>
                                        </div>
                                        {#if ch.unread > 0}
                                            <span class="min-w-6 h-6 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                                                {ch.unread}
                                            </span>
                                        {:else}
                                            <span class="text-[12px] font-bold opacity-45 shrink-0">Otevřít →</span>
                                        {/if}
                                    </button>
                                    {#if !ch.global && !locked}
                                        <button
                                            type="button"
                                            aria-label="Upravit kanál"
                                            onclick={() => { haptic('tick'); qero.openEditChannelModal(ch); }}
                                            class="w-11 min-h-[48px] rounded-xl flex items-center justify-center shrink-0 transition-transform active:scale-95 {app.lightMode
                                                ? 'bg-white ring-1 ring-black/5 text-zinc-600 hover:bg-slate-50'
                                                : 'bg-white/[0.06] ring-1 ring-white/10 text-white/75 hover:bg-white/10'}"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                                        </button>
                                    {/if}
                                </div>
                            {/each}
                        </div>
                    </div>
                {/if}

                {#if !contact.deleted}
                    <div class="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                            type="button"
                            disabled={busy}
                            onclick={handleToggleBlock}
                            class="min-h-[46px] px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors {contact.blocked
                                ? 'bg-amber-500 text-zinc-950'
                                : app.lightMode ? 'bg-white ring-1 ring-black/10 text-zinc-800' : 'bg-white/[0.08] text-white/90'}"
                        >
                            {contact.blocked ? 'Odblokovat' : 'Zablokovat'}
                        </button>
                        {#if !contact.removed}
                            <button
                                type="button"
                                disabled={busy}
                                onclick={handleRemoveFriend}
                                class="min-h-[46px] px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors {confirmRemove
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/25'}"
                            >
                                {confirmRemove ? 'Potvrdit odebrání' : 'Odebrat přítele'}
                            </button>
                        {/if}
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}
