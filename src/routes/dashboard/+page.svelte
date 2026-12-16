<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { app, API_BASE } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';

    import Toasts from '$lib/components/Toasts.svelte';
    import Header from '$lib/components/Header.svelte';
    import SubNav from '$lib/components/SubNav.svelte';
    import Modals from '$lib/components/modals/Modals.svelte';

    import DashboardView from '$lib/views/Dashboard.svelte';
    import MarksView from '$lib/views/Marks.svelte';
    import ChatView from '$lib/views/Chat.svelte';
    import HomeworksView from '$lib/views/Homeworks.svelte';
    import MenuView from '$lib/views/Menu.svelte';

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
    let mountedTabs = $state<Record<string, boolean>>({ dashboard: true });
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
        if (typeof document !== 'undefined') {
            const isLight = app.lightMode;
            const isAmoled = !isLight && app.amoledMode;
            const isIps = !isLight && !app.amoledMode;
            document.documentElement.classList.toggle('light-mode', isLight);
            document.documentElement.classList.toggle('amoled-mode', isAmoled);
            document.documentElement.classList.toggle('ips-mode', isIps);
            document.documentElement.style.backgroundColor = isLight ? '#f4f4f5' : (isAmoled ? '#000000' : '#141414');
            document.body.classList.toggle('light-mode', isLight);
            document.body.classList.toggle('amoled-mode', isAmoled);
            document.body.classList.toggle('ips-mode', isIps);
        }
    });

    $effect(() => {
        app.activeTab;
        app.menuView;
        app.isScrolledDown = false;
    });

    $effect(() => {
        if (app.displayDays && app.displayDays.length > 0) {
            app.syncTimetableWidget();
        }
    });

    let getTabClass = $derived((tabName: string) => {
        if (app.activeTab === tabName) {
            return 'view-active';
        }
        const activeIdx = app.tabOrder.indexOf(app.activeTab);
        const tabIdx = app.tabOrder.indexOf(tabName);
        return tabIdx < activeIdx ? 'view-inactive-left' : 'view-inactive-right';
    });

    $effect(() => {
        if (!app.isChatAccessible || app.isGuest) return;
        const uid = app.centralUser?.id;
        if (uid) {
            void qero.syncStudentUser(uid);
        }
    });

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
            qero.pendingCrop ||
            qero.imagePreview ||
            qero.messageMenu ||
            qero.channelModal ||
            qero.profileContactId
        ) {
            resetSwipe();
            return;
        }

        const isDeepMenuNoSubtabs = app.activeTab === 'menu' && !['main', 'komens', 'omluvenky', 'absence'].includes(app.menuView);
        const isDeepChat = app.isChatViewOpen && (qero.activeChatId !== null || qero.showProfileModal || qero.showFriendsPanel);
        if (isDeepMenuNoSubtabs || isDeepChat) {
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

    function setSubTab(tab: string) {
        if (app.activeTab === 'marks') app.switchSubTab('marks', tab);
        else if (app.activeTab === 'homeworks') app.switchSubTab('homeworks', tab);
        else if (app.activeTab === 'menu' && app.menuView === 'komens') app.switchSubTab('komens', tab);
        else if (app.activeTab === 'menu' && app.menuView === 'omluvenky') app.switchSubTab('omluvenky', tab);
        else if (app.activeTab === 'menu' && app.menuView === 'absence') app.switchSubTab('absence', tab);
    }

    onMount(() => {
        if (mainRef) {
            mainRef.addEventListener('touchstart', handleTouchStart, { passive: true });
            mainRef.addEventListener('touchmove', handleTouchMove, { passive: false });
            mainRef.addEventListener('touchend', handleTouchEnd, { passive: true });
            mainRef.addEventListener('touchcancel', resetSwipe, { passive: true });
        }

        app.lightMode = localStorage.getItem('lightMode') === 'true';
        app.amoledMode = localStorage.getItem('amoledMode') !== null ? localStorage.getItem('amoledMode') === 'true' : true;
        app.autoLoginEnabled = localStorage.getItem('autoLoginEnabled') !== 'false';
        app.loadAccountNotificationPrefs();
        const savedDefaultTab = localStorage.getItem('defaultTab') || 'dashboard';
        app.defaultTab = ['dashboard', 'marks', 'homeworks'].includes(savedDefaultTab) ? savedDefaultTab : 'dashboard';
        app.chatPlacement = app.normalizeChatPlacement(localStorage.getItem('chatPlacement'));
        app.colorMarks = localStorage.getItem('colorMarks') === 'true';
        app.defaultMarksView = localStorage.getItem('defaultMarksView') || 'subjects';
        app.defaultSimWeight = parseFloat(localStorage.getItem('defaultSimWeight') || '1');
        app.biometricLock = localStorage.getItem('biometricLock') === 'true';
        app.privacyBlur = localStorage.getItem('privacyBlur') === 'true';
        app.blurName = localStorage.getItem('blurName') === 'true';
        app.includePointMarks = localStorage.getItem('includePointMarks') === 'true';
        app.hideTips = localStorage.getItem('hideTips') === 'true';

        app.isPrivacyBlurred = app.privacyBlur;
        app.isNameBlurred = app.blurName;
        app.activeTab = app.defaultTab;
        app.marksTab = app.defaultMarksView;
        app.simWeight = app.defaultSimWeight.toString();
        app.initTipsState();
        qero.setAccountSyncBridge({
            apiBase: API_BASE,
            getAuthHeaders: () => app.getAuthHeaders({ includeAccount: false, json: true }),
            isAccountSyncAvailable: () => !app.isGuest && Boolean(app.centralUser?.id && app.getSessionToken())
        });
        if (app.refreshChatAvailability()) {
            qero.setToastHandler((msg, type) => app.addToast(msg, type));
            qero.init();
        }

        app.checkForUpdates();
        (window as any).onUpdateProgress = (percent: number, status: string) => {
            app.updateProgress = percent;
            if (status) app.updateStatus = status;
        };

        (window as any).onUpdateError = (err: string) => {
            app.isUpdating = false;
            app.updateProgress = 0;
            app.addToast(err || 'Chyba aktualizace', 'error');
        };

        app.isBiometricSupported = typeof window !== 'undefined' && (window as any).AndroidApp?.isBiometricAvailable
            ? (window as any).AndroidApp.isBiometricAvailable()
            : false;

        if (app.biometricLock && !app.isBiometricSupported) {
            app.biometricLock = false;
            app.saveSettings();
        }

        app.isImportSupported = typeof window !== 'undefined' && (
            !(window as any).AndroidApp ||
            typeof (window as any).AndroidApp.importBackup !== 'undefined'
        );

        app.isUnlocked = !app.biometricLock;
        if (app.biometricLock) app.unlockApp();

        app.primaryAccountId = localStorage.getItem('primaryAccountId');
        app.loadCentralAccounts();
        app.loadAccounts();

        if ((window as any).AndroidApp?.onAppReady) {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    (window as any).AndroidApp?.onAppReady?.();
                });
            });
        }

        let warmCancelled = false;
        let warmTimer: ReturnType<typeof setTimeout> | null = null;
        let warmIdleId: number | null = null;
        const scheduleIdle = (cb: () => void) => {
            if (warmCancelled) return;
            const ric = (window as any).requestIdleCallback;
            if (typeof ric === 'function') {
                warmIdleId = ric(() => {
                    warmIdleId = null;
                    if (!warmCancelled) cb();
                }, { timeout: 220 });
            } else {
                warmTimer = setTimeout(() => {
                    warmTimer = null;
                    if (!warmCancelled) cb();
                }, 50);
            }
        };
        const tabsToWarm = ['marks', 'homeworks', 'menu', 'chat'];
        let warmIdx = 0;
        const warmNextTab = () => {
            if (warmCancelled || warmIdx >= tabsToWarm.length) return;
            const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (nowMs - lastNavAt < 260) {
                warmTimer = setTimeout(() => {
                    warmTimer = null;
                    scheduleIdle(warmNextTab);
                }, 260);
                return;
            }
            const nextTab = tabsToWarm[warmIdx++];
            if (!mountedTabs[nextTab]) mountedTabs[nextTab] = true;
            if (warmIdx < tabsToWarm.length) {
                warmTimer = setTimeout(() => {
                    warmTimer = null;
                    scheduleIdle(warmNextTab);
                }, 45);
            }
        };
        warmTimer = setTimeout(() => {
            warmTimer = null;
            scheduleIdle(warmNextTab);
        }, 120);

        const initSessionAndData = async () => {
            const ok = await app.loadCentralSession();
            app.refreshChatAvailability();
            if (!ok) {
                if (!app.isGuest) void qero.syncStudentUser(app.centralUser?.id || null);
                return;
            }

            if (app.hasLinkedSchoolAccount && !app.isGuest) {
                app.registerDeviceFcm();
            }
            app.syncNativeSettings();

            if (pendingNotif && pendingNotif.tabName) {
                handleNotificationNavigation(pendingNotif.tabName, pendingNotif.subjectName, pendingNotif.accountId);
            } else if (app.hasLinkedSchoolAccount) {
                app.fetchData();
            } else {
                app.data = null;
                app.timetablesCache = {};
                app.loading = false;
                app.loadingTimetable = false;
                app.checkStravaStatus();
            }

            if (!pendingNotif && !app.isGuest) {
                setTimeout(() => {
                    app.maybeShowFirstVisitTutorial();
                }, 650);
            }
        };

        (window as any).registerFcmToken = (fcmToken: string) => {
            app.registerDeviceFcm(fcmToken);
        };

        (window as any).unlockAppSuccess = () => {
            if (app.pendingBiometricCallback) {
                const cb = app.pendingBiometricCallback;
                app.pendingBiometricCallback = null;
                cb(true);
                return;
            }
            app.isUnlocked = true;
            app.authError = '';
            app.handleAppResume();
        };

        (window as any).unlockAppError = (errorMsg: string) => {
            if (app.pendingBiometricCallback) {
                const cb = app.pendingBiometricCallback;
                app.pendingBiometricCallback = null;
                cb(false, errorMsg);
                return;
            }
            app.authError = errorMsg || "Ověření selhalo";
        };

        const handleNotificationNavigation = async (tabName: string, subjectName?: string, accountId?: string) => {
            if (accountId && accountId !== 'null') {
                const rawId = accountId.toLowerCase();
                const rawUser = accountId.split('_').pop()?.toLowerCase();
                const matchesAcc = (a: any) => {
                    const aId = (a?.id || '').toLowerCase();
                    const aUser = (a?.username || '').toLowerCase();
                    return aId === rawId || aId.replace('/_', '_') === rawId || (rawUser && aUser === rawUser);
                };
                const acc = app.storedAccounts.find(matchesAcc);
                if (acc && acc.id !== app.getCurrentAccountId()) {
                    await app.switchAccount(acc, { skipTabReset: true, skipFetch: true, immediate: true });
                } else if (!acc) {
                    const centralMatch = (app.centralAccounts || []).find((c: any) => matchesAcc(c.linkedSchool));
                    if (centralMatch && centralMatch.userId !== app.centralUser?.id) {
                        await app.switchCentralAccount(centralMatch);
                    }
                }
            }
            await app.openTabFromNotification(tabName, subjectName);
        };

        (window as any).openTabFromNotification = handleNotificationNavigation;

        let pendingNotif: { tabName: string; subjectName?: string; accountId?: string } | null = null;
        try {
            const rawPending = sessionStorage.getItem('pendingNotification');
            if (rawPending) {
                sessionStorage.removeItem('pendingNotification');
                pendingNotif = JSON.parse(rawPending);
            }
        } catch (e) {}

        const forceSubject = localStorage.getItem('forceSubjectOpen');
        const forceKomens = localStorage.getItem('forceKomensOpen');
        if (!pendingNotif) {
            if (forceSubject) {
                localStorage.removeItem('forceSubjectOpen');
                pendingNotif = { tabName: 'marks', subjectName: forceSubject };
            } else if (forceKomens) {
                localStorage.removeItem('forceKomensOpen');
                pendingNotif = { tabName: 'menu', subjectName: forceKomens === 'true' ? 'komens' : forceKomens };
            }
        }

        initSessionAndData();

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && app.isUnlocked) {
                app.handleAppResume();
            } else if (document.visibilityState === 'hidden') {
                app.cancelResumeCountdown();
            }
        };

        (window as any).onBackupLoaded = (base64Data: string | null) => {
            app.handleBackupLoaded(base64Data);
        };

        (window as any).silentRefresh = () => {
            app.silentRefresh();
        };

        const handleOnline = () => {
            if (!app.hasLinkedSchoolAccount || !app.isUnlocked) return;
            if (!app.data || app.serverError) {
                void app.fetchData();
            } else {
                void app.silentRefresh();
                if (app.timetableError) {
                    void app.fetchTimetable(true);
                }
            }
        };

        const handleExternalLinkClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const target = e.target as HTMLElement | null;
            const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
            if (!anchor || anchor.hasAttribute('download') || anchor.hasAttribute('data-direct-link')) return;

            const rawHref = (anchor.getAttribute('href') || '').trim();
            if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) return;

            try {
                const resolved = new URL(rawHref, window.location.href);
                const isExternalOrigin = resolved.origin !== window.location.origin;
                const isNonHttp = resolved.protocol !== 'http:' && resolved.protocol !== 'https:';
                if (isExternalOrigin || isNonHttp || anchor.target === '_blank') {
                    e.preventDefault();
                    e.stopPropagation();
                    app.openExternalUrl(resolved.href);
                }
            } catch {}
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleVisibilityChange);
        window.addEventListener('online', handleOnline);
        document.addEventListener('click', handleExternalLinkClick, true);

        const isEditableFocused = () => {
            const el = document.activeElement as HTMLElement | null;
            if (!el) return false;
            if (el.isContentEditable) return true;
            if (el.tagName === 'TEXTAREA') return true;
            if (el.tagName === 'INPUT') {
                const t = ((el as HTMLInputElement).type || 'text').toLowerCase();
                return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden'].includes(t);
            }
            return false;
        };
        let kbBaseHeight = Math.round(window.visualViewport?.height || window.innerHeight);
        let kbLastWidth = Math.round(window.visualViewport?.width || window.innerWidth);
        let kbBlurTimer: ReturnType<typeof setTimeout> | null = null;
        let kbOrientTimer: ReturnType<typeof setTimeout> | null = null;

        const syncKeyboardState = () => {
            const vv = window.visualViewport;
            const curW = Math.round(vv?.width || window.innerWidth);
            const curH = Math.round(vv?.height || window.innerHeight);
            const layoutH = document.documentElement.clientHeight || window.innerHeight;
            const editable = isEditableFocused();

            if (Math.abs(curW - kbLastWidth) > 40) {
                kbLastWidth = curW;
                kbBaseHeight = curH;
            }

            if (!editable && Math.abs(layoutH - curH) <= 60) {
                kbBaseHeight = Math.max(kbBaseHeight, curH);
            } else if (curH > kbBaseHeight) {
                kbBaseHeight = curH;
            }

            const shrunkFromBase = kbBaseHeight - curH > 120;
            const visualShrunk = layoutH - curH > 120 || (vv ? vv.offsetTop > 12 : false);
            app.isKeyboardOpen = (editable && (shrunkFromBase || visualShrunk)) || visualShrunk;
        };

        const handleFocusIn = () => {
            if (kbBlurTimer) {
                clearTimeout(kbBlurTimer);
                kbBlurTimer = null;
            }
            syncKeyboardState();
        };

        const handleFocusOut = () => {
            if (kbBlurTimer) clearTimeout(kbBlurTimer);
            kbBlurTimer = setTimeout(() => {
                kbBlurTimer = null;
                syncKeyboardState();
            }, 80);
        };

        const handleOrientationChange = () => {
            if (kbOrientTimer) clearTimeout(kbOrientTimer);
            kbOrientTimer = setTimeout(() => {
                kbOrientTimer = null;
                const vv = window.visualViewport;
                kbLastWidth = Math.round(vv?.width || window.innerWidth);
                kbBaseHeight = Math.round(vv?.height || window.innerHeight);
                syncKeyboardState();
            }, 180);
        };

        const vv = window.visualViewport;
        syncKeyboardState();
        vv?.addEventListener('resize', syncKeyboardState);
        vv?.addEventListener('scroll', syncKeyboardState);
        window.addEventListener('resize', syncKeyboardState);
        window.addEventListener('orientationchange', handleOrientationChange);
        document.addEventListener('focusin', handleFocusIn, true);
        document.addEventListener('focusout', handleFocusOut, true);

        const nextLessonInterval = setInterval(() => {
            app.checkNextLessonNotification();
        }, 30000);
        const transitClockInterval = setInterval(() => {
            app.tickTransitClock(true);
        }, 20000);
        app.checkNextLessonNotification();

        history.pushState(null, '', location.href);
        let lastBackTime = 0;
        let isProgrammaticBack = false;

        const handleBack = (e?: PopStateEvent) => {
            if (isProgrammaticBack) {
                isProgrammaticBack = false;
                return;
            }

            let handled = false;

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
                app.showUpdateModal ||
                app.showTransitModal ||
                app.showTutorialModal
            ) {
                app.contextMenu = null;
                app.selectedHourIndex = null;
                app.selectedMessage = null;
                app.selectedMark = null;
                app.selectedCertificate = null;
                app.showCertificates = false;
                app.showNewMessageModal = false;
                app.showAccountSwitcher = false;
                app.showLinkBakalariModal = false;
                if (app.showUpdateModal) app.dismissUpdateModal();
                app.showTransitModal = false;
                if (app.showTutorialModal) app.closeTutorial(true);
                app.isUpdating = false;
                handled = true;
            }
            else if (app.isChatAccessible && qero.pendingCrop) {
                qero.closeCropper();
                handled = true;
            }
            else if (app.isChatAccessible && qero.imagePreview) {
                qero.closeImagePreview();
                handled = true;
            }
            else if (app.isChatAccessible && qero.messageMenu) {
                qero.closeMessageMenu();
                handled = true;
            }
            else if (app.isChatAccessible && qero.channelModal) {
                qero.closeChannelModal();
                handled = true;
            }
            else if (app.isChatAccessible && qero.profileContactId) {
                qero.closeContactProfile();
                handled = true;
            }
            else if (app.isChatAccessible && app.isChatViewOpen && qero.showProfileModal) {
                qero.showProfileModal = false;
                handled = true;
            }
            else if (app.isChatAccessible && app.isChatViewOpen && qero.showFriendsPanel) {
                qero.showFriendsPanel = false;
                handled = true;
            }
            else if (app.isChatAccessible && app.isChatViewOpen && qero.activeChatId) {
                qero.closeChat();
                handled = true;
            }
            else if (app.activeTab === 'menu' && app.menuView !== 'main') {
                app.switchTab('menu', 'main');
                handled = true;
            }
            else if (app.activeTab !== app.defaultTab) {
                app.switchTab(app.defaultTab);
                handled = true;
            }

            if (handled) {
                history.pushState(null, '', location.href);
                lastBackTime = 0;
            } else {
                const now = Date.now();
                if (now - lastBackTime < 1500 && lastBackTime > 0) {
                    if ((window as any).AndroidApp?.closeApp) {
                        (window as any).AndroidApp.closeApp();
                    } else {
                        isProgrammaticBack = true;
                        history.back();
                    }
                } else {
                    lastBackTime = now;
                    app.addToast("Stiskněte znovu pro ukončení", "info");
                    history.pushState(null, '', location.href);
                }
            }
        };

        (window as any).onAndroidBackPressed = () => handleBack();
        window.addEventListener('popstate', handleBack);

        return () => {
            clearSettle();
            warmCancelled = true;
            if (warmTimer) clearTimeout(warmTimer);
            const cic = (window as any).cancelIdleCallback;
            if (warmIdleId !== null && typeof cic === 'function') {
                cic(warmIdleId);
            }
            clearInterval(nextLessonInterval);
            clearInterval(transitClockInterval);
            if (mainRef) {
                mainRef.removeEventListener('touchstart', handleTouchStart);
                mainRef.removeEventListener('touchmove', handleTouchMove);
                mainRef.removeEventListener('touchend', handleTouchEnd);
                mainRef.removeEventListener('touchcancel', resetSwipe);
            }
            delete (window as any).onAndroidBackPressed;
            delete (window as any).openTabFromNotification;
            delete (window as any).silentRefresh;
            window.removeEventListener('popstate', handleBack);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleVisibilityChange);
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('click', handleExternalLinkClick, true);
            vv?.removeEventListener('resize', syncKeyboardState);
            vv?.removeEventListener('scroll', syncKeyboardState);
            window.removeEventListener('resize', syncKeyboardState);
            window.removeEventListener('orientationchange', handleOrientationChange);
            document.removeEventListener('focusin', handleFocusIn, true);
            document.removeEventListener('focusout', handleFocusOut, true);
            if (kbBlurTimer) clearTimeout(kbBlurTimer);
            if (kbOrientTimer) clearTimeout(kbOrientTimer);
            app.isKeyboardOpen = false;
            app.dismissResumeBanner();
        };
    });
