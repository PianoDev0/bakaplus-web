<script lang="ts">
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import type { QeroContact } from '$lib/qero/types';
    import { haptic, waapiFade } from '$lib/animationEngine';
    import { longPress } from '$lib/longPress';
    import { initials, statusColorClass, statusLabel } from './qeroUtils';

    let friendCodeInput = $state('');
    let sendingRequest = $state(false);

    async function handleSendRequest() {
        const code = friendCodeInput.trim();
        if (!code || sendingRequest) return;
        sendingRequest = true;
        try {
            await qero.sendFriendRequest(code);
            friendCodeInput = '';
        } catch (err: any) {
            app.addToast(err?.message || 'Žádost se nepodařilo odeslat.', 'error');
        } finally {
            sendingRequest = false;
        }
    }

    async function handleRespond(id: number, accept: boolean) {
        haptic('light');
        try {
            await qero.respondFriendRequest(id, accept);
        } catch (err: any) {
            app.addToast(err?.message || 'Nepodařilo se zpracovat žádost.', 'error');
        }
    }

    async function handleCancelRequest(id: number) {
        haptic('tick');
        try {
            await qero.cancelFriendRequest(id);
            app.addToast('Žádost zrušena.', 'info');
        } catch (err: any) {
            app.addToast(err?.message || 'Nepodařilo se zrušit žádost.', 'error');
        }
    }

    function openGlobalChatForContact(contact: QeroContact) {
        const globalChat =
            qero.chats.find((c) => c.contactId === contact.id && c.global) ||
            qero.chats.find((c) => c.contactId === contact.id);
        if (!globalChat) {
            app.addToast('Pro tento kontakt není dostupný žádný chat.', 'info');
            return;
        }
        qero.showFriendsPanel = false;
        void qero.openChat(globalChat.id);
    }

    async function toggleBlock(contact: QeroContact) {
        haptic('light');
        try {
            if (contact.blocked) await qero.unblockContact(contact.id);
            else await qero.blockContact(contact.id);
        } catch (err: any) {
            app.addToast(err?.message || 'Změna blokace se nezdařila.', 'error');
        }
    }

    async function handleRemoveFriend(contact: QeroContact) {
        haptic('medium');
        try {
            await qero.removeFriend(contact.id);
        } catch (err: any) {
            app.addToast(err?.message || 'Odebrání přítele se nezdařilo.', 'error');
        }
    }

    function openFriendActionsMenu(contact: QeroContact) {
        const disabled = qero.isContactDisabled(contact);
        const items: ContextMenuItem[] = [
            {
                label: 'Otevřít profil',
                icon: 'profile',
                tone: 'primary',
                onSelect: () => qero.openContactProfile(contact.id)
            }
        ];
        if (!disabled) {
            items.push({
                label: 'Nový kanál',
                icon: 'plus',
                onSelect: () => qero.openCreateChannelModal(contact)
            });
        }
        if (!contact.deleted) {
            items.push({
                label: contact.blocked ? 'Odblokovat' : 'Blokovat',
                icon: 'eye',
                onSelect: () => void toggleBlock(contact)
            });
            if (!contact.removed) {
                items.push({
                    label: 'Odebrat z přátel',
                    icon: 'trash',
                    tone: 'danger',
                    onSelect: () => void handleRemoveFriend(contact)
                });
            }
        }
        app.openContextMenu({
            title: contact.deleted ? 'Smazaný uživatel' : contact.name,
            subtitle: disabled ? qero.contactLockReason(contact) : (contact.statusText || statusLabel(contact.status)),
            items
        });
    }

    async function copyMyCode() {
        const code = qero.user?.friendCode;
        if (!code) return;
        try {
            await navigator.clipboard.writeText(code);
            haptic('light');
            app.addToast(`Kód ${code} zkopírován.`, 'success');
        } catch {}
    }
</script>

