<script lang="ts">
    import { onDestroy, tick } from 'svelte';
    import { slide } from 'svelte/transition';
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import type { QeroChat, QeroMessage } from '$lib/qero/types';
    import { haptic, waapiFade, waapiFadeOut } from '$lib/animationEngine';
    import { longPress, armLongPressClickGuard } from '$lib/longPress';
    import QeroFormattedText from './QeroFormattedText.svelte';
    import {
        formatQeroDayKey,
        formatQeroDayLabel,
        formatQeroTime,
        initials,
        isHttpUrl,
        statusColorClass,
        statusLabel
    } from './qeroUtils';

    const chat = $derived(qero.activeChat);
    const contact = $derived(qero.activeContact);
    const contactChats = $derived.by(() => {
        if (!chat) return [];
        return [...qero.chats.filter((c) => c.contactId === chat.contactId)].sort((a, b) => {
            if (a.global !== b.global) return a.global ? -1 : 1;
            return a.name.localeCompare(b.name, 'cs');
        });
    });
    const otherChannelsUnread = $derived(
        chat ? contactChats.filter((c) => c.id !== chat.id).reduce((sum, c) => sum + Math.max(0, Number(c.unread) || 0), 0) : 0
    );

    const messages = $derived(chat ? qero.messagesByChat[chat.id] || [] : []);
    const hasMore = $derived(chat ? Boolean(qero.hasMoreByChat[chat.id]) : false);
    const isLoadingMsgs = $derived(chat ? Boolean(qero.loadingMessagesByChat[chat.id]) : false);
    const isLoadingOlder = $derived(chat ? Boolean(qero.loadingOlderByChat[chat.id]) : false);
    const remoteTyping = $derived(chat ? (qero.typingUsersByChat[chat.id] || []).length > 0 : false);
    const locked = $derived(qero.isContactDisabled(contact));
    const lockReason = $derived(qero.contactLockReason(contact));

    let draft = $state('');
    let replyingTo = $state<QeroMessage | null>(null);
    let editingMsg = $state<QeroMessage | null>(null);

    let longPressTimer: ReturnType<typeof setTimeout> | null = null;
    let suppressNextClick = false;

    let swipeMsgId = $state<string | null>(null);
    let swipeOffsetX = $state(0);
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeAxis = $state<'h' | 'v' | null>(null);
    let swipeThresholdHit = false;
    const SWIPE_THRESHOLD = 48;

    let scrollBoxRef = $state<HTMLElement | null>(null);
    let draftInputRef = $state<HTMLTextAreaElement | null>(null);
    let sendBtnRef = $state<HTMLButtonElement | null>(null);
    let lastOpenedId = $state<string | null>(null);
    let lastNewestMsgId = $state<string | null>(null);
    let initialScrolledChatId = $state<string | null>(null);
    let showScrollBottomBtn = $state(false);
    let unseenWhileScrolledUp = $state(0);
    let showChannelsBar = $state(false);

    let wasNearBottom = true;
    let lastScrollClientHeight = 0;
    let focusScrollTimer: ReturnType<typeof setTimeout> | null = null;
    let prevActiveTab: string | null = null;
    let headerLongPressTimer: ReturnType<typeof setTimeout> | null = null;
    let suppressNextHeaderClick = false;
    let lastHeaderLongPressTs = 0;

    onDestroy(() => {
        if (longPressTimer) clearTimeout(longPressTimer);
        if (focusScrollTimer) clearTimeout(focusScrollTimer);
        if (headerLongPressTimer) clearTimeout(headerLongPressTimer);
    });

    function cancelHeaderLongPress() {
        if (headerLongPressTimer) {
            clearTimeout(headerLongPressTimer);
            headerLongPressTimer = null;
        }
    }

    function toggleChannelsBar() {
        if (!contact || locked) return;
        haptic('tick');
        showChannelsBar = !showChannelsBar;
    }

    function confirmDeleteChannelInThread(ch: QeroChat) {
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
                            showChannelsBar = false;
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
        const isCurrent = ch.id === chat?.id;
        const items: ContextMenuItem[] = [];
        if (!isCurrent) {
            items.push({
                label: 'Otevřít kanál',
                icon: 'chat',
                tone: 'primary',
                onSelect: () => {
                    showChannelsBar = false;
                    void qero.openChat(ch.id);
                }
            });
        }
        if (!ch.global) {
            items.push({
                label: 'Upravit kanál',
                icon: 'settings',
                onSelect: () => {
                    showChannelsBar = false;
                    qero.openEditChannelModal(ch);
                }
            });
        }
        items.push({
            label: 'Zkopírovat název kanálu',
            sublabel: `#${ch.name}`,
            icon: 'copy',
            onSelect: () => void app.copyToClipboard(`#${ch.name}`, 'Název kanálu zkopírován')
        });
        if (!ch.global) {
            items.push({
                label: 'Smazat kanál',
                icon: 'trash',
                tone: 'danger',
                onSelect: () => confirmDeleteChannelInThread(ch)
            });
        }
        app.openContextMenu({
            title: `#${ch.name}`,
            subtitle: ch.global ? 'Hlavní chat' : 'Vedlejší kanál',
            items
        });
    }

    function onHeaderPressStart() {
        if (!contact || locked) return;
        cancelHeaderLongPress();
        suppressNextHeaderClick = false;
        headerLongPressTimer = setTimeout(() => {
            headerLongPressTimer = null;
            suppressNextHeaderClick = true;
            lastHeaderLongPressTs = performance.now();
            haptic('medium');
            showChannelsBar = !showChannelsBar;
        }, 380);
    }

    function onHeaderClick() {
        if (suppressNextHeaderClick) {
            suppressNextHeaderClick = false;
            return;
        }
        if (contact) {
            haptic('light');
            qero.openContactProfile(contact.id);
        }
    }

    function scrollBoxToBottom(smooth: boolean) {
        if (!scrollBoxRef) return;
        scrollBoxRef.scrollTo({
            top: scrollBoxRef.scrollHeight,
            behavior: smooth ? 'smooth' : 'auto'
        });
    }

    function scrollToBottomSettled(smooth: boolean, extraDelayMs = 0) {
        wasNearBottom = true;
        showScrollBottomBtn = false;
        unseenWhileScrolledUp = 0;
        tick().then(() => {
            scrollBoxToBottom(smooth);
            requestAnimationFrame(() => scrollBoxToBottom(smooth));
        });
        if (extraDelayMs > 0) {
            if (focusScrollTimer) clearTimeout(focusScrollTimer);
            focusScrollTimer = setTimeout(() => {
                focusScrollTimer = null;
                scrollBoxToBottom(smooth);
            }, extraDelayMs);
        }
    }

    function jumpToLatestMessage() {
        haptic('tick');
        showScrollBottomBtn = false;
        unseenWhileScrolledUp = 0;
        scrollToBottomSettled(true);
    }

    function handleComposerFocus() {
        if (editingMsg) return;
        scrollToBottomSettled(true, 260);
    }

    $effect(() => {
        const cid = chat?.id || null;
        if (cid !== lastOpenedId) {
            lastOpenedId = cid;
            initialScrolledChatId = null;
            lastNewestMsgId = null;
            wasNearBottom = true;
            lastScrollClientHeight = 0;
            showScrollBottomBtn = false;
            unseenWhileScrolledUp = 0;
            replyingTo = null;
            editingMsg = null;
            qero.closeMessageMenu();
            showChannelsBar = false;
            draft = '';
        }
    });

    $effect(() => {
        const cid = chat?.id || null;
        const newest = messages[messages.length - 1] || null;
        const newestId = newest?.id || null;
        if (!cid || !scrollBoxRef) return;

        if (initialScrolledChatId !== cid) {
            if (isLoadingMsgs) {
                if (messages.length > 0) {
                    scrollToBottomSettled(false);
                }
                return;
            }
            initialScrolledChatId = cid;
            lastNewestMsgId = newestId;
            scrollToBottomSettled(false, 80);
            return;
        }

        if (newestId && newestId !== lastNewestMsgId) {
            lastNewestMsgId = newestId;
            const distanceFromBottom =
                scrollBoxRef.scrollHeight - scrollBoxRef.scrollTop - scrollBoxRef.clientHeight;
            const isOwn = newest.authorId === qero.user?.id;
            if (isOwn || wasNearBottom || distanceFromBottom < 140) {
                scrollToBottomSettled(true);
            } else {
                unseenWhileScrolledUp += 1;
                showScrollBottomBtn = true;
            }
        }
    });

    $effect(() => {
        const tab = app.activeTab;
        const cid = chat?.id || null;
        if (tab === 'chat' && prevActiveTab !== 'chat' && cid && scrollBoxRef) {
            scrollToBottomSettled(false, 80);
        }
        prevActiveTab = tab;
    });

    $effect(() => {
        const cid = chat?.id || null;
        if (!cid || !remoteTyping || !scrollBoxRef) return;
        const distanceFromBottom =
            scrollBoxRef.scrollHeight - scrollBoxRef.scrollTop - scrollBoxRef.clientHeight;
        if (wasNearBottom || distanceFromBottom < 300) {
            tick().then(() => {
                requestAnimationFrame(() => scrollBoxToBottom(true));
            });
        }
    });

    $effect(() => {
        const el = scrollBoxRef;
        if (!el) return;

        let prevHeight = el.clientHeight;
        lastScrollClientHeight = prevHeight;

        const ro = new ResizeObserver(() => {
            const nextHeight = el.clientHeight;
            if (
                prevHeight > 0 &&
                nextHeight < prevHeight &&
                (wasNearBottom || (document.activeElement === draftInputRef && !editingMsg))
            ) {
                scrollBoxToBottom(false);
                wasNearBottom = true;
            }
            prevHeight = nextHeight;
            lastScrollClientHeight = nextHeight;
        });
        ro.observe(el);

        const vv = typeof window !== 'undefined' ? window.visualViewport : null;
        let prevVvHeight = vv?.height ?? 0;
        const onViewportResize = () => {
            if (!vv) return;
            const nextVvHeight = vv.height;
            if (
                nextVvHeight < prevVvHeight &&
                (wasNearBottom || (document.activeElement === draftInputRef && !editingMsg))
            ) {
                requestAnimationFrame(() => scrollBoxToBottom(false));
                wasNearBottom = true;
            }
            prevVvHeight = nextVvHeight;
        };
        vv?.addEventListener('resize', onViewportResize);

        return () => {
            ro.disconnect();
            vv?.removeEventListener('resize', onViewportResize);
        };
    });

    async function handleLoadOlder() {
        if (!chat || !scrollBoxRef) return;
        const prevHeight = scrollBoxRef.scrollHeight;
        const prevTop = scrollBoxRef.scrollTop;
        const added = await qero.loadOlderMessages(chat.id);
        if (added > 0) {
            await tick();
            if (scrollBoxRef) {
                const delta = scrollBoxRef.scrollHeight - prevHeight;
                scrollBoxRef.scrollTop = prevTop + delta;
            }
        }
    }

    function handleThreadScroll() {
        if (!scrollBoxRef) return;
        if (lastScrollClientHeight === 0 || scrollBoxRef.clientHeight >= lastScrollClientHeight) {
            const distanceFromBottom =
                scrollBoxRef.scrollHeight - scrollBoxRef.scrollTop - scrollBoxRef.clientHeight;
            wasNearBottom = distanceFromBottom < 140;
            lastScrollClientHeight = scrollBoxRef.clientHeight;
            if (distanceFromBottom > 180) {
                showScrollBottomBtn = true;
            } else if (distanceFromBottom <= 140) {
                showScrollBottomBtn = false;
                unseenWhileScrolledUp = 0;
            }
        }
        if (!chat || !hasMore || isLoadingMsgs || isLoadingOlder) return;
        if (initialScrolledChatId !== chat.id) return;
        if (scrollBoxRef.scrollTop <= 80) {
            void handleLoadOlder();
        }
    }

    function authorLabel(authorId: string | null): string {
        if (!authorId) return 'Uživatel';
        if (authorId === qero.user?.id) return 'Já';
        if (contact?.deleted) return 'Smazaný uživatel';
        if (contact?.userId === authorId) return contact.name;
        return contact?.name || 'Uživatel';
    }

    function startReply(msg: QeroMessage) {
        if (locked) return;
        haptic('light');
        editingMsg = null;
        replyingTo = msg;
        qero.closeMessageMenu();
        tick().then(() => draftInputRef?.focus({ preventScroll: true }));
    }

    function startEdit(msg: QeroMessage) {
        if (msg.authorId !== qero.user?.id) return;
        haptic('light');
        replyingTo = null;
        editingMsg = msg;
        draft = msg.text;
        qero.closeMessageMenu();
        tick().then(() => draftInputRef?.focus({ preventScroll: true }));
    }

    function cancelComposerMode() {
        replyingTo = null;
        if (editingMsg) {
            editingMsg = null;
            draft = '';
        }
    }

    function openContextMenu(msg: QeroMessage) {
        if (!chat) return;
        haptic('medium');
        try {
            window.getSelection()?.removeAllRanges();
        } catch {}
        qero.openMessageMenu({
            chatId: chat.id,
            msg,
            authorName: authorLabel(msg.authorId),
            locked,
            onReply: startReply,
            onEdit: startEdit
        });
    }

    function cancelLongPress() {
        if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
        }
    }

    function onMsgTouchStart(msg: QeroMessage, e: TouchEvent) {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        swipeStartX = t.clientX;
        swipeStartY = t.clientY;
        swipeAxis = null;
        swipeThresholdHit = false;
        swipeMsgId = msg.id;
        swipeOffsetX = 0;

        cancelLongPress();
        longPressTimer = setTimeout(() => {
            longPressTimer = null;
            suppressNextClick = true;
            armLongPressClickGuard(800);
            swipeMsgId = null;
            swipeOffsetX = 0;
            openContextMenu(msg);
        }, 420);
    }

    function onMsgTouchMove(msg: QeroMessage, e: TouchEvent) {
        if (swipeMsgId !== msg.id || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dx = t.clientX - swipeStartX;
        const dy = t.clientY - swipeStartY;

        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
            cancelLongPress();
        }

        if (!swipeAxis) {
            if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
                swipeAxis = 'v';
                swipeMsgId = null;
                swipeOffsetX = 0;
                return;
            }
            if (dx > 8 && Math.abs(dx) > Math.abs(dy)) {
                swipeAxis = 'h';
            }
        }

        if (swipeAxis === 'h' && !locked) {
            const clamped = Math.max(0, Math.min(72, dx * 0.85));
            swipeOffsetX = clamped;
            if (clamped >= SWIPE_THRESHOLD && !swipeThresholdHit) {
                swipeThresholdHit = true;
                haptic('medium');
            } else if (clamped < SWIPE_THRESHOLD && swipeThresholdHit) {
                swipeThresholdHit = false;
            }
        }
    }

    function onMsgTouchEnd(msg: QeroMessage) {
        cancelLongPress();
        const shouldReply = swipeMsgId === msg.id && swipeAxis === 'h' && swipeOffsetX >= SWIPE_THRESHOLD && !locked;
        swipeMsgId = null;
        swipeOffsetX = 0;
        swipeAxis = null;
        if (shouldReply) {
            suppressNextClick = true;
            startReply(msg);
        }
    }

    function onMsgPointerDown(msg: QeroMessage, e: PointerEvent) {
        if (e.pointerType === 'touch' || e.button !== 0) return;
        cancelLongPress();
        const sx = e.clientX;
        const sy = e.clientY;
        const onMove = (me: PointerEvent) => {
            if (Math.hypot(me.clientX - sx, me.clientY - sy) > 8) {
                cancelLongPress();
                cleanup();
            }
        };
        const cleanup = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', cleanup);
            window.removeEventListener('pointercancel', cleanup);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', () => { cancelLongPress(); cleanup(); }, { once: true });
        window.addEventListener('pointercancel', () => { cancelLongPress(); cleanup(); }, { once: true });
        longPressTimer = setTimeout(() => {
            longPressTimer = null;
            suppressNextClick = true;
            cleanup();
            openContextMenu(msg);
        }, 420);
    }

    async function handleSend() {
        if (!chat || locked || qero.sendingMessage) return;
        const text = draft.trim();
        if (!text) return;

        const wasFocused =
            document.activeElement === draftInputRef ||
            document.activeElement === sendBtnRef;
        const refocusComposer = () => {
            if (!wasFocused || !draftInputRef) return;
            draftInputRef.focus({ preventScroll: true });
        };

        if (editingMsg) {
            const targetId = editingMsg.id;
            refocusComposer();
            const ok = await qero.editMessage(chat.id, targetId, text);
            if (ok) {
                editingMsg = null;
                draft = '';
                await tick();
            }
            refocusComposer();
            return;
        }

        const replyId = replyingTo?.id || null;
        draft = '';
        replyingTo = null;
        refocusComposer();

        const sent = await qero.sendMessage(chat.id, text, replyId);
        if (!sent) {
            draft = text;
            await tick();
            refocusComposer();
        } else {
            await tick();
            scrollBoxToBottom(true);
            refocusComposer();
        }
    }

    async function handleDeleteMessage(msgId: string) {
        if (!chat) return;
        if (!confirmDeleteInMenu) {
            confirmDeleteInMenu = true;
            return;
        }
        confirmDeleteInMenu = false;
        contextMsg = null;
        await qero.deleteMessage(chat.id, msgId);
    }

    async function jumpToQuotedMessage(targetId: string) {
        if (!chat || !targetId) return;
        haptic('tick');
        const found = await qero.ensureMessageLoadedForReply(chat.id, targetId);
        if (!found) {
            app.addToast('Původní zprávu se nepodařilo dohledat.', 'info');
            return;
        }
        await tick();
        const el = document.querySelector(`[data-qero-msg="${targetId}"]`) as HTMLElement | null;
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            qero.highlightedMessageId = targetId;
            setTimeout(() => {
                if (qero.highlightedMessageId === targetId) qero.highlightedMessageId = null;
            }, 1800);
        }
    }

    function handleDraftKeydown(e: KeyboardEvent) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void handleSend();
        }
    }

    function handleDraftInput() {
        if (chat && !editingMsg && !locked) {
            qero.notifyTyping(chat.id);
        }
    }
