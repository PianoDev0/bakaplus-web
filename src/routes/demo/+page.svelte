<script lang="ts">
    import { onDestroy, onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { haptic } from '$lib/animationEngine';
    import { buildDemoDataset, buildDemoQeroDataset, buildDemoTransitConnections, buildDemoWeekTimetable } from '$lib/demoData';

    import TabPager from '$lib/navigation/TabPager.svelte';
    import Toasts from '$lib/components/Toasts.svelte';
    import Header from '$lib/components/Header.svelte';
    import SubNav from '$lib/components/SubNav.svelte';
    import Modals from '$lib/components/modals/Modals.svelte';

    import DashboardView from '$lib/views/Dashboard.svelte';
    import MarksView from '$lib/views/Marks.svelte';
    import HomeworksView from '$lib/views/Homeworks.svelte';
    import ChatView from '$lib/views/Chat.svelte';
    import MenuView from '$lib/views/Menu.svelte';

    let showDemoPill = $state(true);
    let demoInitialized = $state(false);
    const views = { dashboard: DashboardView, marks: MarksView, homeworks: HomeworksView, chat: ChatView, menu: MenuView };

    const isSwipeBlocked = () =>
        Boolean(
            app.selectedHourIndex !== null ||
                app.selectedMessage ||
                app.selectedMark ||
                app.selectedCertificate ||
                app.showCertificates ||
                app.showNewMessageModal ||
                app.showAccountSwitcher ||
                app.showLinkBakalariModal ||
                app.showTransitModal ||
                app.showTutorialModal ||
                qero.pendingCrop ||
                qero.imagePreview ||
                qero.messageMenu ||
                qero.channelModal ||
                qero.profileContactId ||
                (app.isChatViewOpen && (qero.activeChatId !== null || qero.showProfileModal || qero.showFriendsPanel))
        );

    $effect(() => {
        if (!demoInitialized || typeof document === 'undefined') return;
        const isLight = app.lightMode;
        const isAmoled = !isLight && app.amoledMode;
        const isIps = !isLight && !app.amoledMode;
        document.documentElement.classList.toggle('light-mode', isLight);
        document.documentElement.classList.toggle('amoled-mode', isAmoled);
        document.documentElement.classList.toggle('ips-mode', isIps);
        document.documentElement.style.backgroundColor = isLight ? '#f4f4f5' : isAmoled ? '#000000' : '#141414';
        document.body.classList.toggle('light-mode', isLight);
        document.body.classList.toggle('amoled-mode', isAmoled);
        document.body.classList.toggle('ips-mode', isIps);
    });

    let hasFloatingSubNav = $derived(
        app.pendingTab === 'marks' ||
            app.pendingTab === 'homeworks' ||
            (app.pendingTab === 'menu' && ['komens', 'omluvenky', 'absence'].includes(app.pendingMenuView))
    );

    const savedMethods = new Map<string, (...args: any[]) => any>();
    const savedQeroMethods = new Map<string, (...args: any[]) => any>();
    let demoTimetableReqId = 0;
    let demoTimetableTimer: ReturnType<typeof setTimeout> | null = null;
    let demoReplyTimer: ReturnType<typeof setTimeout> | null = null;

    function overrideAppMethod(name: string, fn: (...args: any[]) => any) {
        const target = app as any;
        if (!savedMethods.has(name) && typeof target[name] === 'function') {
            savedMethods.set(name, target[name].bind(app));
        }
        target[name] = fn;
    }

    function restoreAppMethods() {
        const target = app as any;
        for (const [name, orig] of savedMethods.entries()) {
            target[name] = orig;
        }
        savedMethods.clear();
    }

    function overrideQeroMethod(name: string, fn: (...args: any[]) => any) {
        const target = qero as any;
        if (!savedQeroMethods.has(name) && typeof target[name] === 'function') {
            savedQeroMethods.set(name, target[name].bind(qero));
        }
        target[name] = fn;
    }

    function restoreQeroMethods() {
        const target = qero as any;
        for (const [name, orig] of savedQeroMethods.entries()) {
            target[name] = orig;
        }
        savedQeroMethods.clear();
    }

    onMount(() => {
        const demo = buildDemoDataset();
        let cachedLightMode = false;
        let cachedAmoledMode = true;
        try {
            const savedLight = localStorage.getItem('lightMode');
            cachedLightMode =
                savedLight !== null
                    ? savedLight === 'true'
                    : window.matchMedia('(prefers-color-scheme: light)').matches;
            const savedAmoled = localStorage.getItem('amoledMode');
            cachedAmoledMode = savedAmoled !== null ? savedAmoled === 'true' : true;
        } catch {}

        app.lightMode = cachedLightMode;
        app.amoledMode = cachedAmoledMode;
        app.isUnlocked = true;
        app.isGuest = false;
        app.loading = false;
        app.loadingTimetable = false;
        app.timetableError = false;
        app.serverError = false;
        app.loadingHistory = false;
        app.loadingAbsenceDetails = false;
        app.loadingNoticeboard = false;
        app.loadingStrava = false;
        app.dashboardWidgets = app.normalizeDashboardWidgets(null);
        app.chatEnabled = true;
        app.chatPlacement = 'navbar';

        const demoQero = buildDemoQeroDataset();
        qero.initializing = false;
        qero.authLoading = false;
        qero.authError = '';
        qero.isOffline = false;
        qero.connectionError = false;
        qero.wsState = 'connected';
        qero.wsError = '';
        qero.accountLinked = true;
        qero.token = 'demo-qero-token';
        qero.user = demoQero.user;
        qero.contacts = demoQero.contacts;
        qero.chats = demoQero.chats;
        qero.messagesByChat = demoQero.messagesByChat;
        qero.hasMoreByChat = {};
        qero.incomingRequests = demoQero.incomingRequests;
        qero.outgoingRequests = demoQero.outgoingRequests;
        qero.selectedContactId = demoQero.contacts[0]?.id || null;
        qero.activeChatId = null;
        qero.showProfileModal = false;
        qero.showFriendsPanel = false;

        let demoReplyIdx = 0;
        overrideQeroMethod('init', async () => {});
        overrideQeroMethod('syncStudentUser', async () => {});
        overrideQeroMethod('connectWs', () => { qero.wsState = 'connected'; });
        overrideQeroMethod('reconnectWs', () => { qero.wsState = 'connected'; });
        overrideQeroMethod('refreshAll', async () => { app.addToast('Chat obnoven (demo)', 'info'); });
        overrideQeroMethod('retryConnection', async () => { qero.wsState = 'connected'; });
        overrideQeroMethod('notifyTyping', () => {});
        overrideQeroMethod('loadOlderMessages', async () => {});
        overrideQeroMethod('ensureMessageLoadedForReply', async () => true);
        overrideQeroMethod('openChat', async (chatId: string) => {
            qero.activeChatId = chatId;
            qero.showFriendsPanel = false;
            qero.chats = qero.chats.map((c) => (c.id === chatId ? { ...c, unread: 0 } : c));
        });
        overrideQeroMethod('sendMessage', async (chatId: string, text: string, replyToId?: string | null) => {
            const clean = String(text || '').trim();
            if (!clean) return null;
            const list = qero.messagesByChat[chatId] || [];
            const replyTarget = replyToId ? list.find((m) => m.id === replyToId) : null;
            const msg = {
                id: `demo-msg-${Date.now()}`,
                replyTo: replyTarget
                    ? {
                          id: replyTarget.id,
                          authorId: replyTarget.authorId,
                          text: replyTarget.text,
                          edited: replyTarget.edited,
                          deleted: false
                      }
                    : null,
                authorId: demoQero.user.id,
                text: clean,
                createdAt: new Date().toISOString(),
                edited: false
            };
            qero.messagesByChat = {
                ...qero.messagesByChat,
                [chatId]: [...list, msg]
            };
            const chat = qero.chats.find((c) => c.id === chatId);
            const contact = chat ? qero.contacts.find((c) => c.id === chat.contactId) : null;
            if (contact) {
                if (demoReplyTimer) clearTimeout(demoReplyTimer);
                const replyText = demoQero.autoReplies[demoReplyIdx++ % demoQero.autoReplies.length];
                demoReplyTimer = setTimeout(() => {
                    demoReplyTimer = null;
                    const cur = qero.messagesByChat[chatId] || [];
                    qero.messagesByChat = {
                        ...qero.messagesByChat,
                        [chatId]: [
                            ...cur,
                            {
                                id: `demo-reply-${Date.now()}`,
                                replyTo: null,
                                authorId: contact.userId,
                                text: replyText,
                                createdAt: new Date().toISOString(),
                                edited: false
                            }
                        ]
                    };
                }, 650);
            }
            return msg;
        });
        overrideQeroMethod('editMessage', async (chatId: string, messageId: string, nextText: string) => {
            const clean = String(nextText || '').trim();
            if (!clean) return null;
            const list = qero.messagesByChat[chatId] || [];
            qero.messagesByChat = {
                ...qero.messagesByChat,
                [chatId]: list.map((m) => (m.id === messageId ? { ...m, text: clean, edited: true } : m))
            };
            app.addToast('Zpráva upravena (demo)', 'success');
            return true;
        });
        overrideQeroMethod('deleteMessage', async (chatId: string, messageId: string) => {
            const list = qero.messagesByChat[chatId] || [];
            qero.messagesByChat = {
                ...qero.messagesByChat,
                [chatId]: list.filter((m) => m.id !== messageId)
            };
            app.addToast('Zpráva smazána (demo)', 'info');
            return true;
        });
        overrideQeroMethod('createChat', async (contactId: string, name: string) => {
            const clean = String(name || '').trim() || 'nový-kanál';
            const ch = {
                id: `demo-ch-${Date.now()}`,
                contactId,
                name: clean,
                global: false,
                unread: 0,
                icon: null
            };
            qero.chats = [...qero.chats, ch];
            qero.messagesByChat = { ...qero.messagesByChat, [ch.id]: [] };
            app.addToast(`Kanál #${clean} vytvořen (demo)`, 'success');
            return ch;
        });
        overrideQeroMethod('updateChat', async (chatId: string, payload: any) => {
            qero.chats = qero.chats.map((c) => (c.id === chatId ? { ...c, name: payload?.name || c.name } : c));
            app.addToast('Kanál upraven (demo)', 'success');
            return true;
        });
        overrideQeroMethod('deleteChat', async (chatId: string) => {
            qero.chats = qero.chats.filter((c) => c.id !== chatId);
            if (qero.activeChatId === chatId) qero.activeChatId = null;
            app.addToast('Kanál smazán (demo)', 'info');
            return true;
        });
        overrideQeroMethod('respondFriendRequest', async (requestId: number, accept: boolean) => {
            qero.incomingRequests = qero.incomingRequests.filter((r) => r.id !== requestId);
            app.addToast(accept ? 'Žádost o přátelství přijata (demo)' : 'Žádost odmítnuta (demo)', 'info');
            return true;
        });
        overrideQeroMethod('sendFriendRequest', async () => {
            app.addToast('Žádost o přátelství odeslána (demo)', 'success');
            return true;
        });
        overrideQeroMethod('cancelFriendRequest', async () => {
            app.addToast('Žádost zrušena (demo)', 'info');
            return true;
        });
        overrideQeroMethod('blockContact', async () => {
            app.addToast('V demo režimu nelze blokovat kontakty', 'info');
            return false;
        });
        overrideQeroMethod('unblockContact', async () => false);
        overrideQeroMethod('removeFriend', async () => {
            app.addToast('V demo režimu nelze odebrat přítele', 'info');
            return false;
        });
        overrideQeroMethod('updateProfile', async (payload: any) => {
            if (qero.user) {
                qero.user = {
                    ...qero.user,
                    name: payload?.name || qero.user.name,
                    status: payload?.status || qero.user.status,
                    statusText: payload?.statusText ?? qero.user.statusText
                };
            }
            app.addToast('Profil uložen (demo)', 'success');
            return qero.user;
        });
        overrideQeroMethod('regenerateFriendCode', async () => {
            app.addToast('V demo režimu je kód pevný (TEREZA-3B)', 'info');
            return 'TEREZA-3B';
        });
        overrideQeroMethod('fetchSessions', async () => []);
        overrideQeroMethod('revokeSession', async () => {});
        overrideQeroMethod('revokeOtherSessions', async () => {});
        overrideQeroMethod('deleteAvatar', async () => {});
        overrideQeroMethod('deleteBanner', async () => {});
        overrideQeroMethod('uploadImage', async () => {
            app.addToast('V demo režimu nelze nahrávat obrázky', 'info');
            return '';
        });
        overrideQeroMethod('changePassword', async () => {
            app.addToast('V demo režimu nelze měnit heslo', 'info');
            return false;
        });
        overrideQeroMethod('logout', async () => {
            qero.showProfileModal = false;
            app.addToast('Jsi v ukázkovém režimu (demo)', 'info');
        });

        app.storedAccounts = demo.storedAccounts;
        app.activeAccountId = demo.activeAccountId;
        app.centralUser = demo.centralUser;
        app.centralAccounts = [];
        app.completedTasks = demo.completedTasks;
        app.confirmedMessages = [];
        app.excludedMarks = {};
        app.simulations = {};
        app.customWeights = {};
        app.editMarksMode = {};
        app.teachingHistory = demo.teachingHistory;
        app.noticeboardMessages = demo.noticeboardMessages;
        app.isStravaLinked = true;
        app.stravaSource = 'strava';
        app.edupageCanteenAvailable = false;
        app.showStravaConnectForm = false;
        app.stravaMeta = { cislo: '4821', jmeno: 'Tereza Novotná' };
        app.stravaData = demo.stravaData;
        app.stravaChanges = {};
        app.transitConfig = demo.transitConfig;
        app.transitMode = 'after_school';
        app.transitNowMs = Date.now();
        app.transitContextLabel = 'Ukázkový spoj po škole (13:30 + 25 min oběd)';
        app.transitConnections = demo.initialTransitConnections;
        app.transitIdosUrl = '';
        app.transitError = '';
        app.timetablesCache = demo.timetables;
        app.timetableType = 'actual';
        app.weekOffset = 0;
        app.currentWeekDate = new Date();
        app.data = demo.data;
        const demoRecipients = (demo.data?.messageTypes || [])
            .flatMap((t: any) => t?.RecipientsTypes || [])
            .flatMap((rt: any) => rt?.Recipients || [])
            .filter((r: any, idx: number, arr: any[]) => r?.Code && arr.findIndex((x: any) => x?.Code === r.Code) === idx);
        app.messageTypes = demoRecipients;
        app.setTabImmediate('dashboard', 'main');
        demoInitialized = true;

        overrideAppMethod('saveSettings', () => {});
        overrideAppMethod('syncTimetableWidget', () => {});
        overrideAppMethod('syncHashes', () => {});
        overrideAppMethod('getSessionToken', () => '');
        overrideAppMethod('fetchData', async () => {});
        overrideAppMethod('loadCentralSession', async () => false);
        overrideAppMethod('loadCentralAccounts', () => {});
        overrideAppMethod('checkForUpdates', async () => {});
        overrideAppMethod('checkEmailVerificationStatus', async () => {});
        overrideAppMethod('handleUnauthorizedResponse', async () => {});
        overrideAppMethod('fetchHistory', async () => {});
        overrideAppMethod('fetchNoticeboard', async () => {});
        overrideAppMethod('fetchAbsenceDetails', async () => {});
        overrideAppMethod('fetchMessageTypes', async () => {});
        overrideAppMethod('ensureMessageTypes', async () => {});
        overrideAppMethod('fetchStravaMenu', async () => {});
        overrideAppMethod('fetchEdupageCanteenMenu', async () => {});
        overrideAppMethod('fetchStravaCanteens', async () => {});

        overrideAppMethod('openNewMessage', () => {
            haptic('light');
            app.messageTypes = demoRecipients;
            app.showNewMessageModal = true;
        });

        overrideAppMethod('handleReload', async () => {
            app.isReloading = true;
            app.transitNowMs = Date.now();
            const cfg = app.transitConfig;
            if (cfg.fromStop && cfg.toStop) {
                app.transitConnections = buildDemoTransitConnections(
                    app.transitMode,
                    cfg.fromStop,
                    cfg.toStop,
                    app.transitNowMs
                );
            }
            setTimeout(() => {
                app.isReloading = false;
                app.addToast('Ukázková data obnovena', 'success');
            }, 220);
        });

        overrideAppMethod('logoutCentralAccount', async () => {
            haptic('light');
            app.showAccountSwitcher = false;
            await goto('/download');
        });

        overrideAppMethod('addAnotherCentralAccount', () => {
            haptic('light');
            app.showAccountSwitcher = false;
            app.addToast('V demo režimu nelze přidávat další účty', 'info');
        });

        overrideAppMethod('switchCentralAccount', async () => {
            app.showAccountSwitcher = false;
            app.addToast('V demo režimu je aktivní ukázkový účet', 'info');
        });

        overrideAppMethod('addNewAccount', () => {
            haptic('light');
            app.showAccountSwitcher = false;
            app.addToast('V demo režimu nelze připojit reálnou školu', 'info');
        });

        overrideAppMethod('linkBakalariAccount', async () => ({
            ok: false,
            error: 'V demo režimu nelze připojit reálnou školu.'
        }));

        overrideAppMethod('unlinkSchoolAccount', async () => {
            app.addToast('V demo režimu nelze odpojit školní účet', 'info');
        });

        overrideAppMethod('unlinkBakalariAccount', async () => {
            app.addToast('V demo režimu nelze odpojit školní účet', 'info');
        });

        overrideAppMethod('deleteCentralAccount', async () => ({
            ok: false,
            error: 'V demo režimu nelze smazat účet.'
        }));

        overrideAppMethod('updateCentralProfile', async () => ({
            ok: false,
            error: 'V demo režimu nelze upravovat profil.'
        }));

        overrideAppMethod('verifyEmailCode', async () => ({
            ok: false,
            error: 'V demo režimu nelze ověřovat e-mail.'
        }));

        overrideAppMethod('resendVerificationEmail', async () => ({
            ok: false,
            error: 'V demo režimu nelze odeslat ověřovací e-mail.'
        }));

        overrideAppMethod('clearCache', () => {
            app.addToast('V demo režimu jsou načtena pouze ukázková data', 'info');
        });

        overrideAppMethod('toggleAccountSync', () => {
            app.addToast('V demo režimu je synchronizace vypnutá', 'info');
        });

        overrideAppMethod('switchAccount', async () => {
            app.showAccountSwitcher = false;
            app.addToast('V demo režimu je aktivní ukázkový účet', 'info');
        });

        overrideAppMethod('fetchTimetable', async () => {
            const typeSnapshot = app.timetableType === 'permanent' ? 'permanent' : 'actual';
            const offsetSnapshot = app.weekOffset;
            const cacheKey = typeSnapshot === 'permanent' ? 'permanent' : `actual_${offsetSnapshot}`;
            const cachedWeek = (app.timetablesCache as any)[cacheKey];

            if (demoTimetableTimer) {
                clearTimeout(demoTimetableTimer);
                demoTimetableTimer = null;
            }
            const reqId = ++demoTimetableReqId;
            app.timetableError = false;

            if (cachedWeek) {
                app.loadingTimetable = false;
                if (app.data) {
                    app.data = { ...app.data, timetable: cachedWeek };
                }
                return;
            }

            app.loadingTimetable = true;
            await new Promise<void>((resolve) => {
                demoTimetableTimer = setTimeout(() => {
                    demoTimetableTimer = null;
                    if (reqId !== demoTimetableReqId) {
                        resolve();
                        return;
                    }
                    const generatedWeek = buildDemoWeekTimetable(offsetSnapshot, typeSnapshot);
                    app.timetablesCache = {
                        ...app.timetablesCache,
                        [cacheKey]: generatedWeek
                    };
                    if (app.data) {
                        app.data = { ...app.data, timetable: generatedWeek };
                    }
                    app.loadingTimetable = false;
                    resolve();
                }, 280);
            });
        });

        overrideAppMethod('fetchTransitConnections', async () => {
            const cfg = app.transitConfig;
            if (!cfg.fromStop || !cfg.toStop) {
                app.transitConnections = [];
                return;
            }
            app.transitNowMs = Date.now();
            app.transitLoading = false;
            app.transitError = '';
            app.transitContextLabel =
                app.transitMode === 'morning'
                    ? 'Ranní spoje do školy (ukázka)'
                    : app.transitMode === 'now'
                      ? 'Nejbližší odjezdy nyní (ukázka)'
                      : 'Spoje po škole (ukázka)';
            app.transitConnections = buildDemoTransitConnections(
                app.transitMode,
                cfg.fromStop,
                cfg.toStop,
                app.transitNowMs
            );
        });

        overrideAppMethod('fetchTransitConnectionsAt', async (targetIso: string) => {
            const cfg = app.transitConfig;
            if (!cfg.fromStop || !cfg.toStop) {
                return { ok: false, connections: [], idosUrl: '', error: '' };
            }
            const parsed = new Date(targetIso).getTime();
            const baseMs = isNaN(parsed) ? Date.now() : parsed;
            return {
                ok: true,
                connections: buildDemoTransitConnections(app.transitMode, cfg.fromStop, cfg.toStop, baseMs),
                idosUrl: '',
                error: ''
            };
        });

        overrideAppMethod('saveStravaChanges', async () => {
            if (!app.stravaData?.menu) return false;
            let konto = parseFloat(String(app.stravaData.user?.konto || '0').replace(',', '.')) || 0;
            const nextMenu: Record<string, any[]> = {};
            for (const [k, meals] of Object.entries(app.stravaData.menu as Record<string, any[]>)) {
                nextMenu[k] = meals.map((m: any) => {
                    const nextPocet = app.stravaChanges[m.veta];
                    if (nextPocet === undefined) return m;
                    const price = parseFloat(String(m.cena || '0').replace(',', '.')) || 0;
                    if ((m.pocet || 0) === 0 && nextPocet > 0) konto -= price;
                    if ((m.pocet || 0) > 0 && nextPocet === 0) konto += price;
                    return { ...m, pocet: nextPocet };
                });
            }
            app.stravaData = {
                ...app.stravaData,
                user: { ...app.stravaData.user, konto: konto.toFixed(2).replace('.', ',') },
                menu: nextMenu
            };
            app.stravaChanges = {};
            app.addToast('Objednávka obědů uložena (demo)', 'success');
            return true;
        });

        overrideAppMethod('unlinkStrava', async () => {
            app.addToast('V demo režimu nelze odpojit jídelnu', 'info');
        });

        overrideAppMethod('toggleTask', (taskId: string, skipFeedback = false) => {
            const isDone = app.completedTasksSet.has(taskId);
            const newState = !isDone;
            app.completedTasks = newState
                ? [...app.completedTasks, taskId]
                : app.completedTasks.filter((id) => id !== taskId);
            if (!skipFeedback && typeof (app as any).triggerTaskFeedback === 'function') {
                (app as any).triggerTaskFeedback(newState);
            }
        });

        overrideAppMethod('openMessageDetail', (msg: any) => {
            haptic('light');
            app.selectedMessage = { ...msg, unread: false };
            if (msg?.unread && app.data?.messages) {
                const updatedMessages = app.data.messages.map((m: any) =>
                    m.id === msg.id ? { ...m, unread: false } : m
                );
                const unreadMessages = updatedMessages.filter(
                    (m: any) => m.unread || (m.canConfirm && !m.confirmed && !app.confirmedMessages.includes(m.id))
                ).length;
                app.data = { ...app.data, messages: updatedMessages, unreadMessages };
            }
        });

        overrideAppMethod('confirmMessage', (msg: any) => {
            haptic('confirm');
            app.confirmedMessages = [...app.confirmedMessages, msg.id];
            app.selectedMessage = { ...msg, confirmed: true, canConfirm: false, unread: false };
            if (app.data?.messages) {
                const updatedMessages = app.data.messages.map((m: any) =>
                    m.id === msg.id ? { ...m, confirmed: true, canConfirm: false, unread: false } : m
                );
                const unreadMessages = updatedMessages.filter(
                    (m: any) => m.unread || (m.canConfirm && !m.confirmed && !app.confirmedMessages.includes(m.id))
                ).length;
                app.data = { ...app.data, messages: updatedMessages, unreadMessages };
            }
            app.addToast('Přečtení potvrzeno (demo)', 'success');
        });

        overrideAppMethod('sendMessage', () => {
            if (!app.messageRecipient || !app.messageText?.trim()) {
                app.addToast('Vyber příjemce a napiš zprávu', 'error');
                return;
            }
            const newMsg = {
                id: `demo-sent-${Date.now()}`,
                subject: app.messageSubject || 'Zpráva',
                receiver: app.messageRecipient,
                date: new Date().toISOString(),
                text: `<p>${app.messageText.replace(/</g, '&lt;')}</p>`,
                attachments: []
            };
            if (app.data) {
                app.data = {
                    ...app.data,
                    sentMessages: [newMsg, ...(app.data.sentMessages || [])]
                };
            }
            app.showNewMessageModal = false;
            app.messageText = '';
            app.messageSubject = '';
            app.messageRecipient = '';
            app.addToast('Zpráva odeslána (demo)', 'success');
        });

        overrideAppMethod('sendExcuse', async () => {
            if (!app.excuseReason || !app.excuseReason.trim()) {
                app.addToast('Vyplňte důvod absence', 'error');
                return false;
            }
            const newExcuse = {
                id: `demo-exc-${Date.now()}`,
                subject: 'OMLUVENKA (demo)',
                receiver: app.excuseTeacher?.name || 'Mgr. Pavel Dvořák',
                date: new Date().toISOString(),
                type: 'OMLUVENKA',
                text: `<p>${app.excuseReason.replace(/</g, '&lt;')}</p>`,
                attachments: []
            };
            if (app.data) {
                app.data = {
                    ...app.data,
                    sentMessages: [newExcuse, ...(app.data.sentMessages || [])]
                };
            }
            app.excuseReason = '';
            app.addToast('Omluvenka odeslána (demo)', 'success');
            return true;
        });

        overrideAppMethod('openExternalUrl', (url: string) => {
            if (!url) {
                app.addToast('V demo režimu není externí odkaz dostupný', 'info');
                return;
            }
            window.open(url, '_blank', 'noopener,noreferrer');
        });
    });

    onDestroy(() => {
        if (demoTimetableTimer) {
            clearTimeout(demoTimetableTimer);
            demoTimetableTimer = null;
        }
        if (demoReplyTimer) {
            clearTimeout(demoReplyTimer);
            demoReplyTimer = null;
        }
        demoTimetableReqId++;
        restoreAppMethods();
        restoreQeroMethods();
        qero.token = '';
        qero.user = null;
        qero.contacts = [];
        qero.chats = [];
        qero.messagesByChat = {};
        qero.incomingRequests = [];
        qero.outgoingRequests = [];
        qero.activeChatId = null;
        qero.selectedContactId = null;
        qero.showProfileModal = false;
        qero.showFriendsPanel = false;
        qero.wsState = 'disconnected';
        qero.accountLinked = false;
        app.selectedHourIndex = null;
        app.selectedMessage = null;
        app.selectedMark = null;
        app.selectedCertificate = null;
        app.showTransitModal = false;
        app.showAccountSwitcher = false;
        app.showLinkBakalariModal = false;
        app.showNewMessageModal = false;
        app.showCertificates = false;
        app.showTutorialModal = false;
        app.data = null;
        app.storedAccounts = [];
        app.activeAccountId = '';
        app.centralUser = null;
        app.stravaData = null;
        app.isStravaLinked = false;
        app.transitConnections = [];
        app.teachingHistory = {};
        app.noticeboardMessages = [];
        app.completedTasks = [];
        app.confirmedMessages = [];
        app.messageTypes = [];
    });
</script>

<svelte:head>
    <title>Demo · Student+</title>
    <meta name="description" content="Živé interaktivní demo aplikace Student+ bez přihlášení." />
</svelte:head>

<Toasts />
<Header showLogout />

{#if showDemoPill && !(app.isChatViewOpen && Boolean(qero.activeChat))}
    <div
        data-no-swipe
        role="region"
        aria-label="Stáhnout Student+ APK"
        class="fixed left-3 right-3 sm:left-auto sm:right-6 z-[5550] pointer-events-auto max-w-md sm:max-w-none mx-auto sm:mx-0 rounded-[24px] p-3 sm:p-2.5 sm:pl-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3.5 ring-1 ring-inset transition-[bottom] duration-200 {hasFloatingSubNav
            ? 'bottom-[calc(var(--sab)+9.75rem)] md:bottom-6'
            : 'bottom-[calc(var(--sab)+5.25rem)] md:bottom-6'} {app.lightMode
            ? 'bg-white/96 text-slate-900 ring-slate-900/10 shadow-[0_12px_36px_rgba(15,23,42,0.12)]'
            : 'bg-[#141419]/96 text-white ring-white/15 shadow-[0_16px_42px_rgba(0,0,0,0.65)]'}"
    >
        <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset {app.lightMode
                ? 'bg-sky-500/12 text-sky-600 ring-sky-500/25'
                : 'bg-sky-500/15 text-sky-400 ring-sky-400/30'}">
                <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                    <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                    <path d="M12 18h.01" />
                </svg>
            </div>
            <div class="flex-1 min-w-0 leading-tight">
                <div class="flex items-center gap-1.5">
                    <span class="text-[13px] font-black whitespace-nowrap">Ukázkový režim</span>
                    <span class="px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider shrink-0 whitespace-nowrap {app.lightMode
                        ? 'bg-sky-500/12 text-sky-700'
                        : 'bg-sky-500/15 text-sky-300'}">
                        DEMO
                    </span>
                </div>
                <p class="text-[11px] font-medium mt-0.5 sm:whitespace-nowrap {app.lightMode ? 'text-slate-500' : 'text-white/55'}">
                    Plná verze pro tvou školu v aplikaci
                </p>
            </div>
            <button
                type="button"
                aria-label="Skrýt lištu dema"
                onclick={() => { haptic('tick'); showDemoPill = false; }}
                class="sm:hidden w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 transition-colors {app.lightMode
                    ? 'text-slate-400 hover:bg-slate-900/5 hover:text-slate-700'
                    : 'text-white/45 hover:bg-white/10 hover:text-white'}"
            >
                ×
            </button>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
            <a
                href="/download"
                data-direct-link
                data-native-click
                onclick={() => haptic('tick')}
                class="w-full sm:w-auto px-3.5 py-2 rounded-2xl text-[12px] font-black inline-flex items-center justify-center gap-1.5 ring-1 ring-inset active:scale-95 transition-[transform,background-color] whitespace-nowrap {app.lightMode
                    ? 'bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 ring-sky-500/30'
                    : 'bg-sky-500/18 hover:bg-sky-500/28 text-sky-300 ring-sky-400/35'}"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" x2="12" y1="15" y2="3" />
                </svg>
                <span>Stáhnout APK</span>
            </a>
            <button
                type="button"
                aria-label="Skrýt lištu dema"
                onclick={() => { haptic('tick'); showDemoPill = false; }}
                class="hidden sm:flex w-8 h-8 rounded-full items-center justify-center text-sm font-bold shrink-0 transition-colors {app.lightMode
                    ? 'text-slate-400 hover:bg-slate-900/5 hover:text-slate-700'
                    : 'text-white/45 hover:bg-white/10 hover:text-white'}"
            >
                ×
            </button>
        </div>
    </div>
{/if}

<main
    class="fixed inset-0 w-full h-[100dvh] flex flex-col overflow-hidden overscroll-none bg-[var(--app-bg)] {app.isKeyboardOpen ? '' : 'md:pl-[84px] xl:pl-[216px]'}"
>
    <TabPager {views} {isSwipeBlocked} />
</main>

<SubNav />
<Modals />
