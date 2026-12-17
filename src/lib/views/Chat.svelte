<script lang="ts">
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import type { QeroChat, QeroContact } from '$lib/qero/types';
    import { untrack, type Component } from 'svelte';
    import { fly } from 'svelte/transition';
    import { haptic, waapiFade } from '$lib/animationEngine';
    import { longPress } from '$lib/longPress';
    import QeroPoweredBadge from '$lib/components/chat/QeroPoweredBadge.svelte';
    import { initials, isHttpUrl, statusColorClass, statusLabel } from '$lib/components/chat/qeroUtils';

    type ChatSubKey = 'auth' | 'thread' | 'friends';
    const chatSubLoaders: Record<ChatSubKey, () => Promise<{ default: Component<any> }>> = {
        auth: () => import('$lib/components/chat/QeroAuthCard.svelte'),
        thread: () => import('$lib/components/chat/QeroChatThread.svelte'),
        friends: () => import('$lib/components/chat/QeroFriendsPanel.svelte')
    };
    let chatSubs = $state.raw<Partial<Record<ChatSubKey, Component<any>>>>({});
    const chatSubPending = new Set<ChatSubKey>();

    function ensureChatSub(key: ChatSubKey) {
        if (untrack(() => chatSubs[key]) || chatSubPending.has(key)) return;
        chatSubPending.add(key);
        chatSubLoaders[key]()
            .then((mod) => {
                if (mod?.default) chatSubs = { ...chatSubs, [key]: mod.default };
            })
            .catch(() => {})
            .finally(() => {
                chatSubPending.delete(key);
            });
    }

    $effect(() => {
        if (!qero.initializing) {
            if (!qero.isAuthenticated) ensureChatSub('auth');
            else if (qero.showFriendsPanel) ensureChatSub('friends');
            else if (qero.activeChat) ensureChatSub('thread');
        }
    });

    const chatsByContact = $derived.by(() => {
        const map = new Map<string, QeroChat[]>();
        for (const ch of qero.chats) {
            const arr = map.get(ch.contactId) || [];
            arr.push(ch);
            map.set(ch.contactId, arr);
        }
        for (const [k, list] of map.entries()) {
            list.sort((a, b) => {
                if (a.global !== b.global) return a.global ? -1 : 1;
                return a.name.localeCompare(b.name, 'cs');
            });
            map.set(k, list);
        }
        return map;
    });

    const selectedContact = $derived.by(() => {
        if (qero.selectedContactId) {
            const match = qero.contacts.find((c) => c.id === qero.selectedContactId);
            if (match) return match;
        }
        return qero.contacts[0] || null;
    });

    const selectedContactChats = $derived.by(() => {
        if (!selectedContact) return [];
        return chatsByContact.get(selectedContact.id) || [];
    });

    const selectedContactDefaultChat = $derived.by(() => {
        const unread = selectedContactChats.find((c) => (c.unread || 0) > 0);
        return unread || selectedContactChats.find((c) => c.global) || selectedContactChats[0] || null;
    });

    function unreadForContact(contactId: string): number {
        const list = chatsByContact.get(contactId) || [];
        return list.reduce((sum, c) => sum + Math.max(0, Number(c.unread) || 0), 0);
    }

    function pickPerson(contact: QeroContact, openDefaultChat: boolean) {
        haptic('tick');
        qero.showFriendsPanel = false;
        qero.selectContact(contact.id);
        if (openDefaultChat) {
            const list = chatsByContact.get(contact.id) || [];
            const unread = list.find((c) => (c.unread || 0) > 0);
            const target = unread || list.find((c) => c.global) || list[0];
            if (target) {
                void qero.openChat(target.id);
            } else {
                qero.closeChat();
            }
        }
    }

    function openContactContextMenu(contact: QeroContact) {
        const disabled = qero.isContactDisabled(contact);
        const items: ContextMenuItem[] = [
            {
                label: 'Otevřít profil kontaktu',
                icon: 'profile',
                tone: 'primary',
                onSelect: () => qero.openContactProfile(contact.id)
            },
            {
                label: 'Otevřít hlavní chat',
                icon: 'chat',
                onSelect: () => pickPerson(contact, true)
            }
        ];
        if (!disabled) {
            items.push({
                label: 'Nový kanál s přítelem',
                icon: 'plus',
                onSelect: () => qero.openCreateChannelModal(contact)
            });
        }
        app.openContextMenu({
            title: contact.deleted ? 'Smazaný uživatel' : contact.name,
            subtitle: disabled ? qero.contactLockReason(contact) : (contact.statusText || statusLabel(contact.status)),
            items
        });
    }

    function confirmDeleteChannel(ch: QeroChat) {
        app.openContextMenu({
            title: `Smazat kanál #${ch.name}?`,
            subtitle: 'Kanál i jeho zprávy budou trvale odstraněny',
            items: [
                {
                    label: 'Ano, trvale smazat',
                    icon: 'trash',
                    tone: 'danger',
                    onSelect: async () => {
                        try {
                            await qero.deleteChat(ch.id);
                        } catch (err: any) {
                            app.addToast(err?.message || 'Smazání kanálu selhalo.', 'error');
                        }
                    }
                },
                {
                    label: 'Zrušit',
                    onSelect: () => {}
                }
            ]
        });
    }

    function openChannelContextMenu(ch: QeroChat) {
        const items: ContextMenuItem[] = [
            {
                label: 'Otevřít kanál',
                icon: 'chat',
                tone: 'primary',
                onSelect: () => { void qero.openChat(ch.id); }
            },
            {
                label: 'Zkopírovat název kanálu',
                sublabel: `#${ch.name}`,
                icon: 'copy',
                onSelect: () => void app.copyToClipboard(`#${ch.name}`, 'Název kanálu zkopírován')
            }
        ];
        if (!ch.global) {
            items.push({
                label: 'Upravit kanál',
                icon: 'settings',
                onSelect: () => qero.openEditChannelModal(ch)
            });
            items.push({
                label: 'Smazat kanál',
                icon: 'trash',
                tone: 'danger',
                onSelect: () => confirmDeleteChannel(ch)
            });
        }
        app.openContextMenu({
            title: `#${ch.name}`,
            subtitle: ch.global ? 'Hlavní chat' : 'Vedlejší kanál',
            items
        });
    }

    const panelClass = 'bg-[var(--app-surface)] border border-[var(--app-border)]';

    const wsBadgeText = $derived(
        qero.isOffline
            ? 'Offline'
            : qero.wsState === 'connected'
              ? 'Live'
              : qero.wsState === 'reconnecting'
                ? 'Obnovuji…'
                : qero.wsState === 'connecting'
                  ? 'Připojování…'
                  : 'Offline'
    );

    let isTabletUp = $state(false);

    $effect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(min-width: 768px)');
        const sync = () => {
            isTabletUp = mq.matches;
        };
        sync();
        mq.addEventListener('change', sync);
        return () => {
            mq.removeEventListener('change', sync);
        };
    });

    const isThreadActive = $derived(qero.isAuthenticated && Boolean(qero.activeChat));
    const isThreadFullscreen = $derived(isThreadActive && !isTabletUp);
    const isTabletKbActive = $derived(isThreadActive && isTabletUp && app.isKeyboardOpen);
    const isFullBleed = $derived(qero.isAuthenticated && (isTabletUp || isThreadFullscreen));
    let mobileKbStyle = $state('');

    $effect(() => {
        if (!isThreadActive || typeof window === 'undefined') {
            mobileKbStyle = '';
            return;
        }
        const vv = window.visualViewport;
        const syncViewport = () => {
            if (window.scrollY > 0 || document.documentElement.scrollTop > 0 || document.body.scrollTop > 0) {
                window.scrollTo(0, 0);
                document.documentElement.scrollTop = 0;
                document.body.scrollTop = 0;
            }
            if (!vv) {
                mobileKbStyle = '';
                return;
            }
            const layoutH = document.documentElement.clientHeight || window.innerHeight;
            if (layoutH - vv.height > 40 || vv.offsetTop > 1) {
                const top = Math.max(0, Math.round(vv.offsetTop));
                const h = Math.max(220, Math.round(vv.height));
                mobileKbStyle = `position:absolute;left:0;right:0;top:${top}px;height:${h}px;`;
            } else {
                mobileKbStyle = '';
            }
        };
        syncViewport();
        vv?.addEventListener('resize', syncViewport);
        vv?.addEventListener('scroll', syncViewport);
        window.addEventListener('resize', syncViewport);
        return () => {
            vv?.removeEventListener('resize', syncViewport);
            vv?.removeEventListener('scroll', syncViewport);
            window.removeEventListener('resize', syncViewport);
        };
    });