</script>

{#if chat}
    <div class="flex flex-col flex-1 min-h-0 overflow-hidden bg-[var(--app-bg)]" in:waapiFade>
        <div class="shrink-0 border-b border-[var(--app-border)] bg-[var(--app-bar-bg)]/95 px-3 md:px-4 pt-[max(0.5rem,calc(env(safe-area-inset-top)+0.25rem))] md:pt-0">
            <div class="flex items-center gap-2 h-[56px]">
                <button
                    type="button"
                    aria-label="Zpět na seznam chatů"
                    onclick={() => { haptic('tick'); qero.closeChat(); }}
                    class="w-9 h-9 rounded-xl flex md:hidden items-center justify-center shrink-0 transition-transform active:scale-95 bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border border-[var(--app-border)]"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                        <polyline points="15 18 9 12 15 6" />
                    </svg>
                </button>

                <button
                    type="button"
                    ontouchstart={onHeaderPressStart}
                    ontouchmove={cancelHeaderLongPress}
                    ontouchend={cancelHeaderLongPress}
                    ontouchcancel={cancelHeaderLongPress}
                    oncontextmenu={(e) => {
                        if (!contact || locked) return;
                        e.preventDefault();
                        cancelHeaderLongPress();
                        if (suppressNextHeaderClick || performance.now() - lastHeaderLongPressTs < 700) {
                            return;
                        }
                        toggleChannelsBar();
                    }}
                    onclick={onHeaderClick}
                    class="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-xl py-0.5 transition-opacity active:opacity-80"
                >
                    <div class="relative shrink-0">
                        {#if !contact?.deleted && contact?.avatarUrl}
                            <img src={contact.avatarUrl} alt={contact.name} class="w-9 h-9 rounded-xl object-cover" />
                        {:else}
                            <div class="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/25 flex items-center justify-center font-black text-xs">
                                {contact?.deleted ? '×' : initials(contact?.name || chat.name)}
                            </div>
                        {/if}
                        {#if !locked}
                            <span class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full {statusColorClass(contact?.status)} ring-2 ring-[var(--app-bar-bg)]"></span>
                        {/if}
                    </div>

                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-1.5 min-w-0">
                            <span class="text-[14px] font-black truncate text-[var(--app-text)]">
                                {contact?.deleted ? 'Smazaný uživatel' : contact?.name || chat.name}
                            </span>
                            <span class="text-[12px] font-bold text-[var(--app-text-subtle)]">/</span>
                            <span class="inline-flex items-center gap-1 text-[12.5px] font-extrabold truncate text-blue-400">
                                {#if chat.icon && !isHttpUrl(chat.icon)}
                                    <span>{chat.icon}</span>
                                {:else if !chat.icon}
                                    <span class="opacity-65">#</span>
                                {/if}
                                <span class="truncate">{chat.name}</span>
                            </span>
                        </div>
                        <p class="text-[11px] font-semibold truncate text-[var(--app-text-muted)]">
                            {#if remoteTyping}
                                <span class="text-blue-400 font-bold">píše…</span>
                            {:else if locked}
                                {lockReason}
                            {:else if contact?.statusText}
                                {statusLabel(contact.status)} · {contact.statusText}
                            {:else}
                                {statusLabel(contact?.status)} · profil
                            {/if}
                        </p>
                    </div>
                </button>

                {#if !chat.global}
                    <button
                        type="button"
                        aria-label="Upravit kanál"
                        onclick={() => { haptic('tick'); qero.openEditChannelModal(chat); }}
                        class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-muted)] border border-[var(--app-border)]"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    </button>
                {/if}

                {#if contact && !locked}
                    <button
                        type="button"
                        aria-label={showChannelsBar ? 'Skrýt kanály' : 'Zobrazit kanály'}
                        aria-expanded={showChannelsBar}
                        onclick={toggleChannelsBar}
                        class="relative w-9 h-9 rounded-xl flex md:hidden items-center justify-center shrink-0 transition-colors active:scale-95 {showChannelsBar
                            ? 'bg-blue-600 text-white'
                            : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-muted)] border border-[var(--app-border)]'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" class="transition-transform duration-150 {showChannelsBar ? 'rotate-180' : ''}">
                            <polyline points="6 9 12 15 18 9" />
                        </svg>
                        {#if !showChannelsBar && otherChannelsUnread > 0}
                            <span class="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9.5px] font-black flex items-center justify-center">
                                {otherChannelsUnread > 99 ? '99+' : otherChannelsUnread}
                            </span>
                        {/if}
                    </button>
                {/if}
            </div>

            {#if showChannelsBar && contact && !locked}
                <div transition:slide={{ duration: 160 }} class="md:hidden pt-2 pb-2.5 border-t border-[var(--app-border)] space-y-2">
                    <div class="flex items-center gap-2 overflow-x-auto no-scrollbar" data-no-swipe>
                        {#each contactChats as ch (ch.id)}
                            {@const isCurrent = ch.id === chat.id}
                            <button
                                type="button"
                                use:longPress={() => openChannelContextMenu(ch)}
                                onclick={() => {
                                    if (!isCurrent) {
                                        haptic('tick');
                                        showChannelsBar = false;
                                        void qero.openChat(ch.id);
                                    }
                                }}
                                class="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-bold transition-colors {isCurrent
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-[var(--app-surface)] text-[var(--app-text-muted)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)]'}"
                            >
                                {#if ch.icon}
                                    {#if isHttpUrl(ch.icon)}
                                        <img src={ch.icon} alt="" class="w-4 h-4 rounded object-cover" />
                                    {:else}
                                        <span>{ch.icon}</span>
                                    {/if}
                                {:else}
                                    <span class="opacity-65">#</span>
                                {/if}
                                <span class="max-w-[135px] truncate">{ch.name}</span>
                                {#if !isCurrent && ch.unread > 0}
                                    <span class="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">{ch.unread}</span>
                                {/if}
                            </button>
                        {/each}
                        <button
                            type="button"
                            aria-label="Nový kanál s přítelem"
                            onclick={() => { haptic('tick'); qero.openCreateChannelModal(contact); }}
                            class="shrink-0 min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12.5px] font-bold {app.lightMode
                                ? 'bg-blue-50 text-blue-600'
                                : 'bg-blue-500/15 text-blue-300'}"
                        >
                            + Kanál
                        </button>
                    </div>
                </div>
            {/if}
        </div>

        <div class="relative flex-1 min-h-0 flex flex-col">
            <div
                bind:this={scrollBoxRef}
                onscroll={handleThreadScroll}
                data-no-swipe
                class="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain space-y-2 px-3 sm:px-5 py-3"
            >
            {#if hasMore}
                <div class="flex justify-center py-1">
                    <button
                        type="button"
                        disabled={isLoadingOlder}
                        onclick={handleLoadOlder}
                        class="px-3.5 py-1.5 rounded-full text-[11.5px] font-bold border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-muted)] hover:bg-[var(--app-surface-hover)] transition-colors"
                    >
                        {isLoadingOlder ? 'Načítám starší…' : 'Načíst starší zprávy'}
                    </button>
                </div>
            {/if}

            {#if isLoadingMsgs && messages.length === 0}
                <div class="space-y-2 py-4">
                    {#each Array(4) as _}
                        <div class="h-12 w-3/4 rounded-2xl skeleton {app.lightMode ? 'bg-black/5' : 'bg-white/5'}"></div>
                    {/each}
                </div>
            {:else if messages.length === 0}
                <div class="text-center py-12 opacity-70">
                    <p class="text-[13px] font-bold text-[var(--app-text-muted)]">
                        V kanálu #{chat.name} zatím nejsou žádné zprávy.
                    </p>
                </div>
            {:else}
                {#each messages as msg, i (msg.id)}
                    {@const prevDay = i > 0 ? formatQeroDayKey(messages[i - 1].createdAt) : ''}
                    {@const curDay = formatQeroDayKey(msg.createdAt)}
                    {@const isMine = msg.authorId === qero.user?.id}
                    {@const isHighlighted = qero.highlightedMessageId === msg.id}
                    {@const curSwipeX = swipeMsgId === msg.id ? swipeOffsetX : 0}
                    {@const isContextTarget = qero.messageMenu?.msg.id === msg.id}

                    {#if curDay && curDay !== prevDay}
                        <div class="flex items-center gap-2 py-2">
                            <div class="h-px flex-1 bg-[var(--app-border)]"></div>
                            <span class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-muted)]">
                                {formatQeroDayLabel(msg.createdAt)}
                            </span>
                            <div class="h-px flex-1 bg-[var(--app-border)]"></div>
                        </div>
                    {/if}

                    <div
                        data-qero-msg={msg.id}
                        class="relative flex flex-col {isMine ? 'items-end' : 'items-start'} select-none"
                    >
                        {#if curSwipeX > 4}
                            <div
                                class="absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center pointer-events-none transition-colors {curSwipeX >= SWIPE_THRESHOLD
                                    ? 'bg-blue-600 text-white scale-110'
                                    : app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-white/15 text-white/75'}"
                                style="opacity: {Math.min(1, curSwipeX / SWIPE_THRESHOLD)};"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                            </div>
                        {/if}

                        <div
                            role="button"
                            tabindex="0"
                            ontouchstart={(e) => onMsgTouchStart(msg, e)}
                            ontouchmove={(e) => onMsgTouchMove(msg, e)}
                            ontouchend={() => onMsgTouchEnd(msg)}
                            ontouchcancel={() => onMsgTouchEnd(msg)}
                            onpointerdown={(e) => onMsgPointerDown(msg, e)}
                            oncontextmenu={(e) => {
                                e.preventDefault();
                                cancelLongPress();
                                openContextMenu(msg);
                            }}
                            onclick={() => {
                                if (suppressNextClick) {
                                    suppressNextClick = false;
                                }
                            }}
                            onkeydown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    openContextMenu(msg);
                                }
                            }}
                            style="transform: translate3d({curSwipeX}px, 0, 0); transition: {curSwipeX > 0 ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)'};"
                            class="max-w-[85%] sm:max-w-[74%] text-left rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-snug cursor-pointer {isMine
                                ? 'bg-blue-600 text-white rounded-br-md'
                                : 'bg-[var(--app-surface)] text-[var(--app-text)] border border-[var(--app-border)] rounded-bl-md'} {isHighlighted || isContextTarget ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-400/20' : ''}"
                        >
                            {#if msg.replyTo}
                                <div
                                    role="button"
                                    tabindex="0"
                                    onclick={(e) => {
                                        e.stopPropagation();
                                        if (!msg.replyTo?.deleted && msg.replyTo?.id) {
                                            void jumpToQuotedMessage(msg.replyTo.id);
                                        }
                                    }}
                                    onkeydown={(e) => {
                                        if (e.key === 'Enter' && !msg.replyTo?.deleted && msg.replyTo?.id) {
                                            e.stopPropagation();
                                            void jumpToQuotedMessage(msg.replyTo.id);
                                        }
                                    }}
                                    class="mb-1.5 px-2.5 py-1.5 rounded-xl border-l-2 text-[11.5px] {isMine
                                        ? 'bg-black/25 border-white/65 text-white/90'
                                        : 'bg-[var(--app-surface-sub)] border-blue-500 text-[var(--app-text-muted)]'}"
                                >
                                    {#if msg.replyTo.deleted}
                                        <span class="italic opacity-75">Původní zpráva byla smazána</span>
                                    {:else}
                                        <span class="block text-[10.5px] font-black opacity-85">
                                            {authorLabel(msg.replyTo.authorId)}
                                            {#if msg.replyTo.edited}<span class="font-semibold opacity-70"> · upraveno</span>{/if}
                                        </span>
                                        <span class="line-clamp-2 whitespace-pre-wrap break-words">
                                            <QeroFormattedText text={msg.replyTo.text || ''} {isMine} compact />
                                        </span>
                                    {/if}
                                </div>
                            {/if}

                            <div class="space-y-1">
                                <QeroFormattedText text={msg.text} {isMine} />
                            </div>

                            <div class="flex items-center justify-end gap-1.5 mt-1 text-[10px] font-bold {isMine ? 'text-white/75' : app.lightMode ? 'text-slate-400' : 'text-white/40'}">
                                {#if msg.edited}
                                    <span>upraveno</span>
                                    <span>·</span>
                                {/if}
                                <span>{formatQeroTime(msg.createdAt)}</span>
                            </div>
                        </div>
                    </div>
                {/each}
            {/if}

            {#if remoteTyping}
                <div class="flex items-start" in:waapiFade>
                    <div class="rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-[var(--app-surface)] border border-[var(--app-border)]">
                        <div class="flex items-center gap-1">
                            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce"></span>
                            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:150ms]"></span>
                            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:300ms]"></span>
                        </div>
                    </div>
                </div>
            {/if}
            </div>

            {#if showScrollBottomBtn}
                <button
                    type="button"
                    aria-label="Skočit na nejnovější zprávu"
                    onclick={jumpToLatestMessage}
                    in:waapiFade
                    out:waapiFadeOut
                    class="absolute right-3 bottom-3 z-20 w-10 h-10 rounded-full flex items-center justify-center shadow-md border border-[var(--app-border-strong)] bg-[var(--app-bar-bg)]/95 text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] transition-transform active:scale-90"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <polyline points="19 12 12 19 5 12" />
                    </svg>
                    {#if unseenWhileScrolledUp > 0}
                        <span class="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                            {unseenWhileScrolledUp > 99 ? '99+' : unseenWhileScrolledUp}
                        </span>
                    {/if}
                </button>
            {/if}
        </div>

        {#if locked}
            <div class="shrink-0 border-t border-[var(--app-border)] bg-[var(--app-bar-bg)]/95 px-3 py-3 pb-[max(0.75rem,var(--sab))] md:pb-3 text-center text-[12px] font-bold text-[var(--app-text-muted)]">
                {lockReason}
            </div>
        {:else}
            <div
                data-no-swipe
                class="shrink-0 border-t border-[var(--app-border)] bg-[var(--app-bar-bg)]/95 px-3 md:px-4 pt-2 pb-[max(0.5rem,var(--sab))] md:pb-2 space-y-1.5"
            >
                {#if replyingTo || editingMsg}
                    <div class="rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 bg-blue-500/10 border border-blue-500/30 text-[var(--app-text)]">
                        <div class="min-w-0">
                            <span class="block text-[10.5px] font-black text-blue-400">
                                {editingMsg ? 'Upravuješ zprávu' : `Odpověď pro ${authorLabel(replyingTo?.authorId || null)}`}
                            </span>
                            <p class="text-[11.5px] truncate text-[var(--app-text-muted)]">
                                {(editingMsg || replyingTo)?.text}
                            </p>
                        </div>
                        <button
                            type="button"
                            aria-label="Zrušit"
                            onclick={cancelComposerMode}
                            class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 hover:bg-[var(--app-surface-hover)]"
                        >
                            ×
                        </button>
                    </div>
                {/if}

                <div class="rounded-2xl p-1.5 flex items-end gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] focus-within:border-blue-500/60 transition-colors">
                    <textarea
                        bind:this={draftInputRef}
                        bind:value={draft}
                        onfocus={handleComposerFocus}
                        oninput={handleDraftInput}
                        onkeydown={handleDraftKeydown}
                        rows={1}
                        maxlength={1000}
                        placeholder={editingMsg ? 'Uprav text zprávy…' : `Napiš do #${chat.name}…`}
                        class="flex-1 min-w-0 max-h-28 bg-transparent px-2.5 py-2 text-[15px] font-semibold outline-none resize-none text-[var(--app-text)] placeholder:text-[var(--app-text-subtle)]"
                    ></textarea>
                    <button
                        bind:this={sendBtnRef}
                        type="button"
                        aria-label={editingMsg ? 'Uložit úpravu' : 'Odeslat zprávu'}
                        aria-disabled={!draft.trim() || qero.sendingMessage}
                        onpointerdown={(e) => e.preventDefault()}
                        onmousedown={(e) => e.preventDefault()}
                        onclick={handleSend}
                        class="btn btn-primary btn-icon w-10 h-10 min-h-0 rounded-xl shrink-0 {!draft.trim() || qero.sendingMessage ? 'opacity-35' : ''}"
                    >
                        {#if editingMsg}
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                        {:else}
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                <line x1="22" y1="2" x2="11" y2="13" />
                                <polygon points="22 2 15 22 11 13 2 9 22 2" />
                            </svg>
                        {/if}
                    </button>
                </div>
            </div>
        {/if}
    </div>
{/if}