</script>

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

{#if !app.isUnlocked}
<div class="fixed inset-0 bg-[var(--app-bg)] z-[9999] flex flex-col items-center justify-center">
    <div class="w-16 h-16 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-500 ring-1 ring-inset ring-indigo-500/20 mb-6">
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
    </div>
    <h2 class="text-2xl font-black tracking-tighter">Aplikace uzamčena</h2>
    <p class="text-[clamp(12px,3vw,14px)] font-medium text-white/50 mt-2 mb-8">K pokračování použijte otisk prstu</p>
    <button onclick={() => app.unlockApp()} class="btn btn-primary btn-lg px-8">Odemknout</button>

    {#if app.authError}
    <p class="text-red-500 text-[clamp(11px,3vw,13px)] font-bold mt-6 bg-red-500/10 px-4 py-2 rounded-lg ring-1 ring-inset ring-red-500/20">{app.authError}</p>
    {/if}
</div>
{/if}

<Toasts />
<Header />

{#if app.isResumeRefreshing}
<div class="fixed left-1/2 -translate-x-1/2 z-[5600] pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full {app.lightMode ? 'bg-white/95 text-zinc-800 ring-1 ring-black/10 shadow-md' : (app.amoledMode ? 'bg-[#18181b]/95 text-zinc-100 ring-1 ring-white/15 shadow-md' : 'bg-[#222222]/95 text-zinc-100 ring-1 ring-white/20 shadow-md')} anim-toast select-none" style="top: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 58px);">
    <svg class="animate-spin w-3.5 h-3.5 text-indigo-400 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3.5"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
    </svg>
    <span class="text-[12px] font-bold tracking-tight">Obnovuji data...</span>
</div>
{/if}

<main
    bind:this={mainRef}
    class="w-full h-full flex flex-col relative overflow-hidden bg-[var(--app-bg)]"
>
    {#if app.serverError}
        <div class="absolute inset-0 flex flex-col items-center justify-center px-6 text-center space-y-8 z-50 bg-[var(--app-bg)]">
            <div class="w-24 h-24 bg-red-500/10 rounded-full flex items-center justify-center text-red-500 ring-1 ring-inset ring-red-500/20">
                <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.6 10.6a5.5 5.5 0 0 1 7.7 0M14.1 14.1a.5.5 0 0 1 .7 0M7 7a10.5 10.5 0 0 1 14.8 0M3 3l18 18"/></svg>
            </div>
            <div>
                <h2 class="text-2xl font-black tracking-tighter text-white/90">Spojení ztraceno</h2>
                <p class="text-[clamp(12px,3vw,14px)] font-medium text-white/50 mt-2">Server je momentálně nedostupný</p>
            </div>
            <button onclick={() => { app.loading = true; app.fetchData(); }} class="btn btn-primary btn-lg w-full max-w-xs">Zkusit znovu</button>
        </div>
    {/if}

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

        {#if app.showChatInNavbar}
        <div
            bind:this={viewRefs.chat}
            class="view-container absolute inset-0 w-full h-full {getTabClass('chat')}"
        >
            {#if mountedTabs.chat}
                <ChatView />
            {/if}
        </div>
        {/if}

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