</script>

{#snippet ownProfileHeader(compact: boolean)}
    <div class={compact
        ? 'h-[56px] shrink-0 px-3 border-b border-[var(--app-border)] flex items-center justify-between gap-2'
        : `shrink-0 rounded-2xl p-2.5 flex items-center justify-between gap-2 ${panelClass}`}>
        <button
            type="button"
            onclick={() => { haptic('light'); qero.showProfileModal = true; }}
            class="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
            <div class="relative shrink-0">
                {#if qero.user?.avatarUrl}
                    <img src={qero.user.avatarUrl} alt={qero.user.name} class="{compact ? 'w-8 h-8' : 'w-9 h-9'} rounded-xl object-cover" />
                {:else}
                    <div class="{compact ? 'w-8 h-8' : 'w-9 h-9'} rounded-xl bg-blue-600/20 text-blue-400 font-black text-xs flex items-center justify-center">
                        {initials(qero.user?.name)}
                    </div>
                {/if}
                <span class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full {statusColorClass(qero.user?.status)} ring-2 ring-[var(--app-bar-bg)]"></span>
            </div>
            <div class="min-w-0">
                <div class="flex items-center gap-1.5 min-w-0">
                    <span class="text-[13px] font-black truncate text-[var(--app-text)]">{qero.user?.name}</span>
                    {#if !compact || qero.wsState !== 'connected'}
                        <span class="px-1.5 py-0.5 rounded-md text-[9px] font-black shrink-0 {qero.wsState === 'connected' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}">
                            {wsBadgeText}
                        </span>
                    {/if}
                </div>
                <p class="text-[10.5px] font-semibold truncate text-[var(--app-text-muted)]">
                    {qero.user?.statusText || statusLabel(qero.user?.status)}
                </p>
            </div>
        </button>

        <div class="flex items-center gap-1.5 shrink-0">
            <button
                type="button"
                onclick={() => {
                    haptic('tick');
                    qero.showFriendsPanel = isTabletUp ? !qero.showFriendsPanel : true;
                }}
                class="{compact ? 'min-h-[34px] px-2.5 py-1 text-[11.5px]' : 'min-h-[36px] px-3 py-1.5 text-[12px]'} rounded-xl font-black transition-colors {qero.showFriendsPanel
                    ? 'bg-blue-600 text-white'
                    : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border border-[var(--app-border)]'}"
            >
                Přátelé
                {#if qero.incomingCount > 0}
                    <span class="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">{qero.incomingCount}</span>
                {/if}
            </button>
            <button
                type="button"
                aria-label="Obnovit"
                onclick={() => { haptic('tick'); void qero.refreshAll(); }}
                class="{compact ? 'w-8 h-8' : 'w-9 h-9'} rounded-xl flex items-center justify-center bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-muted)] border border-[var(--app-border)]"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            </button>
        </div>
    </div>
{/snippet}

{#snippet channelsSection(isSidebar: boolean)}
    {#if selectedContact}
        {@const disabled = qero.isContactDisabled(selectedContact)}
        {@const hasBanner = !selectedContact.deleted && Boolean(selectedContact.bannerUrl)}
        {@const showBanner = hasBanner && !(isSidebar && isTabletKbActive)}
        <div class={isSidebar ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : `flex-1 min-h-0 flex flex-col rounded-2xl overflow-hidden ${panelClass}`}>
            {#if showBanner}
                <div class="shrink-0 h-14 relative bg-gradient-to-r from-blue-600/35 via-sky-500/20 to-purple-600/30">
                    <img src={selectedContact.bannerUrl} alt="" class="w-full h-full object-cover" />
                </div>
            {:else if !isSidebar}
                <div class="shrink-0 h-9 relative bg-gradient-to-r from-blue-600/30 via-sky-500/15 to-purple-600/25"></div>
            {/if}

            <div class="shrink-0 relative z-10 px-3 {showBanner || !isSidebar ? 'pt-1.5 pb-2.5' : 'py-2.5'} flex items-end justify-between gap-2 border-b border-[var(--app-border)]">
                <div class="flex items-end gap-2.5 min-w-0">
                    <button
                        type="button"
                        onclick={() => { haptic('light'); qero.openContactProfile(selectedContact.id); }}
                        class="relative shrink-0 {showBanner || !isSidebar ? '-mt-5' : ''} active:scale-95 transition-transform"
                        aria-label="Otevřít profil kontaktu"
                    >
                        {#if !selectedContact.deleted && selectedContact.avatarUrl}
                            <img src={selectedContact.avatarUrl} alt={selectedContact.name} class="{showBanner || !isSidebar ? 'w-11 h-11' : 'w-10 h-10'} rounded-xl object-cover ring-2 ring-[var(--app-bar-bg)]" />
                        {:else}
                            <div class="{showBanner || !isSidebar ? 'w-11 h-11' : 'w-10 h-10'} rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center ring-2 ring-[var(--app-bar-bg)]">
                                {selectedContact.deleted ? '×' : initials(selectedContact.name)}
                            </div>
                        {/if}
                        {#if !disabled}
                            <span class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full {statusColorClass(selectedContact.status)} ring-2 ring-[var(--app-bar-bg)]"></span>
                        {/if}
                    </button>

                    <button
                        type="button"
                        onclick={() => { haptic('light'); qero.openContactProfile(selectedContact.id); }}
                        class="min-w-0 text-left pb-0.5 active:opacity-80"
                    >
                        <h3 class="text-[14px] font-black truncate leading-tight text-[var(--app-text)]">
                            {selectedContact.deleted ? 'Smazaný uživatel' : selectedContact.name}
                        </h3>
                        <p class="text-[11px] font-semibold truncate mt-0.5 text-[var(--app-text-muted)]">
                            {disabled
                                ? qero.contactLockReason(selectedContact)
                                : selectedContact.statusText || `${statusLabel(selectedContact.status)} · profil`}
                        </p>
                    </button>
                </div>

                {#if !disabled}
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); qero.openCreateChannelModal(selectedContact); }}
                        class="min-h-[30px] px-2.5 py-1 rounded-xl text-[11.5px] font-black bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 shrink-0 active:scale-95 transition-transform"
                    >
                        + Kanál
                    </button>
                {/if}
            </div>

            <div class="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain {isSidebar ? 'px-2 py-2 space-y-0.5' : 'px-2.5 py-2 space-y-1.5'}">
                {#each selectedContactChats as ch (ch.id)}
                    {@const isActiveCh = isSidebar && !qero.showFriendsPanel && qero.activeChatId === ch.id}
                    <button
                        type="button"
                        use:longPress={() => openChannelContextMenu(ch)}
                        onclick={() => {
                            haptic('light');
                            qero.showFriendsPanel = false;
                            void qero.openChat(ch.id);
                        }}
                        class="w-full {isSidebar ? 'min-h-[42px] px-2.5 py-1.5' : 'min-h-[46px] px-3 py-2'} rounded-xl flex items-center justify-between gap-2 text-left transition-[transform,background-color] active:scale-[0.985] {isActiveCh
                            ? 'bg-blue-600 text-white'
                            : isSidebar
                              ? 'hover:bg-[var(--app-surface-hover)] text-[var(--app-text)]'
                              : 'bg-[var(--app-surface-sub)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text)]'}"
                    >
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="{isSidebar ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg flex items-center justify-center shrink-0 {isActiveCh
                                ? 'bg-white/20 text-white'
                                : ch.global
                                  ? 'bg-blue-500/15 text-blue-400'
                                  : 'bg-sky-500/15 text-sky-400'}">
                                {#if ch.icon}
                                    {#if isHttpUrl(ch.icon)}
                                        <img src={ch.icon} alt="" class="w-4 h-4 rounded object-cover" />
                                    {:else}
                                        <span class="text-[13.5px]">{ch.icon}</span>
                                    {/if}
                                {:else}
                                    <span class="font-black text-[14px]">#</span>
                                {/if}
                            </div>
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-[13.5px] font-bold truncate">{ch.name}</span>
                                {#if ch.global}
                                    <span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 {isActiveCh
                                        ? 'bg-white/20 text-white'
                                        : app.lightMode
                                          ? 'bg-blue-100/80 text-blue-700'
                                          : 'bg-blue-500/15 text-blue-300'}">
                                        Hlavní
                                    </span>
                                {/if}
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            {#if ch.unread > 0 && !isActiveCh}
                                <span class="min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10.5px] font-black flex items-center justify-center">
                                    {ch.unread}
                                </span>
                            {/if}
                            {#if !isSidebar && !isActiveCh}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="opacity-40"><polyline points="9 18 15 12 9 6"/></svg>
                            {/if}
                        </div>
                    </button>
                {/each}

                <div class="pt-3 pb-1 flex justify-center">
                    <QeroPoweredBadge />
                </div>
            </div>
        </div>
    {:else}
        <div class={isSidebar ? 'flex-1 min-h-0 flex flex-col items-center justify-center p-4 text-center space-y-3' : `flex-1 min-h-0 flex flex-col items-center justify-center rounded-2xl p-5 text-center space-y-3 ${panelClass}`}>
            <p class="text-[13px] font-bold text-[var(--app-text-muted)]">
                Zatím nemáš žádné přátele ani chaty.
            </p>
            <button
                type="button"
                onclick={() => (qero.showFriendsPanel = true)}
                class="min-h-[38px] px-4 py-2 rounded-xl bg-blue-600 text-white text-[12.5px] font-black"
            >
                Přidat přítele přes kód
            </button>
            <div class="pt-2">
                <QeroPoweredBadge />
            </div>
        </div>
    {/if}
{/snippet}

{#snippet peopleDock(integrated: boolean)}
    <div class={integrated
        ? 'shrink-0 border-t border-[var(--app-border)] bg-[var(--app-surface-sub)] px-2 py-1.5'
        : 'shrink-0 pt-1'}>
        <div class={integrated
            ? ''
            : 'w-full max-w-2xl mx-auto rounded-[1.5rem] border border-[var(--app-border)] bg-[var(--app-surface-sub)] px-2 py-1.5'}>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5" data-no-swipe>
                {#each qero.contacts as contact (contact.id)}
                    {@const unread = unreadForContact(contact.id)}
                    {@const isSel = selectedContact?.id === contact.id}
                    {@const disabled = qero.isContactDisabled(contact)}
                    <button
                        type="button"
                        use:longPress={() => openContactContextMenu(contact)}
                        onclick={() => pickPerson(contact, isTabletUp)}
                        class="shrink-0 flex flex-col items-center gap-1 px-2 py-1 rounded-[1.125rem] {integrated ? 'min-w-[54px] max-w-[64px]' : 'min-w-[58px] max-w-[68px]'} transition-[transform,background-color] active:scale-95 {isSel
                            ? 'bg-[var(--app-surface-active)]'
                            : 'opacity-75 hover:opacity-100'}"
                    >
                        <div class="relative">
                            <div class="{integrated ? 'w-9 h-9' : 'w-10 h-10'} rounded-xl overflow-hidden {isSel
                                ? 'ring-2 ring-blue-500'
                                : 'border border-[var(--app-border)]'} {disabled ? 'grayscale' : ''}">
                                {#if !contact.deleted && contact.avatarUrl}
                                    <img src={contact.avatarUrl} alt={contact.name} class="w-full h-full object-cover" />
                                {:else}
                                    <div class="w-full h-full bg-blue-500/15 text-blue-400 font-black text-xs flex items-center justify-center">
                                        {contact.deleted ? '×' : initials(contact.name)}
                                    </div>
                                {/if}
                            </div>
                            {#if !disabled}
                                <span class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full {statusColorClass(contact.status)} ring-2 ring-[var(--app-bar-bg)]"></span>
                            {/if}
                            {#if unread > 0}
                                <span class="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-[var(--app-bar-bg)]">
                                    {unread > 99 ? '99+' : unread}
                                </span>
                            {/if}
                        </div>
                        <span class="text-[10px] leading-none truncate w-full text-center {isSel ? 'text-blue-400 font-black' : 'text-[var(--app-text-muted)] font-bold'}">
                            {contact.deleted ? 'Smazaný' : contact.name}
                        </span>
                    </button>
                {/each}
                <button
                    type="button"
                    onclick={() => { haptic('tick'); qero.showFriendsPanel = true; }}
                    class="shrink-0 flex flex-col items-center gap-1 px-2 py-1 rounded-[1.125rem] min-w-[52px] active:scale-95 transition-transform"
                >
                    <div class="{integrated ? 'w-9 h-9' : 'w-10 h-10'} rounded-xl flex items-center justify-center border border-dashed border-[var(--app-border-strong)] text-sm font-bold text-[var(--app-text-muted)] bg-[var(--app-surface)]">
                        +
                    </div>
                    <span class="text-[10px] leading-none font-bold text-[var(--app-text-subtle)]">Přidat</span>
                </button>
            </div>
        </div>
    </div>
{/snippet}

<div
    style={mobileKbStyle}
    class="col-start-1 row-start-1 w-full h-full flex flex-col {isThreadFullscreen || app.isKeyboardOpen
        ? 'overflow-hidden pb-0'
        : qero.isAuthenticated && isTabletUp
          ? 'overflow-hidden pb-[calc(var(--sab)+4.5rem)] md:pb-0'
          : qero.isAuthenticated
            ? 'overflow-hidden pb-[calc(var(--sab)+5rem)] md:pb-0'
            : 'overflow-y-auto no-scrollbar overscroll-y-contain pb-[calc(var(--sab)+5rem)] md:pb-6'} z-10"
    in:fly={{ x: 30 * app.slideDirection, duration: 350, opacity: 0 }}
    out:fly={{ x: -30 * app.slideDirection, duration: 350, opacity: 0 }}
>
    {#if !isThreadFullscreen}
        {#if isTabletKbActive}
            <div class="w-full shrink-0 bg-[var(--app-bar-bg)]" style="height: env(safe-area-inset-top, 0px);"></div>
        {:else if qero.isAuthenticated && isTabletUp}
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 1px);"></div>
        {:else}
            <div class="w-full shrink-0" style="height: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 52px + 0.65rem);"></div>
        {/if}
    {/if}

    <div class="{isFullBleed ? 'w-full' : 'px-3 w-full max-w-4xl mx-auto'} flex-1 min-h-0 flex flex-col">
        {#if qero.initializing}
            <div class="space-y-3 py-2 {isFullBleed ? 'p-4 max-w-4xl mx-auto w-full' : ''}">
                <div class="h-20 rounded-2xl skeleton bg-[var(--app-surface)]"></div>
                <div class="h-14 rounded-xl skeleton bg-[var(--app-surface)]"></div>
                <div class="h-28 rounded-2xl skeleton bg-[var(--app-surface)]"></div>
            </div>
        {:else if !qero.isAuthenticated && (qero.isOffline || qero.connectionError)}
            <div class="my-auto py-4 px-2 w-full max-w-sm mx-auto" in:waapiFade>
                <div class="rounded-3xl p-6 text-center space-y-4 {panelClass}">
                    <div class="w-14 h-14 mx-auto rounded-2xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400">
                        <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="2" y1="2" x2="22" y2="22" />
                            <path d="M8.5 16.5a5 5 0 0 1 7 0" />
                            <path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
                            <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
                            <path d="M16.85 11.25a10 10 0 0 1 2.22 1.68" />
                            <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
                            <line x1="12" y1="20" x2="12.01" y2="20" />
                        </svg>
                    </div>
                    <div class="space-y-1.5">
                        <h2 class="text-[17px] font-black text-[var(--app-text)]">
                            {qero.isOffline ? 'Chat je offline' : 'Nepodařilo se připojit'}
                        </h2>
                        <p class="text-[13px] font-medium leading-relaxed text-[var(--app-text-muted)]">
                            {qero.isOffline
                                ? 'Pro připojení k chatu a načtení zpráv je potřeba připojení k internetu.'
                                : qero.authError || 'Nepodařilo se navázat spojení s chatem. Zkus to prosím za chvíli znovu.'}
                        </p>
                    </div>
                    <div class="flex flex-col gap-2 pt-1">
                        <button
                            type="button"
                            onclick={() => { haptic('tick'); void qero.retryConnection(); }}
                            class="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-[13.5px] font-black active:scale-[0.98] transition-transform"
                        >
                            Zkusit znovu
                        </button>
                        {#if !qero.isOffline}
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); qero.connectionError = false; qero.authError = ''; }}
                                class="w-full min-h-[40px] px-4 py-2 rounded-2xl bg-[var(--app-surface-hover)] text-[var(--app-text-muted)] text-[12.5px] font-bold active:scale-[0.98] transition-transform"
                            >
                                Přejít na přihlášení
                            </button>
                        {/if}
                    </div>
                </div>
            </div>
        {:else if !qero.isAuthenticated}
            <div class="my-auto py-1 sm:py-5">
                {#if chatSubs.auth}
                    {@const AuthCard = chatSubs.auth}
                    <AuthCard />
                {:else}
                    <div class="h-64 rounded-3xl skeleton bg-[var(--app-surface)] max-w-md mx-auto"></div>
                {/if}
            </div>
        {:else}
            <div class="flex-1 min-h-0 flex flex-col">
                {#if isTabletUp}
                    <div class="flex-1 min-h-0 flex w-full overflow-hidden bg-[var(--app-bg)]" in:waapiFade>
                        <aside class="w-[292px] lg:w-[324px] shrink-0 min-h-0 flex flex-col bg-[var(--app-bar-bg)] border-r border-[var(--app-border)] overflow-hidden">
                            {@render ownProfileHeader(true)}

                            {#if qero.isOffline}
                                <div class="shrink-0 px-3 py-2 text-[11px] font-bold bg-amber-500/15 text-amber-400 border-b border-amber-500/20 flex items-center justify-between gap-2">
                                    <span>Offline režim – chat není připojen</span>
                                    <button
                                        type="button"
                                        onclick={() => { haptic('tick'); void qero.retryConnection(); }}
                                        class="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10.5px] font-black shrink-0"
                                    >
                                        Zkusit znovu
                                    </button>
                                </div>
                            {:else if qero.wsError}
                                <div class="shrink-0 px-3 py-1.5 text-[11px] font-bold bg-amber-500/15 text-amber-400 border-b border-amber-500/20">
                                    Připojení k chatu: {qero.wsError}
                                </div>
                            {/if}

                            {@render channelsSection(true)}
                            {@render peopleDock(true)}
                        </aside>

                        <section class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--app-bg)]">
                            {#if qero.showFriendsPanel}
                                <div class="h-[56px] shrink-0 px-4 border-b border-[var(--app-border)] bg-[var(--app-bar-bg)]/95 flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-2.5">
                                        <button
                                            type="button"
                                            onclick={() => { haptic('tick'); qero.showFriendsPanel = false; }}
                                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-black bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text)]"
                                        >
                                            ← Zpět do chatu
                                        </button>
                                        <span class="text-[14px] font-black text-[var(--app-text)]">Přátelé</span>
                                    </div>
                                    <button
                                        type="button"
                                        onclick={() => { haptic('light'); qero.showProfileModal = true; }}
                                        class="px-3 py-1.5 rounded-xl text-[12px] font-bold bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-muted)]"
                                    >
                                        Můj profil
                                    </button>
                                </div>
                                <div class="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4">
                                    <div class="max-w-2xl mx-auto">
                                        {#if chatSubs.friends}
                                            {@const FriendsPanel = chatSubs.friends}
                                            <FriendsPanel />
                                        {/if}
                                    </div>
                                </div>
                            {:else if qero.activeChat}
                                {#if chatSubs.thread}
                                    {@const Thread = chatSubs.thread}
                                    <Thread />
                                {/if}
                            {:else}
                                <div class="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center gap-3">
                                    {#if selectedContact && selectedContactDefaultChat}
                                        <div class="w-14 h-14 rounded-2xl overflow-hidden bg-blue-600/20 text-blue-400 font-black text-base flex items-center justify-center border border-blue-500/25">
                                            {#if !selectedContact.deleted && selectedContact.avatarUrl}
                                                <img src={selectedContact.avatarUrl} alt={selectedContact.name} class="w-full h-full object-cover" />
                                            {:else}
                                                {selectedContact.deleted ? '×' : initials(selectedContact.name)}
                                            {/if}
                                        </div>
                                        <div class="space-y-1 max-w-sm">
                                            <h3 class="text-[16px] font-black text-[var(--app-text)]">
                                                {selectedContact.deleted ? 'Smazaný uživatel' : selectedContact.name}
                                            </h3>
                                            <p class="text-[12.5px] font-semibold text-[var(--app-text-muted)]">
                                                Vyber kanál vlevo, přepni člověka dole v panelu, nebo rovnou otevři konverzaci.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onclick={() => { haptic('light'); void qero.openChat(selectedContactDefaultChat.id); }}
                                            class="min-h-[42px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[13px] font-black active:scale-95 transition-transform"
                                        >
                                            Otevřít #{selectedContactDefaultChat.name}
                                        </button>
                                    {:else}
                                        <p class="text-[13.5px] font-bold text-[var(--app-text-muted)]">
                                            Vyber přítele v dolní liště panelu nebo přidej nového přes kód.
                                        </p>
                                        <button
                                            type="button"
                                            onclick={() => { haptic('tick'); qero.showFriendsPanel = true; }}
                                            class="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[12.5px] font-black"
                                        >
                                            Správa přátel
                                        </button>
                                    {/if}
                                </div>
                            {/if}
                        </section>
                    </div>
                {:else}
                    {#if qero.showFriendsPanel}
                        <div class="flex items-center justify-between gap-2 pb-2.5 shrink-0">
                            <button
                                type="button"
                                onclick={() => { haptic('tick'); qero.showFriendsPanel = false; }}
                                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-black bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)]"
                            >
                                ← Zpět na lidi
                            </button>
                            <button
                                type="button"
                                onclick={() => { haptic('light'); qero.showProfileModal = true; }}
                                class="px-3 py-1.5 rounded-xl text-[12px] font-bold bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-muted)]"
                            >
                                Můj profil
                            </button>
                        </div>
                        <div class="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
                            {#if chatSubs.friends}
                                {@const FriendsPanel = chatSubs.friends}
                                <FriendsPanel />
                            {/if}
                        </div>
                    {:else if qero.activeChat}
                        {#if chatSubs.thread}
                            {@const Thread = chatSubs.thread}
                            <Thread />
                        {/if}
                    {:else}
                        <div class="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden" in:waapiFade>
                            {@render ownProfileHeader(false)}

                            {#if qero.isOffline}
                                <div class="shrink-0 rounded-xl px-3 py-2 text-[11.5px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25 flex items-center justify-between gap-2">
                                    <span>Offline režim – chat není připojen</span>
                                    <button
                                        type="button"
                                        onclick={() => { haptic('tick'); void qero.retryConnection(); }}
                                        class="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-black shrink-0"
                                    >
                                        Zkusit znovu
                                    </button>
                                </div>
                            {:else if qero.wsError}
                                <div class="shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25">
                                    Připojení k chatu: {qero.wsError}
                                </div>
                            {/if}

                            {@render channelsSection(false)}
                            {@render peopleDock(false)}
                        </div>
                    {/if}
                {/if}
            </div>
        {/if}
    </div>
</div>