<div class="space-y-2.5" in:waapiFade>
    <div class="rounded-2xl p-3 ring-1 ring-inset space-y-2 {app.lightMode ? 'bg-white ring-slate-200/90 shadow-xs' : 'surface-card ring-white/10'}">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-[13.5px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Přidat přítele</h3>
            {#if qero.user?.friendCode}
                <button
                    type="button"
                    onclick={copyMyCode}
                    class="btn btn-xs btn-soft font-mono font-black"
                >
                    Tvůj kód: {qero.user.friendCode}
                </button>
            {/if}
        </div>
        <form onsubmit={(e) => { e.preventDefault(); handleSendRequest(); }} class="flex gap-2">
            <input
                type="text"
                bind:value={friendCodeInput}
                placeholder="Friend kód (např. ABCD-EFGH)"
                class="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-xl text-[13.5px] font-mono uppercase outline-none border {app.lightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500'
                    : 'bg-black/25 border-white/10 text-white focus:border-indigo-500'}"
            />
            <button
                type="submit"
                disabled={sendingRequest || !friendCodeInput.trim()}
                class="btn btn-primary shrink-0 px-4"
            >
                {sendingRequest ? '…' : 'Poslat'}
            </button>
        </form>
    </div>

    {#if qero.incomingRequests.length > 0}
        <div class="rounded-2xl p-3 ring-1 ring-inset space-y-2 {app.lightMode ? 'bg-white ring-slate-200/90' : 'surface-card ring-indigo-500/25'}">
            <h4 class="text-[11.5px] font-black uppercase tracking-wider text-indigo-400">
                Příchozí žádosti ({qero.incomingRequests.length})
            </h4>
            {#each qero.incomingRequests as req (req.id)}
                <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl {app.lightMode ? 'bg-slate-50' : 'bg-white/[0.04]'}">
                    <div class="flex items-center gap-2.5 min-w-0">
                        {#if req.avatar}
                            <img src={req.avatar} alt={req.name} class="w-9 h-9 rounded-xl object-cover shrink-0" />
                        {:else}
                            <div class="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 font-black text-xs flex items-center justify-center shrink-0">
                                {initials(req.name)}
                            </div>
                        {/if}
                        <div class="min-w-0">
                            <p class="text-[13.5px] font-bold truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">{req.name}</p>
                            {#if req.note}
                                <p class="text-[11.5px] truncate {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{req.note}</p>
                            {/if}
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onclick={() => handleRespond(req.id, true)}
                            class="min-h-[36px] px-3 py-1.5 rounded-xl text-[12px] font-black bg-emerald-500 text-white active:scale-95 transition-transform"
                        >
                            Přijmout
                        </button>
                        <button
                            type="button"
                            onclick={() => handleRespond(req.id, false)}
                            class="min-h-[36px] px-3 py-1.5 rounded-xl text-[12px] font-bold active:scale-95 transition-transform {app.lightMode ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-white/75'}"
                        >
                            Odmítnout
                        </button>
                    </div>
                </div>
            {/each}
        </div>
    {/if}

    {#if qero.outgoingRequests.length > 0}
        <div class="rounded-2xl p-3 ring-1 ring-inset space-y-2 {app.lightMode ? 'bg-white ring-slate-200/90' : 'surface-card ring-white/10'}">
            <h4 class="text-[11.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                Odeslané žádosti ({qero.outgoingRequests.length})
            </h4>
            {#each qero.outgoingRequests as req (req.id)}
                <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl {app.lightMode ? 'bg-slate-50' : 'bg-white/[0.04]'}">
                    <div class="min-w-0">
                        <p class="text-[13.5px] font-bold truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">{req.name}</p>
                        {#if req.note}
                            <p class="text-[11.5px] truncate {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{req.note}</p>
                        {/if}
                    </div>
                    <button
                        type="button"
                        onclick={() => handleCancelRequest(req.id)}
                        class="min-h-[36px] px-3 py-1.5 rounded-xl text-[12px] font-bold active:scale-95 transition-transform shrink-0 {app.lightMode ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-white/70'}"
                    >
                        Zrušit
                    </button>
                </div>
            {/each}
        </div>
    {/if}

    <div class="space-y-1.5">
        <h4 class="text-[11.5px] font-black uppercase tracking-wider px-1 {app.lightMode ? 'text-slate-500' : 'text-white/45'}">
            Přátelé ({qero.contacts.length})
        </h4>
        {#each qero.contacts as contact (contact.id)}
            {@const disabled = qero.isContactDisabled(contact)}
            <div
                use:longPress={() => openFriendActionsMenu(contact)}
                class="rounded-2xl p-2.5 ring-1 ring-inset flex items-center justify-between gap-2 {app.lightMode
                    ? 'bg-white ring-slate-200/90'
                    : 'surface-card ring-white/[0.08]'} {disabled ? 'opacity-70' : ''}"
            >
                <button
                    type="button"
                    onclick={() => { haptic('tick'); qero.openContactProfile(contact.id); }}
                    class="flex-1 flex items-center gap-2.5 min-w-0 text-left rounded-xl p-0.5 -m-0.5 active:scale-[0.99] transition-transform"
                >
                    <div class="relative shrink-0">
                        {#if !contact.deleted && contact.avatarUrl}
                            <img src={contact.avatarUrl} alt={contact.name} class="w-10 h-10 rounded-xl object-cover" />
                        {:else}
                            <div class="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-400 font-black text-xs flex items-center justify-center">
                                {contact.deleted ? '×' : initials(contact.name)}
                            </div>
                        {/if}
                        {#if !disabled}
                            <span class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full {statusColorClass(contact.status)} ring-2 {app.lightMode ? 'ring-white' : 'ring-[#141418]'}"></span>
                        {/if}
                    </div>
                    <div class="min-w-0">
                        <p class="text-[14px] font-black truncate leading-tight {app.lightMode ? 'text-slate-900' : 'text-white'}">
                            {contact.deleted ? 'Smazaný uživatel' : contact.name}
                        </p>
                        <p class="text-[11.5px] font-semibold truncate mt-0.5 {app.lightMode ? 'text-slate-500' : 'text-white/55'}">
                            {#if disabled}
                                {qero.contactLockReason(contact)}
                            {:else if contact.statusText}
                                {contact.statusText}
                            {:else}
                                {statusLabel(contact.status)}
                            {/if}
                        </p>
                    </div>
                </button>

                <div class="flex items-center gap-1.5 shrink-0">
                    {#if !disabled}
                        <button
                            type="button"
                            onclick={() => openGlobalChatForContact(contact)}
                            class="min-h-[36px] px-3 py-1.5 rounded-xl text-[12px] font-black bg-indigo-600 text-white active:scale-95 transition-transform"
                        >
                            Chat
                        </button>
                    {/if}
                    <button
                        type="button"
                        aria-label="Další možnosti kontaktu"
                        onclick={() => { haptic('tick'); openFriendActionsMenu(contact); }}
                        class="w-9 h-9 rounded-xl flex items-center justify-center font-black active:scale-95 transition-transform {app.lightMode ? 'bg-slate-100 text-slate-600' : 'bg-white/[0.08] text-white/75'}"
                    >
                        ⋯
                    </button>
                </div>
            </div>
        {:else}
            <div class="text-center py-6 opacity-65">
                <p class="text-[12.5px] font-bold {app.lightMode ? 'text-slate-600' : 'text-white/55'}">
                    Zatím tu nemáš žádné přátele – pošli někomu friend kód výše.
                </p>
            </div>
        {/each}
    </div>
</div>
