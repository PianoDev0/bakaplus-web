<script lang="ts">
    import { onDestroy, onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { app } from '$lib/store.svelte';
    import { haptic } from '$lib/animationEngine';
    import { buildDemoDataset, buildDemoTransitConnections } from '$lib/demoData';

    import Toasts from '$lib/components/Toasts.svelte';
    import Header from '$lib/components/Header.svelte';
    import SubNav from '$lib/components/SubNav.svelte';
    import Modals from '$lib/components/modals/Modals.svelte';

    import DashboardView from '$lib/views/Dashboard.svelte';
    import MarksView from '$lib/views/Marks.svelte';
    import HomeworksView from '$lib/views/Homeworks.svelte';
    import MenuView from '$lib/views/Menu.svelte';

    let mountedTabs = $state<Record<string, boolean>>({ dashboard: true });
    let showDemoPill = $state(true);
    let demoInitialized = $state(false);
    let touchStartX = 0;
    let touchStartY = 0;
    let touchEndX = 0;
    let touchEndY = 0;
    let touchStartTime = 0;
    let swipeAxis: 'none' | 'x' | 'y' = 'none';
    let mainRef: HTMLElement;
    let activeSwipeEl: HTMLElement | null = null;
    let neighborSwipeEl: HTMLElement | null = null;
    let swipeTargetMainIdx = -1;
    let swipeDirection: -1 | 0 | 1 = 0;
    let swipeMode: 'none' | 'main' | 'sub' | 'edge' = 'none';
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    let settlingEls: HTMLElement[] = [];
    let viewRefs: Record<string, HTMLElement | undefined> = {};
    let lastNavAt = 0;

    $effect(() => {
        app.activeTab;
        app.menuView;
        lastNavAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const t = app.activeTab;
        if (t && !mountedTabs[t]) {
            mountedTabs[t] = true;
        }
    });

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

    $effect(() => {
        app.activeTab;
        app.menuView;
        app.isScrolledDown = false;
    });

    let getTabClass = $derived((tabName: string) => {
        if (app.activeTab === tabName) {
            return 'view-active';
        }
        const activeIdx = app.tabOrder.indexOf(app.activeTab);
        const tabIdx = app.tabOrder.indexOf(tabName);
        return tabIdx < activeIdx ? 'view-inactive-left' : 'view-inactive-right';
    });

    let hasFloatingSubNav = $derived(
        app.activeTab === 'marks' ||
            app.activeTab === 'homeworks' ||
            (app.activeTab === 'menu' && ['komens', 'omluvenky', 'absence'].includes(app.menuView))
    );

    function clearSwipeInline(el: HTMLElement | null) {
        if (!el) return;
        el.classList.remove('is-swiping', 'is-settling');
        el.style.removeProperty('transform');
        el.style.removeProperty('opacity');
        el.style.removeProperty('z-index');
    }

    function clearSettle() {
        if (settleTimer) {
            clearTimeout(settleTimer);
            settleTimer = null;
        }
        for (let i = 0; i < settlingEls.length; i++) {
            clearSwipeInline(settlingEls[i]);
        }
        settlingEls = [];
    }

    function resetSwipe() {
        touchStartX = 0;
        touchStartY = 0;
        touchEndX = 0;
        touchEndY = 0;
        touchStartTime = 0;
        swipeAxis = 'none';
        swipeDirection = 0;
        swipeMode = 'none';
        swipeTargetMainIdx = -1;
        clearSwipeInline(activeSwipeEl);
        activeSwipeEl = null;
        clearSwipeInline(neighborSwipeEl);
        neighborSwipeEl = null;
    }

    function resolveSwipeTarget(goNext: boolean): { mode: 'main'; targetIdx: number; targetTab: string } | { mode: 'sub' | 'edge' } {
        const currentIndex = app.tabOrder.indexOf(app.activeTab);
        const isDeepMenu = app.activeTab === 'menu' && app.menuView !== 'main';
        const currentSubTabs = app.getCurrentSubTabs();
        const activeSubTab = app.getActiveSubTab();

        if (currentSubTabs && activeSubTab) {
            const subIndex = currentSubTabs.indexOf(activeSubTab);
            if (goNext && subIndex < currentSubTabs.length - 1) return { mode: 'sub' };
            if (!goNext && subIndex > 0) return { mode: 'sub' };
        }

        if (!isDeepMenu) {
            const nextIdx = currentIndex + (goNext ? 1 : -1);
            if (nextIdx >= 0 && nextIdx < app.tabOrder.length) {
                return { mode: 'main', targetIdx: nextIdx, targetTab: app.tabOrder[nextIdx] };
            }
        }
        return { mode: 'edge' };
    }

    function handleTouchStart(e: TouchEvent) {
        clearSettle();
        if (e.touches.length !== 1) {
            resetSwipe();
            return;
        }
        const x = e.touches[0].clientX;
        const y = e.touches[0].clientY;
        if (typeof window !== 'undefined') {
            if (x < 32 || x > window.innerWidth - 32 || y > window.innerHeight - 36 || y < 28) {
                resetSwipe();
                return;
            }
        }

        if (
            app.contextMenu ||
            app.selectedHourIndex !== null ||
            app.selectedMessage ||
            app.selectedMark ||
            app.selectedCertificate ||
            app.showCertificates ||
            app.showNewMessageModal ||
            app.showAccountSwitcher ||
            app.showLinkBakalariModal ||
            app.showTransitModal ||
            app.showTutorialModal
        ) {
            resetSwipe();
            return;
        }

        const isDeepMenuNoSubtabs = app.activeTab === 'menu' && !['main', 'komens', 'omluvenky', 'absence'].includes(app.menuView);
        if (isDeepMenuNoSubtabs) {
            resetSwipe();
            return;
        }

        const target = e.target as HTMLElement;
        const noSwipe = target.closest('#timetable-wrapper, #timetable-capture-area, .overflow-x-auto, .overflow-x-scroll, table, [data-no-swipe], .no-swipe, input, textarea, select, nav, [data-subnav-btn]');
        if (noSwipe) {
            resetSwipe();
            return;
        }

        touchStartX = x;
        touchStartY = y;
        touchEndX = x;
        touchEndY = y;
        touchStartTime = performance.now();
        swipeAxis = 'none';
        swipeDirection = 0;
        swipeMode = 'none';
        swipeTargetMainIdx = -1;
    }

    function handleTouchMove(e: TouchEvent) {
        if (!touchStartX || e.touches.length !== 1) {
            if (touchStartX) resetSwipe();
            return;
        }
        const x = e.touches[0].clientX;
        const y = e.touches[0].clientY;
        const dy = y - touchStartY;
        const dx = x - touchStartX;

        if (swipeAxis === 'none' && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
            if (Math.abs(dy) > Math.abs(dx) * 1.15) {
                resetSwipe();
                return;
            }
            swipeAxis = 'x';
            const el = viewRefs[app.activeTab] || null;
            if (el) {
                activeSwipeEl = el;
                el.classList.add('is-swiping');
            }
        }
        if (swipeAxis === 'x' && activeSwipeEl) {
            if (e.cancelable) e.preventDefault();
            const goNext = dx < 0;
            const dir: -1 | 1 = goNext ? 1 : -1;

            if (dir !== swipeDirection) {
                clearSwipeInline(neighborSwipeEl);
                neighborSwipeEl = null;
                swipeDirection = dir;
                const resolved = resolveSwipeTarget(goNext);
                swipeMode = resolved.mode;
                if (resolved.mode === 'main') {
                    swipeTargetMainIdx = resolved.targetIdx;
                    const neighbor = viewRefs[resolved.targetTab] || null;
                    if (neighbor) {
                        neighborSwipeEl = neighbor;
                        neighbor.classList.add('is-swiping');
                        neighbor.style.zIndex = '12';
                    }
                } else {
                    swipeTargetMainIdx = -1;
                }
            }

            if (swipeMode === 'main' && neighborSwipeEl) {
                const w = (typeof window !== 'undefined' ? window.innerWidth : 360) || 360;
                const clampedDx = goNext ? Math.max(-w, Math.min(0, dx)) : Math.min(w, Math.max(0, dx));
                const progress = Math.min(1, Math.abs(clampedDx) / w);
                const neighborX = goNext ? w + clampedDx : -w + clampedDx;

                activeSwipeEl.style.transform = `translate3d(${clampedDx.toFixed(1)}px, 0, 0)`;
                activeSwipeEl.style.opacity = `${(1 - progress * 0.25).toFixed(3)}`;
                neighborSwipeEl.style.transform = `translate3d(${neighborX.toFixed(1)}px, 0, 0)`;
                neighborSwipeEl.style.opacity = `${(0.72 + progress * 0.28).toFixed(3)}`;
            } else if (swipeMode === 'sub') {
                const px = Math.max(-56, Math.min(56, dx * 0.34));
                activeSwipeEl.style.transform = `translate3d(${px.toFixed(1)}px, 0, 0)`;
                activeSwipeEl.style.opacity = `${(1 - Math.abs(px) / 260).toFixed(3)}`;
            } else {
                const px = Math.max(-22, Math.min(22, dx * 0.14));
                activeSwipeEl.style.transform = `translate3d(${px.toFixed(1)}px, 0, 0)`;
            }
        }
        touchEndX = x;
        touchEndY = y;
    }

    function setSubTab(tab: string) {
        if (app.activeTab === 'marks') app.switchSubTab('marks', tab);
        else if (app.activeTab === 'homeworks') app.switchSubTab('homeworks', tab);
        else if (app.activeTab === 'menu' && app.menuView === 'komens') app.switchSubTab('komens', tab);
        else if (app.activeTab === 'menu' && app.menuView === 'omluvenky') app.switchSubTab('omluvenky', tab);
        else if (app.activeTab === 'menu' && app.menuView === 'absence') app.switchSubTab('absence', tab);
    }

    function switchMainSpatial(targetIndex: number, fromLeftEdge: boolean) {
        const targetTab = app.tabOrder[targetIndex];
        if (targetTab === 'marks') {
            app.marksTab = fromLeftEdge ? 'subjects' : 'certificates';
        } else if (targetTab === 'homeworks') {
            app.homeworksTab = fromLeftEdge ? 'all' : 'history';
        }
        app.switchTab(targetTab);
    }

    function handleTouchEnd() {
        if (!touchStartX || swipeAxis !== 'x') {
            resetSwipe();
            return;
        }

        const w = (typeof window !== 'undefined' ? window.innerWidth : 360) || 360;
        const dx = touchEndX - touchStartX;
        const dy = touchEndY - touchStartY;
        const dt = Math.max(16, performance.now() - touchStartTime);
        const velocity = Math.abs(dx) / dt;
        const validAxis = Math.abs(dy) < Math.abs(dx) * 0.95;

        const outEl = activeSwipeEl;
        const inEl = neighborSwipeEl;
        const mode = swipeMode;
        const goNext = swipeDirection === 1;
        const targetIdx = swipeTargetMainIdx;

        touchStartX = 0;
        touchStartY = 0;
        touchEndX = 0;
        touchEndY = 0;
        touchStartTime = 0;
        swipeAxis = 'none';
        swipeDirection = 0;
        swipeMode = 'none';
        swipeTargetMainIdx = -1;
        activeSwipeEl = null;
        neighborSwipeEl = null;

        if (mode === 'main' && outEl && inEl && targetIdx !== -1) {
            const committed =
                validAxis &&
                ((Math.abs(dx) > w * 0.22) || (dt <= 450 && Math.abs(dx) > 36 && velocity > 0.36));

            outEl.classList.remove('is-swiping');
            inEl.classList.remove('is-swiping');
            void outEl.offsetWidth;
            outEl.classList.add('is-settling');
            inEl.classList.add('is-settling');
            settlingEls = [outEl, inEl];

            if (committed) {
                outEl.style.transform = `translate3d(${(goNext ? -w : w).toFixed(1)}px, 0, 0)`;
                outEl.style.opacity = '0';
                inEl.style.transform = 'translate3d(0, 0, 0)';
                inEl.style.opacity = '1';
                switchMainSpatial(targetIdx, goNext);
                settleTimer = setTimeout(clearSettle, 230);
            } else {
                outEl.style.transform = 'translate3d(0, 0, 0)';
                outEl.style.opacity = '1';
                inEl.style.transform = `translate3d(${(goNext ? w : -w).toFixed(1)}px, 0, 0)`;
                inEl.style.opacity = '0';
                settleTimer = setTimeout(clearSettle, 220);
            }
            return;
        }

        if (mode === 'sub' && validAxis) {
            const threshold = Math.max(46, w * 0.13);
            const committed = (Math.abs(dx) > threshold) || (dt <= 450 && Math.abs(dx) > 32 && velocity > 0.35);
            const currentSubTabs = app.getCurrentSubTabs();
            const activeSubTab = app.getActiveSubTab();
            if (committed && currentSubTabs && activeSubTab) {
                const subIndex = currentSubTabs.indexOf(activeSubTab);
                if (goNext && subIndex < currentSubTabs.length - 1) {
                    app.slideDirection = 1;
                    setSubTab(currentSubTabs[subIndex + 1]);
                } else if (!goNext && subIndex > 0) {
                    app.slideDirection = -1;
                    setSubTab(currentSubTabs[subIndex - 1]);
                }
            }
        }

        if (outEl) {
            outEl.classList.remove('is-swiping');
            void outEl.offsetWidth;
            outEl.classList.add('is-settling');
            settlingEls = [outEl];
            outEl.style.transform = 'translate3d(0, 0, 0)';
            outEl.style.opacity = '1';
            settleTimer = setTimeout(clearSettle, 200);
        }
    }

    const savedMethods = new Map<string, (...args: any[]) => any>();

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

    onMount(() => {
        if (mainRef) {
            mainRef.addEventListener('touchstart', handleTouchStart, { passive: true });
            mainRef.addEventListener('touchmove', handleTouchMove, { passive: false });
            mainRef.addEventListener('touchend', handleTouchEnd, { passive: true });
            mainRef.addEventListener('touchcancel', resetSwipe, { passive: true });
        }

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
        app.chatEnabled = false;
        app.chatPlacement = 'hidden';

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
        app.activeTab = 'dashboard';
        app.menuView = 'main';
        demoInitialized = true;

        overrideAppMethod('saveSettings', () => {});
        overrideAppMethod('syncTimetableWidget', () => {});
        overrideAppMethod('syncHashes', () => {});
        overrideAppMethod('getSessionToken', () => '');
        overrideAppMethod('fetchData', async () => {});
        overrideAppMethod('loadCentralSession', async () => false);
        overrideAppMethod('loadCentralAccounts', () => {});
        overrideAppMethod('checkAppUpdate', async () => {});
        overrideAppMethod('checkEmailVerificationStatus', async () => {});
        overrideAppMethod('fetchHistory', async () => {});
        overrideAppMethod('fetchNoticeboard', async () => {});
        overrideAppMethod('fetchAbsenceDetails', async () => {});
        overrideAppMethod('fetchMessageTypes', async () => {});
        overrideAppMethod('ensureMessageTypes', async () => {});
        overrideAppMethod('fetchStravaMenu', async () => {});
        overrideAppMethod('fetchEdupageCanteenMenu', async () => {});
        overrideAppMethod('fetchStravaCanteens', async () => {});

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
            void goto('/download');
        });

        overrideAppMethod('switchAccount', async () => {
            app.showAccountSwitcher = false;
            app.addToast('V demo režimu je aktivní ukázkový účet', 'info');
        });

        overrideAppMethod('fetchTimetable', async () => {
            const cacheKey = app.timetableType === 'permanent' ? 'permanent' : `actual_${app.weekOffset}`;
            const weekData = (app.timetablesCache as any)[cacheKey] || (app.timetablesCache as any).actual_0;
            app.timetableError = false;
            app.loadingTimetable = false;
            if (app.data && weekData) {
                app.data = { ...app.data, timetable: weekData };
            }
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

        const mountedTimer = setTimeout(() => {
            mountedTabs = { dashboard: true, marks: true, homeworks: true, menu: true };
        }, 120);

        return () => {
            clearTimeout(mountedTimer);
            if (mainRef) {
                mainRef.removeEventListener('touchstart', handleTouchStart);
                mainRef.removeEventListener('touchmove', handleTouchMove);
                mainRef.removeEventListener('touchend', handleTouchEnd);
                mainRef.removeEventListener('touchcancel', resetSwipe);
            }
            clearSettle();
        };
    });

    onDestroy(() => {
        restoreAppMethods();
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
    });
</script>

<svelte:head>
    <title>Demo · Student+</title>
    <meta name="description" content="Živé interaktivní demo aplikace Student+ bez přihlášení." />
</svelte:head>

<style>
    .view-container {
        contain: strict;
        will-change: transform, opacity;
        backface-visibility: hidden;
        transition:
            opacity 0.16s cubic-bezier(0.22, 1, 0.36, 1),
            transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .view-container.is-swiping {
        will-change: transform, opacity;
        transition: none !important;
    }
    .view-container.is-settling {
        transition:
            transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.20s cubic-bezier(0.22, 1, 0.36, 1) !important;
    }
    .view-active {
        opacity: 1;
        transform: translate3d(0, 0, 0);
        pointer-events: auto;
        z-index: 10;
    }
    .view-inactive-left {
        opacity: 0;
        transform: translate3d(-18px, 0, 0);
        pointer-events: none;
        z-index: 0;
    }
    .view-inactive-right {
        opacity: 0;
        transform: translate3d(18px, 0, 0);
        pointer-events: none;
        z-index: 0;
    }
</style>

<Toasts />
<Header />

{#if showDemoPill}
    <div
        data-no-swipe
        role="region"
        aria-label="Stáhnout Student+ APK"
        class="fixed left-3 right-3 sm:left-auto sm:right-6 z-[5550] pointer-events-auto max-w-md sm:max-w-none mx-auto sm:mx-0 rounded-[24px] p-3 sm:p-2.5 sm:pl-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3.5 backdrop-blur-xl ring-1 ring-inset transition-[bottom] duration-200 {hasFloatingSubNav
            ? 'bottom-[calc(var(--sab)+9.75rem)] md:bottom-6'
            : 'bottom-[calc(var(--sab)+5.25rem)] md:bottom-6'} {app.lightMode
            ? 'bg-white/90 text-slate-900 ring-slate-900/10 shadow-[0_12px_36px_rgba(15,23,42,0.12)]'
            : 'bg-[#121620]/85 text-white ring-white/15 shadow-[0_16px_42px_rgba(0,0,0,0.65)]'}"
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
                class="w-full sm:w-auto px-3.5 py-2 rounded-2xl text-[12px] font-black inline-flex items-center justify-center gap-1.5 backdrop-blur-md ring-1 ring-inset active:scale-95 transition-all whitespace-nowrap {app.lightMode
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
    bind:this={mainRef}
    class="fixed inset-0 w-full h-[100dvh] flex flex-col overflow-hidden overscroll-none bg-[var(--app-bg)]"
>
    <div class="relative w-full h-full overflow-hidden">
        <div
            bind:this={viewRefs.dashboard}
            class="view-container absolute inset-0 w-full h-full {getTabClass('dashboard')}"
        >
            {#if mountedTabs.dashboard}
                <DashboardView />
            {/if}
        </div>

        <div
            bind:this={viewRefs.marks}
            class="view-container absolute inset-0 w-full h-full {getTabClass('marks')}"
        >
            {#if mountedTabs.marks}
                <MarksView />
            {/if}
        </div>

        <div
            bind:this={viewRefs.homeworks}
            class="view-container absolute inset-0 w-full h-full {getTabClass('homeworks')}"
        >
            {#if mountedTabs.homeworks}
                <HomeworksView />
            {/if}
        </div>

        <div
            bind:this={viewRefs.menu}
            class="view-container absolute inset-0 w-full h-full {getTabClass('menu')}"
        >
            {#if mountedTabs.menu}
                <MenuView />
            {/if}
        </div>
    </div>
</main>

<SubNav />
<Modals />
