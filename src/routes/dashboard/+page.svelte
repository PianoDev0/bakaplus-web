<script lang="ts">
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { app, API_BASE } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { scheduleAfterAnimation } from '$lib/animationEngine';
    import type { ViewSource } from '$lib/navigation/lazyViews.svelte';

    import TabPager from '$lib/navigation/TabPager.svelte';
    import Toasts from '$lib/components/Toasts.svelte';
    import Header from '$lib/components/Header.svelte';
    import SubNav from '$lib/components/SubNav.svelte';
    import Modals from '$lib/components/modals/Modals.svelte';

    import DashboardView from '$lib/views/Dashboard.svelte';

    const views: Record<string, ViewSource> = {
        dashboard: DashboardView,
        marks: { loader: () => import('$lib/views/Marks.svelte') },
        chat: { loader: () => import('$lib/views/Chat.svelte') },
        homeworks: { loader: () => import('$lib/views/Homeworks.svelte') },
        menu: { loader: () => import('$lib/views/Menu.svelte') }
    };

    const isSwipeBlocked = () =>
        Boolean(
            qero.pendingCrop ||
                qero.imagePreview ||
                qero.messageMenu ||
                qero.channelModal ||
                qero.profileContactId ||
                (app.isChatViewOpen && (qero.activeChatId !== null || qero.showProfileModal || qero.showFriendsPanel))
        );

    $effect(() => {
        if (typeof document !== 'undefined') {
            const isLight = app.lightMode;
            const isAmoled = !isLight && app.amoledMode;
            const isIps = !isLight && !app.amoledMode;
            const bg = isLight ? '#f4f4f5' : (isAmoled ? '#000000' : '#141414');
            document.documentElement.classList.toggle('light-mode', isLight);
            document.documentElement.classList.toggle('amoled-mode', isAmoled);
            document.documentElement.classList.toggle('ips-mode', isIps);
            document.documentElement.style.backgroundColor = bg;
            document.body.classList.toggle('light-mode', isLight);
            document.body.classList.toggle('amoled-mode', isAmoled);
            document.body.classList.toggle('ips-mode', isIps);
            document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
        }
    });

    $effect(() => {
        if (app.displayDays && app.displayDays.length > 0) {
            app.syncTimetableWidget();
        }
    });

    $effect(() => {
        if (!app.isChatAccessible || app.isGuest) return;
        const uid = app.centralUser?.id;
        if (!uid) return;
        if (app.isChatViewOpen) {
            void qero.syncStudentUser(uid);
        } else {
            scheduleAfterAnimation(() => {
                if (app.isChatAccessible && !app.isGuest && app.centralUser?.id === uid) {
                    void qero.syncStudentUser(uid);
                }
            }, 450);
        }
    });

    onMount(() => {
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
        try {
            app.dashboardWidgets = app.normalizeDashboardWidgets(JSON.parse(localStorage.getItem('dashboardWidgets') || 'null'));
        } catch {
            app.dashboardWidgets = app.normalizeDashboardWidgets(null);
        }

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
            if (app.isChatViewOpen) {
                qero.init();
            } else {
                scheduleAfterAnimation(() => {
                    if (app.isChatAccessible) qero.init();
                }, 350);
            }
        }

        scheduleAfterAnimation(() => {
            app.checkForUpdates();
        }, 1600);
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
            clearInterval(nextLessonInterval);
            clearInterval(transitClockInterval);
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

{#if !app.isUnlocked}
<div class="fixed inset-0 bg-[var(--app-bg)] z-[9999] flex flex-col items-center justify-center">
    <div class="w-16 h-16 bg-blue-500/12 icon-squircle flex items-center justify-center text-blue-500 ring-1 ring-inset ring-blue-500/25 mb-6">
        <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>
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
<div class="fixed left-1/2 md:left-[calc(50%+42px)] xl:left-[calc(50%+108px)] -translate-x-1/2 z-[5600] pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full {app.lightMode ? 'bg-white/95 text-zinc-800 ring-1 ring-black/10 shadow-md' : (app.amoledMode ? 'bg-[#18181b]/95 text-zinc-100 ring-1 ring-white/15 shadow-md' : 'bg-[#222222]/95 text-zinc-100 ring-1 ring-white/20 shadow-md')} anim-toast select-none" style="top: calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 58px);">
    <svg class="animate-spin w-3.5 h-3.5 text-blue-400 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3.5"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
    </svg>
    <span class="text-[12px] font-bold tracking-tight">Obnovuji data...</span>
</div>
{/if}

<main
    class="w-full h-full flex flex-col relative overflow-hidden bg-[var(--app-bg)] {app.isKeyboardOpen ? '' : 'md:pl-[84px] xl:pl-[216px]'}"
>
    <TabPager {views} {isSwipeBlocked}>
        {#if app.serverError}
            <div class="absolute inset-0 flex flex-col items-center justify-center px-6 text-center space-y-8 z-50 bg-[var(--app-bg)]">
                <div class="w-24 h-24 bg-red-500/10 icon-squircle flex items-center justify-center text-red-500 ring-1 ring-inset ring-red-500/20">
                    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.6 10.6a5.5 5.5 0 0 1 7.7 0M14.1 14.1a.5.5 0 0 1 .7 0M7 7a10.5 10.5 0 0 1 14.8 0M3 3l18 18"/></svg>
                </div>
                <div>
                    <h2 class="text-2xl font-black tracking-tighter text-white/90">Spojení ztraceno</h2>
                    <p class="text-[clamp(12px,3vw,14px)] font-medium text-white/50 mt-2">Server je momentálně nedostupný</p>
                </div>
                <button onclick={() => { app.loading = true; app.fetchData(); }} class="btn btn-primary btn-lg w-full max-w-xs">Zkusit znovu</button>
            </div>
        {/if}
    </TabPager>
</main>

<SubNav />
<Modals />
