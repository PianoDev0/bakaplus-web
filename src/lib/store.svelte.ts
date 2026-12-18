import { goto } from '$app/navigation';
import { haptic, afterNextPaint, scheduleAfterAnimation } from '$lib/animationEngine';
import { normalizeSearch, stripHtml } from '$lib/utils/text';
import { DID_YOU_KNOW_TIPS, type TipAction, type SettingsSectionId } from '$lib/data/tips';

export const API_BASE =
    import.meta.env.VITE_API_BASE ||
    (typeof window !== 'undefined' && window.location.hostname === 'baka.hyperlandia.cz'
        ? 'https://bakaapi.hyperlandia.cz'
        : typeof window !== 'undefined' && window.location.hostname === '127.0.0.1'
          ? 'http://127.0.0.1:8000'
          : 'http://localhost:8000');

function formatShortCsDate(raw: string | number | undefined | null, fallback = 'Dnes'): string {
    if (!raw) return fallback;
    const d = new Date(raw);
    const ts = d.getTime();
    if (isNaN(ts)) return fallback;
    return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

export interface TransitStopRef {
    id: string;
    name: string;
}

export type ContextMenuIcon =
    | 'copy'
    | 'check'
    | 'filter'
    | 'calc'
    | 'profile'
    | 'chat'
    | 'refresh'
    | 'eye'
    | 'trash'
    | 'plus'
    | 'bus'
    | 'calendar'
    | 'settings'
    | 'open';

export interface ContextMenuItem {
    label: string;
    sublabel?: string;
    tone?: 'default' | 'primary' | 'success' | 'danger';
    icon?: ContextMenuIcon;
    onSelect: () => void | Promise<void>;
}

export interface AppContextMenu {
    title: string;
    subtitle?: string;
    items: ContextMenuItem[];
}

export interface TransitConfig {
    enabled: boolean;
    fromStop: TransitStopRef | null;
    toStop: TransitStopRef | null;
    useTimetableEnd: boolean;
    lunchMinutes: number;
    customEndTimes: Record<string, string>;
    morningEnabled: boolean;
    morningBufferMinutes: number;
    morningFallbackTime: string;
    defaultMode: 'auto' | 'morning' | 'after_school' | 'now';
    eveningSwitchMinutes: number;
    maxTransfers: number;
    maxResults: number;
    transportModes: 'all' | 'bus' | 'train' | 'mhd';
    skipLunchOnAfternoon: boolean;
    afternoonBufferMinutes: number;
    noLunchDays: string[];
}

export interface DashboardWidgetsConfig {
    average: boolean;
    homeworks: boolean;
    permanentTimetableBtn: boolean;
    downloadTimetableBtn: boolean;
}

function createDefaultDashboardWidgets(): DashboardWidgetsConfig {
    return {
        average: true,
        homeworks: true,
        permanentTimetableBtn: true,
        downloadTimetableBtn: true
    };
}

function normalizeDashboardWidgets(raw: any): DashboardWidgetsConfig {
    const d = createDefaultDashboardWidgets();
    if (!raw || typeof raw !== 'object') return d;
    return {
        average: raw.average !== false,
        homeworks: raw.homeworks !== false,
        permanentTimetableBtn: raw.permanentTimetableBtn !== false,
        downloadTimetableBtn: raw.downloadTimetableBtn !== false
    };
}

export interface AccountNotifPrefs {
    enabled: boolean;
    notifMarks: boolean;
    notifTasks: boolean;
    notifMessages: boolean;
    notifNextLesson: boolean;
    notifNextLessonMinutes: number;
    notifWeightThreshold: number;
    notifQuietHours: boolean;
}

function createDefaultTransitConfig(): TransitConfig {
    return {
        enabled: false,
        fromStop: null,
        toStop: null,
        useTimetableEnd: true,
        lunchMinutes: 25,
        customEndTimes: {
            '1': '13:30',
            '2': '14:25',
            '3': '13:30',
            '4': '14:25',
            '5': '12:35'
        },
        morningEnabled: true,
        morningBufferMinutes: 10,
        morningFallbackTime: '08:00',
        defaultMode: 'auto',
        eveningSwitchMinutes: 90,
        maxTransfers: -1,
        maxResults: 4,
        transportModes: 'all',
        skipLunchOnAfternoon: true,
        afternoonBufferMinutes: 5,
        noLunchDays: []
    };
}

function normalizeTransitConfig(raw: any): TransitConfig {
    const def = createDefaultTransitConfig();
    if (!raw || typeof raw !== 'object') return def;
    const days = ['1', '2', '3', '4', '5'];
    const customEndTimes: Record<string, string> = { ...def.customEndTimes };
    if (raw.customEndTimes && typeof raw.customEndTimes === 'object') {
        for (const d of days) {
            const val = String(raw.customEndTimes[d] || '').trim();
            if (/^\d{1,2}:\d{2}$/.test(val)) customEndTimes[d] = val.padStart(5, '0');
        }
    }
    const lunchRaw = Number(raw.lunchMinutes);
    const bufferRaw = Number(raw.morningBufferMinutes);
    const eveningRaw = Number(raw.eveningSwitchMinutes);
    const afternoonBufRaw = Number(raw.afternoonBufferMinutes);
    const transfersRaw = raw.maxTransfers === undefined || raw.maxTransfers === null ? -1 : Number(raw.maxTransfers);
    const resultsRaw = Number(raw.maxResults);
    const fallbackRaw = String(raw.morningFallbackTime || '').trim();
    const morningFallbackTime = /^\d{1,2}:\d{2}$/.test(fallbackRaw)
        ? fallbackRaw.padStart(5, '0')
        : def.morningFallbackTime;
    const defaultMode = ['auto', 'morning', 'after_school', 'now'].includes(raw.defaultMode)
        ? raw.defaultMode
        : def.defaultMode;
    const transportModes = ['all', 'bus', 'train', 'mhd'].includes(raw.transportModes)
        ? raw.transportModes
        : def.transportModes;
    const noLunchDays = Array.isArray(raw.noLunchDays)
        ? Array.from(new Set(raw.noLunchDays.map((x: any) => String(x)).filter((d: string) => days.includes(d))))
        : def.noLunchDays;
    return {
        enabled: Boolean(raw.enabled),
        fromStop: raw.fromStop?.id && raw.fromStop?.name ? { id: String(raw.fromStop.id), name: String(raw.fromStop.name) } : null,
        toStop: raw.toStop?.id && raw.toStop?.name ? { id: String(raw.toStop.id), name: String(raw.toStop.name) } : null,
        useTimetableEnd: raw.useTimetableEnd !== false,
        lunchMinutes: !isNaN(lunchRaw) && lunchRaw >= 0 && lunchRaw <= 180 ? Math.round(lunchRaw) : def.lunchMinutes,
        customEndTimes,
        morningEnabled: raw.morningEnabled !== false,
        morningBufferMinutes: !isNaN(bufferRaw) && bufferRaw >= 0 && bufferRaw <= 90 ? Math.round(bufferRaw) : def.morningBufferMinutes,
        morningFallbackTime,
        defaultMode,
        eveningSwitchMinutes: !isNaN(eveningRaw) && eveningRaw >= 0 && eveningRaw <= 240 ? Math.round(eveningRaw) : def.eveningSwitchMinutes,
        maxTransfers: [-1, 0, 1, 2].includes(transfersRaw) ? transfersRaw : def.maxTransfers,
        maxResults: !isNaN(resultsRaw) && resultsRaw >= 3 && resultsRaw <= 8 ? Math.round(resultsRaw) : def.maxResults,
        transportModes,
        skipLunchOnAfternoon: raw.skipLunchOnAfternoon !== false,
        afternoonBufferMinutes: !isNaN(afternoonBufRaw) && afternoonBufRaw >= 0 && afternoonBufRaw <= 60 ? Math.round(afternoonBufRaw) : def.afternoonBufferMinutes,
        noLunchDays
    };
}

export type SubSection = 'marks' | 'homeworks' | 'komens' | 'omluvenky' | 'absence';

export class AppStore {
    data = $state.raw<any>(null);
    private marksSource = $derived(this.data?.marks);
    private homeworksSource = $derived(this.data?.homeworksList);
    private messagesSource = $derived(this.data?.messages);
    private timetableSource = $derived(this.data?.timetable);
    messageIndex = $state.raw<Record<string, { plainPreview: string; searchKey: string; ts: number }>>({});
    loading = $state(true);
    loadingTimetable = $state(false);
    timetableError = $state(false);
    isReloading = $state(false);
    reloadCooldown = $state(false);
    serverError = $state(false);
    loadingHistory = $state(false);
    lastFetchTime = $state(0);
    lastResumeAttemptTime = 0;
    resumeCountdown = $state(0);
    isResumeRefreshing = $state(false);
    resumeSuccess = $state(false);
    timetableAbortController: AbortController | null = null;
    widgetSyncTimer: any = null;

    activeTab = $state('dashboard');
    pendingTab = $state('dashboard');
    menuView = $state('main');
    pendingMenuView = $state('main');
    private tabSwitchSeq = 0;
    slideDirection = $state(1);
    subSlideDirection = $state(1);
    timetableSlideDirection = $state(1);
    timetableAnimKey = $state(0);

    showAccountSwitcher = $state(false);
    showLinkBakalariModal = $state(false);
    showNewMessageModal = $state(false);
    showUpdateModal = $state(false);
    showTransitModal = $state(false);
    showCertificates = $state(false);
    showTutorialModal = $state(false);
    tutorialInitialTab = $state<'guide' | 'tips'>('guide');
    didYouKnowIndex = $state(0);
    didYouKnowDismissed = $state(false);
    hideTips = $state(false);
    dashboardWidgets = $state<DashboardWidgetsConfig>(createDefaultDashboardWidgets());
    private isLoggingOut = false;
    private lastLogoutAt = 0;
    private dismissedUpdateVersion = '';
    settingsHighlightSection = $state<SettingsSectionId | null>(null);
    settingsHighlightNonce = $state(0);

    sessionToken = $state<string>('');
    centralUser = $state<{ id: string; username: string; email: string; displayName: string; primaryAccountId?: string | null; emailVerified?: boolean; emailVerifiedAt?: number | null } | null>(null);
    centralAccounts = $state<Array<{
        userId: string;
        username: string;
        email: string;
        displayName: string;
        token: string;
        linkedSchool?: any;
        lastUsedAt?: number;
    }>>([]);
    primaryCentralUserId = $state<string>('');
    pendingAutoLoginEnable = $state<boolean>(false);
    activeAccountId = $state<string>('');
    isGuest = $state<boolean>(false);
    linkedSchool = $derived(this.storedAccounts[0] || null);
    stravaMeta = $state<{ cislo: string; jmeno: string }>({ cislo: '', jmeno: '' });
    devVerificationCode = $state<string>('');

    selectedHourIndex = $state<number | null>(null);
    selectedMessage = $state<any>(null);
    selectedMark = $state<any>(null);
    selectedCertificate = $state<any>(null);

    expandedSubject = $state<string | null>(null);
    expandedHistorySubject = $state<string | null>(null);
    highlightedSubject = $state('');
    highlightedMarkKey = $state('');
    isNotificationLoading = $state(false);
    isSubjectDropdownOpen = $state(false);
    isRecipientDropdownOpen = $state(false);

    timetableType = $state('actual');
    weekOffset = $state(0);
    currentWeekDate = $state(new Date());

    marksTab = $state('subjects');
    homeworksTab = $state('active');
    omluvenkyTab = $state('new');
    absenceTab = $state<'history' | 'subjects'>('history');
    loadingAbsenceDetails = $state(false);
    komensTab = $state('received');
    noticeboardMessages = $state.raw<any[]>([]);
    loadingNoticeboard = $state(false);
    noticeboardFetched = $state(false);
    selectedSub = $state('Vše');

    simGrade = $state('');
    simWeight = $state('1');

    messageRecipient = $state("");
    messageSubject = $state("");
    messageText = $state("");
    isSendingMessage = $state(false);

    excuseFrom = $state("");
    excuseTo = $state("");
    excuseMode = $state<'whole_day' | 'lessons'>('whole_day');
    excuseDate = $state("");
    excuseHourFrom = $state(1);
    excuseHourTo = $state(1);
    excuseReason = $state("");
    isSendingExcuse = $state(false);
    messageTypes = $state.raw<any[]>([]);

    completedTasks = $state<string[]>([]);
    confirmedMessages = $state<string[]>([]);
    newMarksCount = $state(0);

    timetablesCache = $state.raw<Record<string, any>>({});
    storedAccounts = $state<any[]>([]);
    customWeights = $state<Record<string, number>>({});
    simulations = $state<Record<string, {grade: number, weight: number}[]>>({});
    excludedMarks = $state<Record<string, number[]>>({});
    editMarksMode = $state<Record<string, boolean>>({});
    teachingHistory = $state.raw<Record<string, any[]>>({});
    currentDayHours = $state.raw<any[]>([]);

    toasts = $state<{id: number, text: string, type: 'success' | 'error' | 'info'}[]>([]);
    toastId = 0;

    lightMode = $state(false);
    amoledMode = $state(true);
    autoLoginEnabled = $state(true);
    primaryAccountId = $state<string | null>(null);

    notifEnabled = $state(true);
    notifMarks = $state(true);
    notifTasks = $state(true);
    notifMessages = $state(true);
    notifNextLesson = $state(false);
    notifNextLessonMinutes = $state(10);
    notifWeightThreshold = $state(1);
    notifQuietHours = $state(false);
    notifPrefsVersion = $state(0);
    lastNotifiedLessonKey = $state('');

    defaultTab = $state('dashboard');
    colorMarks = $state(false);
    hapticsEnabled = $state(typeof window !== 'undefined' ? localStorage.getItem('hapticsEnabled') !== 'false' : true);
    defaultMarksView = $state('subjects');
    contextMenu = $state<AppContextMenu | null>(null);
    defaultSimWeight = $state(1);

    biometricLock = $state(false);
    isBiometricSupported = $state(false);
    isImportSupported = $state(false);

    privacyBlur = $state(false);
    includePointMarks = $state(false);
    isPrivacyBlurred = $state(false);
    blurName = $state(false);
    isNameBlurred = $state(false);

    transitConfig = $state<TransitConfig>(createDefaultTransitConfig());
    transitConnections = $state.raw<any[]>([]);
    transitIdosUrl = $state('');
    transitLoading = $state(false);
    transitError = $state('');
    transitMode = $state<'morning' | 'after_school' | 'now'>('after_school');
    transitModeManual = $state(false);
    transitContextLabel = $state('');
    transitNowMs = $state(Date.now());
    lastTransitKey = '';

    isUnlocked = $state(true);
    authError = $state('');

    isApkAvailable = $state(false);
    newVersion = $state('');
    downloadUrl = $state('');
    releaseNotes = $state('');
    isUpdating = $state(false);
    updateProgress = $state(0);
    updateStatus = $state('');

    stravaData = $state.raw<any>(null);
    loadingStrava = $state(false);
    stravaCislo = $state("");
    stravaJmeno = $state("");
    stravaHeslo = $state("");
    isStravaLinked = $state(false);
    stravaSource = $state<'strava' | 'edupage'>('strava');
    edupageCanteenAvailable = $state<boolean | null>(null);
    showStravaConnectForm = $state(false);
    isActiveAccountEdupage = $derived(
        Boolean(
            this.linkedSchool?.provider === 'edupage' ||
            String(this.linkedSchool?.url || this.activeAccountId || '').toLowerCase().includes('edupage')
        )
    );
    hasAnyCanteen = $derived(this.isStravaLinked || this.edupageCanteenAvailable === true);

    stravaCanteens = $state.raw<any[]>([]);
    stravaCanteenSearch = $state("");
    stravaChanges = $state<Record<string, number>>({});

    chatEnabled = $state<boolean>(false);
    chatPlacement = $state<'navbar' | 'menu' | 'hidden'>('hidden');
    showChatInNavbar = $derived(this.chatEnabled && this.chatPlacement === 'navbar');
    showChatInMenu = $derived(this.chatEnabled && this.chatPlacement === 'menu');
    isChatAccessible = $derived(this.chatEnabled && this.chatPlacement !== 'hidden');
    isChatViewOpen = $derived(
        this.isChatAccessible &&
        ((this.chatPlacement === 'navbar' && this.pendingTab === 'chat') ||
            (this.chatPlacement === 'menu' && this.pendingTab === 'menu' && this.pendingMenuView === 'chat'))
    );
    isKeyboardOpen = $state<boolean>(false);
    tabOrder = $derived(
        this.showChatInNavbar
            ? ['dashboard', 'marks', 'chat', 'homeworks', 'menu']
            : ['dashboard', 'marks', 'homeworks', 'menu']
    );
    isTicking = false;
    scrollY = 0;
    lastScrollY = 0;
    currentFetchId = 0;
    settingsSyncTimeout: any = null;
    private settingsMutationSeq = 0;
    private settingsSyncInFlight = false;

    subTabs: Record<SubSection, string[]> = {
        marks: ['subjects', 'recent', 'certificates'],
        homeworks: ['all', 'pending', 'done', 'history'],
        komens: ['received', 'sent', 'noticeboard'],
        omluvenky: ['new', 'history'],
        absence: ['history', 'subjects']
    };

    subSection = $derived.by<SubSection | null>(() => {
        const id = this.pendingTab === 'menu' ? this.pendingMenuView : this.pendingTab;
        return id in this.subTabs ? (id as SubSection) : null;
    });

    hasLinkedSchoolAccount = $derived(Array.isArray(this.storedAccounts) && this.storedAccounts.length > 0 && Boolean(this.activeAccountId));

    cleanName = $derived.by(() => {
        const u = this.data?.user;
        let candidate = u?.displayName || u?.FullName || u?.UserText || u?.Name || '';
        if (candidate) {
            candidate = candidate.split(',')[0].trim();
            if (candidate && candidate !== 'Student' && candidate !== 'Aktuální účet') {
                return candidate;
            }
        }

        const curId = this.getCurrentAccountId();
        const curAcc = this.storedAccounts.find(a => a.id === curId);
        if (curAcc?.name && curAcc.name !== 'Aktuální účet' && curAcc.name !== 'Student') {
            return curAcc.name.trim();
        }

        if (this.centralUser?.displayName) {
            return this.centralUser.displayName;
        }
        if (this.centralUser?.username) {
            return this.centralUser.username;
        }

        return curAcc?.username || 'Můj účet';
    });

    totalAverage = $derived.by(() => {
        let sum = 0, weightSum = 0;
        if (!this.marksSource) return '0.00';

    this.marksSource.forEach((sub: any) => {
        const excluded = this.excludedMarks[sub.subjectName] || [];
        sub.marks.forEach((m: any, i: number) => {
            if (!m.isPoints && !excluded.includes(i)) {
                if (!this.includePointMarks && m.isPoints) return;
                const v = parseFloat(m.grade.replace(',', '.').replace('-', '.5'));
                if (!isNaN(v)) {
                    const key = `${sub.subjectName}_${m.desc}_${m.date}`;
                    const w = this.customWeights[key] !== undefined ? this.customWeights[key] : ((m.weight !== undefined && m.weight !== null) ? Number(m.weight) : 1);
                    sum += v * w;
                    weightSum += w;
                }
            }
        });
        const sims = this.simulations[sub.subjectName] || [];
        sims.forEach(s => { sum += s.grade * s.weight; weightSum += s.weight; });
    });
    return weightSum > 0 ? (sum / weightSum).toFixed(2) : '0.00';
    });

    absenceTotals = $derived.by(() => {
        if (!this.data?.absence?.absences) return { ok: 0, missed: 0, unsolved: 0, late: 0 };
        return this.data.absence.absences.reduce((acc: any, curr: any) => {
            acc.ok += curr.Ok || 0;
            acc.missed += curr.Missed || 0;
            acc.unsolved += curr.Unsolved || 0;
            acc.late += curr.Late || 0;
            return acc;
        }, { ok: 0, missed: 0, unsolved: 0, late: 0 });
    });
    absenceByDate = $derived.by(() => {
        const map = new Map<string, any[]>();
        const details = this.data?.absence?.dailyDetails || [];
        for (const day of details) {
            if (!day?.date) continue;
            const dateKey = String(day.date).split('T')[0];
            const list = (day.lessons || []).filter((l: any) => l && !l.isPresent && l.absentType !== 'NoAbsent');
            if (list.length > 0) map.set(dateKey, list);
        }
        return map;
    });
    currentSchoolYearStart = $derived.by(() => {
        const now = new Date();
        const month = now.getMonth();
        const year = now.getFullYear();
        if (month === 6 || month === 7) return new Date(year, 6, 1).getTime();
        else if (month < 6) return new Date(year - 1, 8, 1).getTime();
        else return new Date(year, 8, 1).getTime();
    });

        completedTasksSet = $derived(new Set(this.completedTasks));

        normalizedHomeworks = $derived.by(() => {
            const list = this.homeworksSource || [];
            const startTs = this.currentSchoolYearStart;
            return list
                .map((hw: any) => {
                    const d = new Date(hw.deadline);
                    const ts = d.getTime();
                    const dayCopy = new Date(ts);
                    dayCopy.setHours(0, 0, 0, 0);
                    const dayMidnight = dayCopy.getTime();
                    const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    const formattedDate = `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
                    return {
                        ...hw,
                        _ts: ts,
                        _dayMidnight: dayMidnight,
                        _dayKey: dayKey,
                        _formattedDate: formattedDate,
                        _locked: ts < startTs,
                        _search: `${hw.subject || ''} ${hw.text || ''}`.toLowerCase()
                    };
                })
                .sort((a: any, b: any) => b._ts - a._ts);
        });

        rawActiveHomeworks = $derived.by(() => {
            return this.normalizedHomeworks.filter((hw: any) => !hw._locked);
        });

        rawHistoryHomeworks = $derived.by(() => {
            return this.normalizedHomeworks.filter((hw: any) => hw._locked);
        });

        uncompletedHomeworks = $derived.by(() => {
            const doneSet = this.completedTasksSet;
            return this.rawActiveHomeworks.filter((h: any) => !doneSet.has(h.id));
        });

        uncompletedTaskByDaySubject = $derived.by(() => {
            const map = new Map<string, any>();
            for (const h of this.uncompletedHomeworks) {
                const key1 = `${h._dayKey}_${h.subject}`;
                if (!map.has(key1)) map.set(key1, h);
                if (h.subjectName) {
                    const key2 = `${h._dayKey}_${h.subjectName}`;
                    if (!map.has(key2)) map.set(key2, h);
                }
            }
            return map;
        });

        historyHomeworks = $derived.by(() => {
            return this.rawHistoryHomeworks;
        });

        chronologicMessages = $derived.by(() => {
            return (this.messagesSource || [])
                .map((m: any) => ({
                    ...m,
                    _ts: m._ts ?? (m.date ? new Date(m.date).getTime() : 0),
                    _formattedDate: m._formattedDate ?? formatShortCsDate(m.date, '')
                }))
                .sort((a: any, b: any) => b._ts - a._ts);
        });

        groupedHistoryHomeworks = $derived.by(() => {
            const groups: Record<string, any[]> = {};
            for (const hw of this.historyHomeworks) {
                const d = new Date(hw._ts ?? hw.deadline);
                const year = d.getFullYear();
                const month = d.getMonth();
                let schoolYear, term;
                if (month >= 8 || month === 0) {
                    schoolYear = month === 0 ? year - 1 : year;
                    term = "1. pololetí";
                } else {
                    schoolYear = year - 1;
                    term = "2. pololetí";
                }
                const label = `Školní rok ${schoolYear}/${schoolYear + 1} • ${term}`;
                if (!groups[label]) groups[label] = [];
                groups[label].push(hw);
            }
            return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
        });

        filteredSubjects = $derived.by(() => {
            return (this.marksSource || []).map((s: any) => ({
                ...s,
                marks: (s.marks || [])
                    .map((m: any) => ({
                        ...m,
                        _ts: m._ts ?? (m.date ? new Date(m.date).getTime() : 0),
                        _formattedDate: m._formattedDate ?? formatShortCsDate(m.date, 'Dnes')
                    }))
                    .sort((a: any, b: any) => b._ts - a._ts)
            }));
        });

        subjectsListWithCount = $derived.by(() => {
            return this.marksSource ? this.marksSource.map((s: any) => ({ name: s.subjectName, count: s.marks.length })) : [];
        });

        allMarksSorted = $derived.by(() => {
            return this.filteredSubjects
                .flatMap((s: any) => s.marks.map((m: any) => ({ ...m, subjectName: s.subjectName })))
                .sort((a: any, b: any) => b._ts - a._ts);
        });

        groupedTimetable = $derived.by(() => {
            return this.timetableSource?.map((day: any) => {
                const groupedHours: any[] = [];
                let currentGroup: any[] = [];
                (day.hours || []).forEach((h: any) => {
                    if (currentGroup.length === 0) currentGroup.push(h);
                    else if (currentGroup[0].hour === h.hour) currentGroup.push(h);
                    else { groupedHours.push(currentGroup); currentGroup = [h]; }
                });
                if (currentGroup.length > 0) groupedHours.push(currentGroup);
                return { ...day, groupedHours };
            }) || [];
        });

        displayDays = $derived.by(() => {
            if (this.timetableError || (!Array.isArray(this.data?.timetable) && !this.loading && !this.loadingTimetable)) {
                return [];
            }
            if (this.timetableType === 'permanent') {
                const permanentDays = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek'];
                return permanentDays.map((dayName) => {
                    const apiMatch = (this.groupedTimetable || []).find((d: any) =>
                    d?.dayName && d.dayName.toLowerCase().startsWith(dayName.substring(0, 2).toLowerCase())
                    );
                    return {
                        date: null,
                        dayName: dayName,
                        dayNumber: null,
                        isHoliday: false,
                        description: '',
                        groupedHours: apiMatch?.groupedHours || []
                    };
                });
            }

            const calDays = this.getWeekDays();
            return calDays.map(cal => {
                const apiMatch = (this.groupedTimetable || []).find((d: any) => {
                    if (d?.date) return this.isSameDay(d.date, cal.date);
                    if (d?.dayName) return d.dayName.toLowerCase().startsWith(cal.dayName.substring(0, 2).toLowerCase());
                    return false;
                });
                return {
                    date: cal.dateStr,
                    dayName: cal.dayName,
                    dayNumber: cal.dayNumber,
                    isHoliday: apiMatch ? (apiMatch.isHoliday || !apiMatch.groupedHours || apiMatch.groupedHours.length === 0) : true,
                               description: apiMatch?.description || (apiMatch ? 'Volno' : 'Bez výuky'),
                               groupedHours: apiMatch?.groupedHours || []
                };
            });
        });

        currentWeekRange = $derived.by(() => {
            const days = this.getWeekDays();
            const mon = days[0].date;
            const fri = days[4].date;
            return `${mon.getDate()}.${mon.getMonth() + 1}. - ${fri.getDate()}.${fri.getMonth() + 1}.`;
        });

        schoolUsesWeights = $derived.by(() => {
            if (Object.keys(this.customWeights).length > 0) return true;
            if (!this.data?.marks) return false;
            for (const sub of this.data.marks) {
                for (const m of sub.marks) {
                    if (m.weight && m.weight !== 1) return true;
                }
            }
            return false;
        });

        groupedCertificates = $derived.by(() => {
            if (!this.data?.certificates) return [];
            const groups: Record<string, any[]> = {};
            for (const cert of this.data.certificates) {
                if (!groups[cert.grade]) groups[cert.grade] = [];
                groups[cert.grade].push(cert);
            }
            const getVal = (g: string) => {
                const str = String(g).toLowerCase().trim().replace(/\.$/, '');
                const words = ['první', 'druhý', 'třetí', 'čtvrtý', 'pátý', 'šestý', 'sedmý', 'osmý', 'devátý', 'desátý', 'jedenáctý', 'dvanáctý', 'třináctý'];
                const roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii'];
                let idx = words.indexOf(str);
                if (idx !== -1) return idx + 1;
                idx = roman.indexOf(str);
                if (idx !== -1) return idx + 1;
                const num = parseInt(str.replace(/\D/g, ''), 10);
                return isNaN(num) ? 0 : num;
            };
            return Object.keys(groups)
            .sort((a, b) => getVal(b) - getVal(a))
            .map(grade => ({
                grade: String(grade).trim().replace(/\.$/, ''),
                           semesters: groups[grade].sort((a, b) => String(a.semester).localeCompare(String(b.semester), undefined, { numeric: true }))
            }));
        });

        canExcuse = $derived.by(() => {
            const types = this.data?.messageTypes;
            if (Array.isArray(types) && types.length > 0) {
                return types.some((t: any) =>
                    String(t?.Abbreviation || '').toUpperCase().includes('OMLUV') ||
                    String(t?.Code || '').toUpperCase().includes('OMLUV') ||
                    (typeof t?.Name === 'string' && t.Name.toLowerCase().includes('omluv'))
                );
            }
            if (this.data?.user?.UserType === 'parents') {
                return true;
            }
            return false;
        });

        excuseConfig = $derived.by(() => {
            const types = this.data?.messageTypes;
            if (!Array.isArray(types)) return null;
            return types.find((t: any) =>
                String(t?.Abbreviation || '').toUpperCase().includes('OMLUV') ||
                String(t?.Code || '').toUpperCase().includes('OMLUV') ||
                (typeof t?.Name === 'string' && t.Name.toLowerCase().includes('omluv'))
            ) || null;
        });

        excuseHistory = $derived.by(() => {
            return this.data?.sentMessages?.filter((m: any) =>
                String(m?.type || '').toUpperCase().includes('OMLUV') ||
                String(m?.subject || '').toUpperCase().includes('OMLUV')
            ) || [];
        });

        excuseTeacher = $derived.by(() => {
            const recTypes = Array.isArray(this.excuseConfig?.RecipientsTypes) ? this.excuseConfig.RecipientsTypes : [];
            const recType =
                recTypes.find((r: any) => r.Code === 'U' && Array.isArray(r.Recipients) && r.Recipients.length > 0) ||
                recTypes.find((r: any) => Array.isArray(r.Recipients) && r.Recipients.length > 0) ||
                recTypes.find((r: any) => r.Code === 'U') ||
                recTypes[0];
            const list = Array.isArray(recType?.Recipients) ? recType.Recipients : [];
            if (list.length > 0) {
                const defaultRecipient = list.find((r: any) => r.IsDefault) || list[0];
                if (defaultRecipient) {
                    return {
                        name: defaultRecipient.DisplayName || defaultRecipient.Name,
                        code: defaultRecipient.Code,
                        recipientType: recType?.Code || 'U'
                    };
                }
            }
            return null;
        });

        stravaDays = $derived.by(() => {
            if (!this.stravaData?.menu) return [];
            return Object.keys(this.stravaData.menu)
            .filter(k => k.startsWith('table'))
            .map(k => this.stravaData.menu[k])
            .filter(arr => arr && arr.length > 0);
        });

        stravaWeeks = $derived.by(() => {
            const days = this.stravaDays;
            if (!days || days.length === 0) return [];
            const groups = [];
            let currentGroup = [];
            let lastWeekKey = null;

            for (const day of days) {
                const date = this.parseDate(day[0].datum);
                date.setDate(date.getDate() + 4 - (date.getDay() || 7));
                const yearStart = new Date(date.getFullYear(), 0, 1);
                const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
                const weekKey = `${date.getFullYear()}-W${weekNo}`;

                if (lastWeekKey !== null && weekKey !== lastWeekKey && currentGroup.length > 0) {
                    groups.push({ key: lastWeekKey, days: currentGroup });
                    currentGroup = [];
                }
                currentGroup.push(day);
                lastWeekKey = weekKey;
            }
            if (currentGroup.length > 0) groups.push({ key: lastWeekKey, days: currentGroup });
            return groups;
        });

        realKonto = $derived.by(() => {
            let base = parseFloat(this.stravaData?.user?.konto?.replace(',', '.') || '0');
            let diff = 0;
            for (const day of this.stravaDays) {
                for (const meal of day) {
                    const changedTo = this.stravaChanges[meal.veta];
                    if (changedTo !== undefined) {
                        const original = meal.pocet;
                        const price = parseFloat(meal.cena?.replace(',', '.') || '0');
                        if (original === 0 && changedTo === 1) diff -= price;
                        if (original > 0 && changedTo === 0) diff += price;
                    }
                }
            }
            return (base + diff).toFixed(2);
        });

        stravaChangesCount = $derived.by(() => {
            return Object.keys(this.stravaChanges).length;
        });

        addToast(text: string, type: 'success' | 'error' | 'info' = 'success') {
            const id = this.toastId++;
            this.toasts = [...this.toasts.slice(-1), { id, text, type }];
            setTimeout(() => this.toasts = this.toasts.filter(t => t.id !== id), 2600);
        }

        normalizeChatPlacement(val: any): 'navbar' | 'menu' | 'hidden' {
            return val === 'menu' || val === 'hidden' || val === 'navbar' ? val : 'hidden';
        }

        normalizeDashboardWidgets(raw: any): DashboardWidgetsConfig {
            return normalizeDashboardWidgets(raw);
        }

        setDashboardWidget(key: keyof DashboardWidgetsConfig, enabled: boolean) {
            this.dashboardWidgets = { ...this.dashboardWidgets, [key]: enabled };
            if (key === 'permanentTimetableBtn' && !enabled && this.timetableType === 'permanent') {
                this.timetableType = 'actual';
                this.fetchTimetable();
            }
            this.saveSettings();
        }

        setChatPlacement(mode: 'navbar' | 'menu' | 'hidden', options?: { silent?: boolean }) {
            const next = this.normalizeChatPlacement(mode);
            this.chatPlacement = next;
            this.saveSettings();

            if (next === 'hidden') {
                if (this.pendingTab === 'chat') {
                    this.setTabImmediate('dashboard', 'main');
                } else if (this.pendingTab === 'menu' && this.pendingMenuView === 'chat') {
                    this.setTabImmediate('menu', 'main');
                }
                if (!options?.silent) {
                    this.addToast('Chat skryt (lze kdykoliv zapnout v Nastavení)', 'info');
                }
            } else if (next === 'menu') {
                if (this.pendingTab === 'chat') {
                    this.switchTab('menu', 'main', true);
                }
                if (!options?.silent) {
                    this.addToast('Chat přesunut do Menu', 'info');
                }
            } else {
                if (this.pendingTab === 'menu' && this.pendingMenuView === 'chat') {
                    this.switchTab('chat', 'main', true);
                }
                if (!options?.silent) {
                    this.addToast('Chat připnut do spodní lišty', 'info');
                }
            }
        }

        getNativeAppVersion(): string | null {
            if (typeof navigator === 'undefined') return null;
            const ua = String(navigator.userAgent || '');
            const match = ua.match(/(?:BakaPlus|StudentPlus)\/([0-9]+(?:\.[0-9]+)*(?:-[0-9A-Za-z.-]+)?)/i);
            return match ? match[1] : null;
        }

        refreshChatAvailability(): boolean {
            if (this.isGuest) {
                this.chatEnabled = false;
                if (this.pendingTab === 'chat') this.setTabImmediate('dashboard', 'main');
                else if (this.pendingTab === 'menu' && this.pendingMenuView === 'chat') this.setTabImmediate('menu', 'main');
                return false;
            }
            this.chatEnabled = true;
            return true;
        }

        setTabImmediate(tab: string, view: string = 'main') {
            this.tabSwitchSeq++;
            this.pendingTab = tab;
            this.activeTab = tab;
            const nextView = tab === 'menu' ? view : 'main';
            this.pendingMenuView = nextView;
            this.menuView = nextView;
        }

        switchTab(tab: string, view: string = 'main', skipHaptic = false) {
            if (tab === 'chat') {
                if (!this.isChatAccessible) return;
                if (!this.showChatInNavbar && this.showChatInMenu) {
                    this.switchTab('menu', 'chat', skipHaptic);
                    return;
                }
            }
            if (tab === 'menu' && view === 'chat' && !this.showChatInMenu) {
                if (this.showChatInNavbar) {
                    this.switchTab('chat', 'main', skipHaptic);
                }
                return;
            }
            if (!skipHaptic) haptic('tick');
            const newIndex = this.tabOrder.indexOf(tab);
            const currentIndex = this.tabOrder.indexOf(this.pendingTab);
            if (newIndex !== -1 && currentIndex !== -1 && newIndex !== currentIndex) {
                this.slideDirection = newIndex > currentIndex ? 1 : -1;
            }
            const nextMenuView = tab === 'menu' ? view : 'main';
            this.pendingTab = tab;
            this.pendingMenuView = nextMenuView;
            const seq = ++this.tabSwitchSeq;
            afterNextPaint(() => {
                if (seq !== this.tabSwitchSeq) return;
                this.menuView = nextMenuView;
                this.activeTab = tab;
            });
        }

        getSubTab(type: SubSection): string {
            return this[`${type}Tab`];
        }

        switchSubTab(type: SubSection, tab: string, skipHaptic = false) {
            const list = this.subTabs[type];
            const currentTab = this.getSubTab(type);

            if (currentTab === tab) return;
            if (!skipHaptic) haptic('tick');

            const oldIdx = list.indexOf(currentTab);
            const newIdx = list.indexOf(tab);
            if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
                this.subSlideDirection = newIdx > oldIdx ? 1 : -1;
            } else {
                this.subSlideDirection = 1;
            }

            (this as Record<`${SubSection}Tab`, string>)[`${type}Tab`] = tab;
        }

        getSessionToken(): string {
            if (this.sessionToken) return this.sessionToken;
            if (typeof window === 'undefined') return '';
            const guestTok = sessionStorage.getItem('studentPlusGuestToken');
            if (guestTok) return guestTok;
            if (sessionStorage.getItem('studentPlusLoggedOut') === '1') return '';
            if (sessionStorage.getItem('studentPlusSessionActive') === '1') {
                return localStorage.getItem('studentPlusToken') || '';
            }
            return '';
        }

        getCurrentAccountId(): string {
            if (this.activeAccountId) return this.activeAccountId;
            if (typeof window === 'undefined' || this.isGuest) return '';
            return localStorage.getItem('activeAccountId') || '';
        }

        getAuthHeaders(options: { includeAccount?: boolean; json?: boolean; accountId?: string } = {}): Record<string, string> {
            const headers: Record<string, string> = {};
            const token = this.getSessionToken();
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }
            if (options.includeAccount !== false) {
                const accId = options.accountId ?? this.getCurrentAccountId();
                if (accId) {
                    headers['x-account-id'] = accId;
                }
            }
            if (options.json) {
                headers['Content-Type'] = 'application/json';
            }
            return headers;
        }

        isSettingsSyncEnabled(): boolean {
            const linked = this.linkedSchool || this.storedAccounts?.[0];
            if (linked && linked.syncSettingsEnabled === false) return false;
            return true;
        }

        getSettingsStorageKey(userId = this.centralUser?.id) {
            return userId ? `studentPlusSettings_${userId}` : '';
        }

        getTransitStorageKey(userId = this.centralUser?.id) {
            return userId ? `transitConfig_${userId}` : '';
        }

        buildSyncSettingsPayload() {
            return {
                lightMode: this.lightMode,
                amoledMode: this.amoledMode,
                defaultTab: this.defaultTab,
                colorMarks: this.colorMarks,
                defaultMarksView: this.defaultMarksView,
                defaultSimWeight: this.defaultSimWeight,
                includePointMarks: this.includePointMarks,
                privacyBlur: this.privacyBlur,
                blurName: this.blurName,
                chatPlacement: this.chatPlacement,
                hideTips: this.hideTips,
                dashboardWidgets: this.dashboardWidgets,
                transitConfig: this.transitConfig
            };
        }

        buildLocalSettingsSnapshot() {
            return {
                ...this.buildSyncSettingsPayload(),
                biometricLock: this.biometricLock,
                hapticsEnabled: this.hapticsEnabled
            };
        }

        resetUserSettingsToDefaults() {
            this.lightMode = false;
            this.amoledMode = true;
            this.autoLoginEnabled = typeof window !== 'undefined'
                ? localStorage.getItem('autoLoginEnabled') !== 'false' && this.canUseAutoLogin()
                : true;
            this.defaultTab = 'dashboard';
            this.colorMarks = false;
            this.hapticsEnabled = true;
            this.defaultMarksView = 'subjects';
            this.defaultSimWeight = 1;
            this.includePointMarks = false;
            this.biometricLock = false;
            this.privacyBlur = false;
            this.isPrivacyBlurred = false;
            this.blurName = false;
            this.isNameBlurred = false;
            this.chatPlacement = 'hidden';
            this.hideTips = false;
            this.didYouKnowDismissed = false;
            this.dashboardWidgets = createDefaultDashboardWidgets();
            this.resetTransitState();
        }

        persistUserSettingsToStorage(userId = this.centralUser?.id) {
            if (typeof window === 'undefined') return;
            localStorage.setItem('lightMode', this.lightMode.toString());
            localStorage.setItem('amoledMode', this.amoledMode.toString());
            localStorage.setItem('hapticsEnabled', this.hapticsEnabled.toString());
            localStorage.setItem('autoLoginEnabled', this.autoLoginEnabled.toString());
            if (!userId || this.isGuest) return;
            if (this.centralUser?.id === userId) {
                (window as any).AndroidApp?.setLoggedIn?.(Boolean(this.sessionToken) && this.autoLoginEnabled && this.canUseAutoLogin());
            }
            try {
                const settingsKey = this.getSettingsStorageKey(userId);
                if (settingsKey) {
                    localStorage.setItem(settingsKey, JSON.stringify(this.buildLocalSettingsSnapshot()));
                }
                const transitKey = this.getTransitStorageKey(userId);
                if (transitKey) {
                    localStorage.setItem(transitKey, JSON.stringify(this.transitConfig));
                }
                localStorage.removeItem('transitConfig');
            } catch {}
        }

        loadUserSettingsFromStorage(userId = this.centralUser?.id): boolean {
            this.resetUserSettingsToDefaults();
            if (typeof window === 'undefined' || !userId || this.isGuest) {
                this.syncAutoTransitMode();
                return false;
            }

            let loaded = false;
            try {
                const settingsKey = this.getSettingsStorageKey(userId);
                const rawSettings = settingsKey ? localStorage.getItem(settingsKey) : null;
                if (rawSettings) {
                    const parsed = JSON.parse(rawSettings);
                    if (parsed && typeof parsed === 'object') {
                        this.applyLocalSettingsObject(parsed, { persist: false, userId });
                        loaded = true;
                    }
                } else if ((this.centralAccounts || []).length <= 1) {
                    const legacy: Record<string, any> = {};
                    const readBool = (k: string) => {
                        const v = localStorage.getItem(k);
                        if (v === 'true' || v === 'false') legacy[k] = v === 'true';
                    };
                    readBool('lightMode');
                    readBool('amoledMode');
                    readBool('colorMarks');
                    readBool('hapticsEnabled');
                    readBool('biometricLock');
                    readBool('privacyBlur');
                    readBool('blurName');
                    readBool('includePointMarks');
                    readBool('hideTips');
                    const defTab = localStorage.getItem('defaultTab');
                    if (defTab) legacy.defaultTab = defTab;
                    const defMarks = localStorage.getItem('defaultMarksView');
                    if (defMarks) legacy.defaultMarksView = defMarks;
                    const defWeight = localStorage.getItem('defaultSimWeight');
                    if (defWeight && !isNaN(parseFloat(defWeight))) legacy.defaultSimWeight = parseFloat(defWeight);
                    const chatPl = localStorage.getItem('chatPlacement');
                    if (chatPl) legacy.chatPlacement = chatPl;
                    const rawWidgets = localStorage.getItem('dashboardWidgets');
                    if (rawWidgets) {
                        try { legacy.dashboardWidgets = JSON.parse(rawWidgets); } catch {}
                    }
                    if (Object.keys(legacy).length > 0) {
                        this.applyLocalSettingsObject(legacy, { persist: false, userId });
                        loaded = true;
                    }
                }
            } catch {}

            try {
                const transitKey = this.getTransitStorageKey(userId);
                const rawTransit = transitKey ? localStorage.getItem(transitKey) : null;
                if (rawTransit) {
                    this.transitConfig = normalizeTransitConfig(JSON.parse(rawTransit));
                    loaded = true;
                }
            } catch {}

            if (loaded) {
                this.persistUserSettingsToStorage(userId);
            }
            this.syncAutoTransitMode();
            return loaded;
        }

        applyLocalSettingsObject(s: any, options?: { persist?: boolean; userId?: string }) {
            if (!s || typeof s !== 'object') return;
            if (typeof s.lightMode === 'boolean') this.lightMode = s.lightMode;
            if (typeof s.amoledMode === 'boolean') this.amoledMode = s.amoledMode;
            if (typeof s.colorMarks === 'boolean') this.colorMarks = s.colorMarks;
            if (typeof s.hapticsEnabled === 'boolean') this.hapticsEnabled = s.hapticsEnabled;
            if (typeof s.biometricLock === 'boolean') this.biometricLock = s.biometricLock;
            if (typeof s.defaultTab === 'string') {
                this.defaultTab = ['dashboard', 'marks', 'homeworks'].includes(s.defaultTab) ? s.defaultTab : 'dashboard';
            }
            if (typeof s.defaultMarksView === 'string') this.defaultMarksView = s.defaultMarksView;
            if (typeof s.defaultSimWeight === 'number' && Number.isFinite(s.defaultSimWeight)) this.defaultSimWeight = s.defaultSimWeight;
            if (typeof s.includePointMarks === 'boolean') this.includePointMarks = s.includePointMarks;
            if (typeof s.privacyBlur === 'boolean') {
                this.privacyBlur = s.privacyBlur;
                this.isPrivacyBlurred = s.privacyBlur;
            }
            if (typeof s.blurName === 'boolean') {
                this.blurName = s.blurName;
                this.isNameBlurred = s.blurName;
            }
            if (typeof s.chatPlacement === 'string') {
                this.chatPlacement = this.normalizeChatPlacement(s.chatPlacement);
            }
            if (typeof s.hideTips === 'boolean') {
                this.hideTips = s.hideTips;
                this.didYouKnowDismissed = s.hideTips;
            }
            if (s.dashboardWidgets && typeof s.dashboardWidgets === 'object') {
                this.dashboardWidgets = normalizeDashboardWidgets(s.dashboardWidgets);
            }
            if (s.transitConfig && typeof s.transitConfig === 'object') {
                this.transitConfig = normalizeTransitConfig(s.transitConfig);
                this.syncAutoTransitMode();
            }
            if (options?.persist !== false) {
                this.persistUserSettingsToStorage(options?.userId);
            }
        }

        resetTransitState() {
            this.transitConfig = createDefaultTransitConfig();
            this.transitConnections = [];
            this.transitIdosUrl = '';
            this.transitError = '';
            this.transitContextLabel = '';
            this.lastTransitKey = '';
            this.transitMode = 'after_school';
            this.transitModeManual = false;
        }

        cancelPendingSettingsSync() {
            if (this.settingsSyncTimeout) {
                clearTimeout(this.settingsSyncTimeout);
                this.settingsSyncTimeout = null;
            }
        }

        loadCentralAccounts() {
            if (typeof window === 'undefined') return;
            localStorage.removeItem('transitConfig');
            const guestTok = sessionStorage.getItem('studentPlusGuestToken') || '';
            if (guestTok) {
                this.isGuest = true;
                this.sessionToken = guestTok;
                this.centralAccounts = [];
                this.resetUserSettingsToDefaults();
                this.refreshChatAvailability();
                return;
            }
            this.isGuest = false;
            try {
                const raw = JSON.parse(localStorage.getItem('studentPlusAccounts') || '[]');
                if (Array.isArray(raw)) {
                    this.centralAccounts = raw.filter((a: any) => a && a.userId && a.token);
                }
                this.primaryCentralUserId = localStorage.getItem('primaryCentralUserId') || '';

                const isSessionActive = sessionStorage.getItem('studentPlusSessionActive') === '1';
                const wasLoggedOut = sessionStorage.getItem('studentPlusLoggedOut') === '1';
                const multiAccount = (this.centralAccounts || []).length > 1;
                const autoLoginAllowed = localStorage.getItem('autoLoginEnabled') !== 'false' && this.canUseAutoLogin();
                const primaryAcc = !isSessionActive && !wasLoggedOut && autoLoginAllowed && this.primaryCentralUserId
                    ? (this.centralAccounts || []).find((a: any) => a.userId === this.primaryCentralUserId && a.token)
                    : null;

                if (primaryAcc) {
                    this.sessionToken = primaryAcc.token;
                    localStorage.setItem('studentPlusToken', primaryAcc.token);
                    this.activeAccountId = primaryAcc.linkedSchool?.id || '';
                    if (this.activeAccountId) localStorage.setItem('activeAccountId', this.activeAccountId);
                    else localStorage.removeItem('activeAccountId');
                } else if (!wasLoggedOut && (isSessionActive || (autoLoginAllowed && !multiAccount))) {
                    const savedTok = localStorage.getItem('studentPlusToken') || '';
                    if (savedTok && !this.sessionToken) this.sessionToken = savedTok;
                    const savedAccId = localStorage.getItem('activeAccountId') || '';
                    if (savedAccId && !this.activeAccountId) this.activeAccountId = savedAccId;
                }
            } catch {
                this.centralAccounts = [];
            }
            const activeAcc = (this.centralAccounts || []).find((a: any) => a.token === this.sessionToken);
            if (activeAcc?.userId) {
                if (!this.centralUser) {
                    this.centralUser = {
                        id: String(activeAcc.userId),
                        username: String(activeAcc.username || ''),
                        email: String(activeAcc.email || ''),
                        displayName: String(activeAcc.displayName || activeAcc.username || ''),
                        primaryAccountId: activeAcc.linkedSchool?.id || null,
                        emailVerified: true
                    };
                }
                if (!this.activeAccountId && activeAcc.linkedSchool?.id) {
                    this.activeAccountId = String(activeAcc.linkedSchool.id);
                }
                this.loadUserSettingsFromStorage(activeAcc.userId);
                if (!this.canUseAutoLogin() && this.autoLoginEnabled) {
                    this.autoLoginEnabled = false;
                    this.persistUserSettingsToStorage(activeAcc.userId);
                }
            } else {
                this.resetUserSettingsToDefaults();
            }
        }

        hasValidPrimaryAccount(): boolean {
            return Boolean(
                this.primaryCentralUserId &&
                (this.centralAccounts || []).some((a) => a.userId === this.primaryCentralUserId)
            );
        }

        canUseAutoLogin(): boolean {
            return (this.centralAccounts || []).length <= 1 || this.hasValidPrimaryAccount();
        }

        toggleAutoLogin() {
            haptic('tick');
            const isEffectiveOn = this.autoLoginEnabled && this.canUseAutoLogin();
            if (!isEffectiveOn) {
                if (!this.canUseAutoLogin()) {
                    this.autoLoginEnabled = false;
                    this.pendingAutoLoginEnable = true;
                    this.addToast('Pro automatické přihlášení je třeba zvolit primární účet', 'info');
                    this.showAccountSwitcher = true;
                    return;
                }
                this.autoLoginEnabled = true;
                this.saveSettings();
                this.addToast('Automatické přihlašování zapnuto', 'success');
            } else {
                this.autoLoginEnabled = false;
                this.pendingAutoLoginEnable = false;
                this.saveSettings();
                this.addToast('Automatické přihlašování vypnuto', 'info');
            }
        }

        closeAccountSwitcher() {
            this.showAccountSwitcher = false;
            this.pendingAutoLoginEnable = false;
        }

        promptPrimaryAfterAccountAdd() {
            if ((this.centralAccounts || []).length > 1 && !this.hasValidPrimaryAccount()) {
                if (this.autoLoginEnabled) {
                    this.pendingAutoLoginEnable = true;
                    this.autoLoginEnabled = false;
                    this.saveSettings({ skipServerSync: true });
                }
                this.showAccountSwitcher = true;
            }
        }

        upsertCentralAccount(user: any, token: string, linkedSchool: any = null) {
            if (typeof window === 'undefined' || !user?.id || !token) return;
            const entry = {
                userId: String(user.id),
                username: String(user.username || ''),
                email: String(user.email || ''),
                displayName: String(user.displayName || user.username || ''),
                token: String(token),
                linkedSchool: linkedSchool || null,
                lastUsedAt: Date.now()
            };
            const existing = Array.isArray(this.centralAccounts) ? [...this.centralAccounts] : [];
            const idx = existing.findIndex(a => a.userId === entry.userId);
            if (idx >= 0) existing[idx] = entry;
            else existing.push(entry);
            this.centralAccounts = existing;
            localStorage.setItem('studentPlusAccounts', JSON.stringify(existing));
        }

        removeCentralAccount(userId: string, e?: Event) {
            if (e) e.stopPropagation();
            if (typeof window === 'undefined') return;
            const removed = (this.centralAccounts || []).find(a => a.userId === userId);
            const remaining = (this.centralAccounts || []).filter(a => a.userId !== userId);
            this.centralAccounts = remaining;
            localStorage.setItem('studentPlusAccounts', JSON.stringify(remaining));
            const transitKey = this.getTransitStorageKey(userId);
            if (transitKey) localStorage.removeItem(transitKey);
            const settingsKey = this.getSettingsStorageKey(userId);
            if (settingsKey) localStorage.removeItem(settingsKey);
            this.removeAccountNotifPrefsKeys(userId, removed?.linkedSchool?.id);
            if (this.primaryCentralUserId === userId) {
                this.primaryCentralUserId = '';
                localStorage.removeItem('primaryCentralUserId');
            }
            if (!this.canUseAutoLogin() && this.autoLoginEnabled) {
                this.autoLoginEnabled = false;
                this.saveSettings({ skipServerSync: true });
            }
            if (this.centralUser?.id === userId) {
                this.logoutCentralAccount('Odhlášeno ze Student+');
            }
        }

        setPrimaryCentralAccount(userId: string, e?: Event) {
            if (e) e.stopPropagation();
            haptic('medium');
            this.primaryCentralUserId = userId;
            if (typeof window !== 'undefined') localStorage.setItem('primaryCentralUserId', userId);
            if (this.pendingAutoLoginEnable) {
                this.pendingAutoLoginEnable = false;
                this.autoLoginEnabled = true;
                this.saveSettings();
                this.addToast('Primární účet nastaven · automatické přihlašování zapnuto', 'success');
                return;
            }
            this.addToast('Nastaveno jako primární Student+ účet', 'success');
        }

        unsetPrimaryCentralAccount(e?: Event) {
            if (e) e.stopPropagation();
            haptic('light');
            this.primaryCentralUserId = '';
            if (typeof window !== 'undefined') localStorage.removeItem('primaryCentralUserId');
            if ((this.centralAccounts || []).length > 1 && this.autoLoginEnabled) {
                this.autoLoginEnabled = false;
                this.saveSettings();
                this.addToast('Primární účet zrušen · automatické přihlašování vypnuto', 'info');
                return;
            }
            this.addToast('Primární Student+ účet zrušen', 'info');
        }

        addAnotherCentralAccount() {
            haptic('light');
            this.showAccountSwitcher = false;
            goto('/?addcentral=true');
        }

        resetAccountViewData() {
            this.data = null;
            this.messageIndex = {};
            this.timetablesCache = {};
            this.teachingHistory = {};
            this.noticeboardMessages = [];
            this.noticeboardFetched = false;
            this.completedTasks = [];
            this.confirmedMessages = [];
            this.customWeights = {};
            this.simulations = {};
            this.excludedMarks = {};
            this.editMarksMode = {};
            this.newMarksCount = 0;
            this.messageTypes = [];
            this.currentDayHours = [];
            this.stravaData = null;
            this.stravaChanges = {};
            this.edupageCanteenAvailable = null;
            this.showStravaConnectForm = false;
            this.stravaSource = 'strava';
            this.selectedMark = null;
            this.selectedHourIndex = null;
            this.selectedMessage = null;
            this.selectedCertificate = null;
            this.expandedSubject = null;
            this.expandedHistorySubject = null;
            this.selectedSub = 'Vše';
            this.showTransitModal = false;
            this.devVerificationCode = '';
            this.resetTransitState();
            this.lastFetchTime = 0;
            this.lastResumeAttemptTime = 0;
            this.isResumeRefreshing = false;
            this.loading = false;
            this.loadingTimetable = false;
        }

        async switchCentralAccount(acc: any) {
            if (!acc?.token || acc.userId === this.centralUser?.id) return;
            haptic('light');
            this.cancelPendingSettingsSync();
            this.showAccountSwitcher = false;
            this.sessionToken = acc.token;
            if (typeof window !== 'undefined') {
                localStorage.setItem('studentPlusToken', acc.token);
                sessionStorage.setItem('studentPlusSessionActive', '1');
            }
            this.resetAccountViewData();
            this.isStravaLinked = false;
            this.stravaMeta = { cislo: '', jmeno: '' };
            this.activeAccountId = acc.linkedSchool?.id || '';
            this.loading = true;

            const ok = await this.loadCentralSession();
            if (ok) {
                this.addToast(`Přepnuto na účet ${acc.displayName || acc.username}`, 'success');
                this.registerDeviceFcm();
                if (this.hasLinkedSchoolAccount) {
                    await this.fetchData(true, false);
                } else {
                    if (this.pendingTab !== 'dashboard' && !(this.pendingTab === 'menu' && ['main', 'settings', 'strava', 'transit', 'chat'].includes(this.pendingMenuView))) {
                        this.setTabImmediate('dashboard', 'main');
                    }
                    this.loading = false;
                }
            } else {
                this.loading = false;
            }
        }

        applyCentralPayload(payload: any, newToken?: string) {
            if (!payload) return;
            const prevUserId = this.centralUser?.id || '';
            const prevSchoolId = this.activeAccountId || '';
            const guestMode = Boolean(
                payload?.isGuest ||
                payload?.user?.isGuest ||
                (newToken && newToken.startsWith('guest_')) ||
                (!newToken && typeof window !== 'undefined' && sessionStorage.getItem('studentPlusGuestToken'))
            );
            this.isGuest = guestMode;
            this.isLoggingOut = false;
            if (typeof window !== 'undefined' && (newToken || payload?.user)) {
                sessionStorage.removeItem('studentPlusLoggedOut');
            }

            if (guestMode) {
                if (newToken && typeof window !== 'undefined') {
                    this.sessionToken = newToken;
                    sessionStorage.setItem('studentPlusGuestToken', newToken);
                }
                const activeToken = newToken || this.getSessionToken();
                const schools = payload.linkedSchool ? [payload.linkedSchool] : (Array.isArray(payload.linkedAccounts) ? payload.linkedAccounts.slice(0, 1) : []);
                const nextSchoolId = schools[0]?.id || '';
                if ((prevUserId && payload.user?.id && payload.user.id !== prevUserId) || prevSchoolId !== nextSchoolId) {
                    this.resetAccountViewData();
                }
                if (payload.user) {
                    this.centralUser = payload.user;
                }
                this.primaryAccountId = null;
                this.storedAccounts = schools.map((s: any) => ({ ...s, notificationsEnabled: false }));
                this.activeAccountId = nextSchoolId;
                this.notifEnabled = false;
                this.notifPrefsVersion++;
                this.isStravaLinked = false;
                this.stravaMeta = { cislo: '', jmeno: '' };
                this.resetUserSettingsToDefaults();
                this.refreshChatAvailability();
                if (!this.sessionToken && activeToken) this.sessionToken = activeToken;
                if (typeof window !== 'undefined') (window as any).AndroidApp?.setLoggedIn?.(false);
                this.syncNativeSettings();
                return;
            }

            if (typeof window !== 'undefined') {
                sessionStorage.removeItem('studentPlusGuestToken');
            }
            if (newToken && typeof window !== 'undefined') {
                this.sessionToken = newToken;
                localStorage.setItem('studentPlusToken', newToken);
            }
            if (typeof window !== 'undefined' && (newToken || this.sessionToken)) {
                sessionStorage.setItem('studentPlusSessionActive', '1');
            }
            const activeToken = newToken || this.getSessionToken();

            const schools = payload.linkedSchool ? [payload.linkedSchool] : (Array.isArray(payload.linkedAccounts) ? payload.linkedAccounts.slice(0, 1) : null);
            const nextUserId = payload.user?.id || prevUserId;
            const nextSchoolId = Array.isArray(schools) ? (schools[0]?.id || '') : prevSchoolId;
            const userChanged = Boolean(nextUserId && nextUserId !== prevUserId);

            if (userChanged) {
                this.cancelPendingSettingsSync();
            }

            if (userChanged || (prevSchoolId !== nextSchoolId)) {
                this.resetAccountViewData();
                this.isStravaLinked = false;
                this.stravaMeta = { cislo: '', jmeno: '' };
                if (!nextSchoolId && this.pendingTab !== 'dashboard' && !(this.pendingTab === 'menu' && ['main', 'settings', 'strava', 'transit', 'chat'].includes(this.pendingMenuView))) {
                    this.setTabImmediate('dashboard', 'main');
                }
            }

            if (payload.user) {
                this.centralUser = payload.user;
                this.primaryAccountId = payload.user.primaryAccountId || null;
                if (typeof window !== 'undefined') {
                    if (this.primaryAccountId) localStorage.setItem('primaryAccountId', this.primaryAccountId);
                    else localStorage.removeItem('primaryAccountId');
                }
            }
            if (Array.isArray(schools)) {
                this.storedAccounts = schools.map((s: any) => ({
                    ...s,
                    notificationsEnabled: this.getLocalAccountNotifEnabled(s.id)
                }));
                if (typeof window !== 'undefined') {
                    localStorage.setItem('bakaAccounts', JSON.stringify(this.storedAccounts));
                }

                const nextActive = schools[0]?.id || '';
                this.activeAccountId = nextActive;
                if (typeof window !== 'undefined') {
                    if (nextActive) localStorage.setItem('activeAccountId', nextActive);
                    else localStorage.removeItem('activeAccountId');
                }
            }
            if (payload.user && activeToken) {
                this.upsertCentralAccount(payload.user, activeToken, payload.linkedSchool || this.storedAccounts[0] || null);
            }
            this.loadAccountNotificationPrefs(nextUserId, nextSchoolId);
            if (payload.strava) {
                this.isStravaLinked = Boolean(payload.strava.isLinked);
                this.stravaMeta = {
                    cislo: payload.strava.cislo || '',
                    jmeno: payload.strava.jmeno || ''
                };
            }
            if (userChanged && nextUserId) {
                this.loadUserSettingsFromStorage(nextUserId);
                this.marksTab = this.defaultMarksView;
                this.simWeight = this.defaultSimWeight.toString();
            }
            if ('settings' in payload && this.isSettingsSyncEnabled()) {
                if (
                    payload.settings &&
                    typeof payload.settings === 'object' &&
                    this.settingsSyncTimeout === null &&
                    !this.settingsSyncInFlight
                ) {
                    this.applyLocalSettingsObject(payload.settings, { persist: true, userId: nextUserId });
                }
            }
            if (!this.canUseAutoLogin() && this.autoLoginEnabled) {
                this.autoLoginEnabled = false;
                this.persistUserSettingsToStorage(nextUserId);
            }
            if (typeof window !== 'undefined' && (newToken || payload?.user)) {
                (window as any).AndroidApp?.setLoggedIn?.(Boolean(activeToken) && this.autoLoginEnabled && this.canUseAutoLogin());
            }
            if (payload.verification?.devCode) {
                this.devVerificationCode = String(payload.verification.devCode);
            } else if (payload.user?.emailVerified) {
                this.devVerificationCode = '';
            }
            this.syncNativeSettings();
        }

        async loadCentralSession(): Promise<boolean> {
            const token = this.getSessionToken();
            if (!token) {
                goto('/', { replaceState: true });
                return false;
            }
            try {
                const res = await fetch(`${API_BASE}/api/auth/me`, {
                    headers: this.getAuthHeaders({ includeAccount: false }),
                    cache: 'no-store'
                });
                if (res.status === 401) {
                    this.logoutCentralAccount('Relace Student+ vypršela, přihlaste se prosím znovu.');
                    return false;
                }
                if (!res.ok) {
                    return Boolean(this.centralUser || this.hasLinkedSchoolAccount);
                }
                const payload = await res.json();
                this.applyCentralPayload(payload);
                return true;
            } catch {
                return Boolean(this.centralUser || this.hasLinkedSchoolAccount);
            }
        }

        async handleUnauthorizedResponse(res: Response) {
            if (this.isLoggingOut) return;
            let code = '';
            try {
                const body = await res.clone().json();
                code = body?.code || '';
            } catch {}

            if (code === 'PROVIDER_AUTH_EXPIRED') {
                this.addToast('Relace školního účtu vypršela, připoj ho prosím znovu.', 'error');
                await this.loadCentralSession();
                this.data = null;
                this.loading = false;
                this.loadingTimetable = false;
                this.showLinkBakalariModal = true;
                return;
            }
            this.logoutCentralAccount('Platnost přihlášení Student+ vypršela. Přihlaste se prosím znovu.');
        }

        async linkBakalariAccount(
            baseUrl: string,
            username: string,
            password: string,
            provider: string = 'bakalari',
            options?: { selectedSubdomain?: string; selectedUserId?: string }
        ): Promise<{ ok: boolean; needAccountPick?: boolean; choices?: any[]; error?: string }> {
            try {
                const res = await fetch(`${API_BASE}/api/links/school`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({
                        baseUrl,
                        username,
                        password,
                        provider,
                        selectedSubdomain: options?.selectedSubdomain,
                        selectedUserId: options?.selectedUserId
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return { ok: false, error: data.message || data.error || 'Přihlášení vypršelo' };
                }
                if (!res.ok) {
                    return { ok: false, error: data.message || data.error || 'Neplatné přihlašovací údaje školy' };
                }
                if (data.needAccountPick && Array.isArray(data.choices)) {
                    return { ok: false, needAccountPick: true, choices: data.choices };
                }
                this.applyCentralPayload(data);
                const newId = data.account?.id || data.accountId || '';
                if (newId) {
                    this.activeAccountId = newId;
                    if (typeof window !== 'undefined') localStorage.setItem('activeAccountId', newId);
                }
                this.showLinkBakalariModal = false;
                this.addToast('Školní účet úspěšně připojen!', 'success');
                this.registerDeviceFcm();
                await this.fetchData();
                return { ok: true };
            } catch {
                return { ok: false, error: 'Server neodpovídá, zkontrolujte připojení' };
            }
        }

        async unlinkSchoolAccount(e?: Event) {
            if (e) e.stopPropagation();
            haptic('medium');
            try {
                const prevId = this.getCurrentAccountId();
                const res = await fetch(`${API_BASE}/api/links/school`, {
                    method: 'DELETE',
                    headers: this.getAuthHeaders({ includeAccount: false })
                });
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return;
                }
                if (!res.ok) {
                    this.addToast('Nepodařilo se odpojit školní účet', 'error');
                    return;
                }
                const payload = await res.json();
                this.applyCentralPayload(payload);
                if (prevId && typeof window !== 'undefined') {
                    localStorage.removeItem(`cachedDashboardData_${prevId}`);
                    localStorage.removeItem(`cachedTimetables_${prevId}`);
                    localStorage.removeItem(`cachedHistory_${prevId}`);
                }
                this.data = null;
                this.timetablesCache = {};
                this.teachingHistory = {};
                this.loading = false;
                this.loadingTimetable = false;
                this.activeAccountId = '';
                if (typeof window !== 'undefined') localStorage.removeItem('activeAccountId');
                this.addToast('Školní účet odpojen', 'info');
                if (this.activeTab !== 'menu') {
                    this.switchTab('dashboard', 'main', true);
                }
            } catch {
                this.addToast('Chyba při odpojování školního účtu', 'error');
            }
        }

        async unlinkBakalariAccount(accountId: string, e?: Event) {
            return this.unlinkSchoolAccount(e);
        }

        async logoutCentralAccount(reason = 'Odhlášeno ze Student+', targetUrl = '/') {
            const now = Date.now();
            if (this.isLoggingOut || (now - this.lastLogoutAt < 1200 && !this.getSessionToken())) {
                return;
            }
            this.isLoggingOut = true;
            this.lastLogoutAt = now;
            setTimeout(() => { this.isLoggingOut = false; }, 1200);
            if (typeof window !== 'undefined') {
                (window as any).AndroidApp?.setLoggedIn?.(false);
            }

            haptic('medium');
            this.cancelPendingSettingsSync();
            this.cancelResumeCountdown?.();
            this.isResumeRefreshing = false;
            this.showAccountSwitcher = false;
            this.showLinkBakalariModal = false;
            this.showTransitModal = false;

            if (this.isGuest) {
                const guestToken = this.getSessionToken();
                if (guestToken) {
                    fetch(`${API_BASE}/api/auth/logout`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${guestToken}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({})
                    }).catch(() => {});
                }
                if (typeof window !== 'undefined') {
                    sessionStorage.setItem('studentPlusLoggedOut', '1');
                    sessionStorage.removeItem('studentPlusGuestToken');
                    sessionStorage.removeItem('studentPlusSessionActive');
                }
                this.isGuest = false;
                this.sessionToken = '';
                this.centralUser = null;
                this.activeAccountId = '';
                this.primaryAccountId = null;
                this.storedAccounts = [];
                this.resetAccountViewData();
                this.isStravaLinked = false;
                this.stravaMeta = { cislo: '', jmeno: '' };
                this.resetTransitState();
                this.refreshChatAvailability();
                if (reason) this.addToast(reason, 'info');
                const targetPath = targetUrl.split('?')[0];
                if (typeof window === 'undefined' || window.location.pathname !== targetPath || targetUrl.includes('?')) {
                    goto(targetUrl, { replaceState: true });
                }
                return;
            }

            const token = this.getSessionToken();
            let storedAccountsRaw: any[] = Array.isArray(this.centralAccounts) ? [...this.centralAccounts] : [];
            if (storedAccountsRaw.length === 0 && typeof window !== 'undefined') {
                try {
                    const parsed = JSON.parse(localStorage.getItem('studentPlusAccounts') || '[]');
                    if (Array.isArray(parsed)) storedAccountsRaw = parsed;
                } catch {}
            }
            const tokenMatchedAcc = token ? storedAccountsRaw.find((a: any) => a?.token === token) : null;
            const removedUserId =
                this.centralUser?.id ||
                tokenMatchedAcc?.userId ||
                (this.primaryCentralUserId &&
                storedAccountsRaw.some((a: any) => a?.userId === this.primaryCentralUserId && (!token || a?.token === token))
                    ? this.primaryCentralUserId
                    : '');

            const fcmToken = typeof window !== 'undefined' ? (localStorage.getItem('fcmToken') || '') : '';
            const deviceId = typeof window !== 'undefined' ? ((window as any).AndroidApp?.getDeviceId?.() || localStorage.getItem('deviceId') || '') : '';
            if (token) {
                fetch(`${API_BASE}/api/auth/logout`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        ...(fcmToken ? { fcmToken } : {}),
                        ...(deviceId ? { deviceId } : {})
                    })
                }).catch(() => {});
            }
            if (typeof window !== 'undefined') {
                sessionStorage.setItem('studentPlusLoggedOut', '1');
                const nextList = storedAccountsRaw.filter((a: any) => {
                    if (!a || !a.userId || !a.token) return false;
                    if (removedUserId && a.userId === removedUserId) return false;
                    if (token && a.token === token) return false;
                    return true;
                });
                this.centralAccounts = nextList;
                localStorage.setItem('studentPlusAccounts', JSON.stringify(nextList));
                if (removedUserId) {
                    const transitKey = this.getTransitStorageKey(removedUserId);
                    if (transitKey) localStorage.removeItem(transitKey);
                    const settingsKey = this.getSettingsStorageKey(removedUserId);
                    if (settingsKey) localStorage.removeItem(settingsKey);
                }
                const currentPrimary = this.primaryCentralUserId || localStorage.getItem('primaryCentralUserId') || '';
                const primaryStillExists = currentPrimary && nextList.some((a: any) => a.userId === currentPrimary);
                if (!primaryStillExists || (removedUserId && currentPrimary === removedUserId)) {
                    this.primaryCentralUserId = '';
                    localStorage.removeItem('primaryCentralUserId');
                }
            }
            this.sessionToken = '';
            this.centralUser = null;
            this.activeAccountId = '';
            this.primaryAccountId = null;
            this.storedAccounts = [];
            this.resetAccountViewData();
            this.isStravaLinked = false;
            this.stravaMeta = { cislo: '', jmeno: '' };
            if (typeof window !== 'undefined') {
                sessionStorage.removeItem('studentPlusSessionActive');
                localStorage.removeItem('transitConfig');
                localStorage.removeItem('studentPlusToken');
                localStorage.removeItem('activeAccountId');
                localStorage.removeItem('primaryAccountId');
                localStorage.removeItem('bakaAccounts');
                localStorage.removeItem('legacyPendingAccounts');
                localStorage.removeItem('appToken');
                localStorage.removeItem('baseUrl');
                localStorage.removeItem('savedUsername');
                localStorage.removeItem('savedName');
            }
            if (reason) this.addToast(reason, 'info');
            const targetPath = targetUrl.split('?')[0];
            if (typeof window === 'undefined' || window.location.pathname !== targetPath || targetUrl.includes('?')) {
                goto(targetUrl, { replaceState: true });
            }
        }

        async verifyEmailCode(code: string): Promise<{ ok: boolean; error?: string }> {
            try {
                const res = await fetch(`${API_BASE}/api/auth/verify-email`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({ code: code.trim() })
                });
                const data = await res.json().catch(() => ({}));
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return { ok: false, error: 'Relace vypršela.' };
                }
                if (!res.ok) {
                    return { ok: false, error: data.error || 'Neplatný ověřovací kód.' };
                }
                this.devVerificationCode = '';
                this.applyCentralPayload(data);
                this.addToast('E-mail byl úspěšně ověřen!', 'success');
                return { ok: true };
            } catch {
                return { ok: false, error: 'Server neodpovídá.' };
            }
        }

        async resendVerificationEmail(): Promise<{ ok: boolean; error?: string }> {
            try {
                const res = await fetch(`${API_BASE}/api/auth/resend-verification`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false })
                });
                const data = await res.json().catch(() => ({}));
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return { ok: false, error: 'Relace vypršela.' };
                }
                if (!res.ok) {
                    return { ok: false, error: data.error || 'Nepodařilo se odeslat ověřovací e-mail.' };
                }
                if (data.alreadyVerified) {
                    await this.loadCentralSession();
                    this.addToast('E-mail je již ověřený.', 'info');
                    return { ok: true };
                }
                if (data.devCode) {
                    this.devVerificationCode = String(data.devCode);
                }
                this.addToast('Ověřovací e-mail byl znovu odeslán.', 'success');
                return { ok: true };
            } catch {
                return { ok: false, error: 'Server neodpovídá.' };
            }
        }

        async updateCentralProfile(input: {
            displayName: string;
            username: string;
            email: string;
            currentPassword?: string;
        }): Promise<{ ok: boolean; emailChanged?: boolean; error?: string }> {
            try {
                const res = await fetch(`${API_BASE}/api/auth/profile`, {
                    method: 'PATCH',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({
                        displayName: input.displayName.trim(),
                        username: input.username.trim(),
                        email: input.email.trim(),
                        ...(input.currentPassword ? { currentPassword: input.currentPassword } : {})
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (res.status === 401 && (!data.code || data.code === 'SESSION_EXPIRED')) {
                    await this.handleUnauthorizedResponse(res);
                    return { ok: false, error: 'Relace vypršela.' };
                }
                if (!res.ok) {
                    return { ok: false, error: data.error || 'Uložení údajů se nezdařilo.' };
                }
                if (data.emailChanged && !data.verification?.devCode) {
                    this.devVerificationCode = '';
                }
                this.applyCentralPayload(data);
                if (data.unchanged) {
                    this.addToast('Nebyla provedena žádná změna.', 'info');
                } else if (data.emailChanged) {
                    if (data.verification?.sent) {
                        this.addToast('Údaje uloženy. Na nový e-mail jsme poslali ověřovací kód.', 'success');
                    } else {
                        this.addToast('Údaje uloženy, ale ověřovací e-mail se nepodařilo odeslat. Zkus Poslat znovu.', 'info');
                    }
                } else {
                    this.addToast('Údaje účtu byly uloženy.', 'success');
                }
                return { ok: true, emailChanged: Boolean(data.emailChanged) };
            } catch {
                return { ok: false, error: 'Server neodpovídá, zkontrolujte připojení.' };
            }
        }

        async deleteCentralAccount(password: string): Promise<{ ok: boolean; error?: string }> {
            try {
                const res = await fetch(`${API_BASE}/api/auth/account`, {
                    method: 'DELETE',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({ password })
                });
                const data = await res.json().catch(() => ({}));
                if (res.status === 401 && data.code === 'SESSION_EXPIRED') {
                    await this.handleUnauthorizedResponse(res);
                    return { ok: false, error: 'Relace vypršela.' };
                }
                if (!res.ok) {
                    return { ok: false, error: data.error || 'Smazání účtu se nezdařilo.' };
                }

                this.cancelPendingSettingsSync();
                const deletedUserId = this.centralUser?.id || '';
                const deletedSchoolId = this.activeAccountId || '';
                this.showAccountSwitcher = false;
                this.showLinkBakalariModal = false;
                this.showTransitModal = false;
                this.sessionToken = '';
                this.centralUser = null;
                this.activeAccountId = '';
                this.primaryAccountId = null;
                this.storedAccounts = [];
                this.resetAccountViewData();
                this.isStravaLinked = false;
                this.stravaMeta = { cislo: '', jmeno: '' };

                if (typeof window !== 'undefined') {
                    const remaining = (this.centralAccounts || []).filter(a => a.userId !== deletedUserId);
                    this.centralAccounts = remaining;
                    localStorage.setItem('studentPlusAccounts', JSON.stringify(remaining));
                    if (deletedUserId) {
                        const transitKey = this.getTransitStorageKey(deletedUserId);
                        if (transitKey) localStorage.removeItem(transitKey);
                        const settingsKey = this.getSettingsStorageKey(deletedUserId);
                        if (settingsKey) localStorage.removeItem(settingsKey);
                    }
                    localStorage.removeItem('transitConfig');
                    if (this.primaryCentralUserId === deletedUserId) {
                        this.primaryCentralUserId = '';
                        localStorage.removeItem('primaryCentralUserId');
                    }
                    if (deletedSchoolId) {
                        localStorage.removeItem(`cachedDashboardData_${deletedSchoolId}`);
                        localStorage.removeItem(`cachedTimetables_${deletedSchoolId}`);
                        localStorage.removeItem(`cachedHistory_${deletedSchoolId}`);
                    }
                    localStorage.removeItem('studentPlusToken');
                    localStorage.removeItem('activeAccountId');
                    localStorage.removeItem('primaryAccountId');
                    localStorage.removeItem('bakaAccounts');
                }
                this.addToast('Účet a všechna data byla trvale smazána.', 'info');
                goto('/', { replaceState: true });
                return { ok: true };
            } catch {
                return { ok: false, error: 'Server neodpovídá, zkontrolujte připojení.' };
            }
        }

        isTaskLocked(deadlineStr: string) {
            return new Date(deadlineStr).getTime() < this.currentSchoolYearStart;
        }

        normalizeNextLessonMinutes(val: any): number {
            const n = Math.round(Number(val));
            if (!Number.isFinite(n)) return 10;
            return Math.max(1, Math.min(60, n));
        }

        getAbsenceForHour(hour: any, dayDate: any) {
            if (!hour || !dayDate || hour.isEmpty || this.timetableType === 'permanent') return null;
            let dayKey = '';
            if (typeof dayDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dayDate)) {
                dayKey = dayDate.slice(0, 10);
            } else {
                const d = dayDate instanceof Date ? dayDate : new Date(dayDate);
                if (isNaN(d.getTime())) return null;
                dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            }

            const dayLessons = this.absenceByDate.get(dayKey);
            if (!dayLessons || dayLessons.length === 0) return null;

            const normTime = (t: any) => String(t || '').trim().replace(/^0/, '');
            const hourBegin = normTime(hour.beginTime);
            const hourCap = String(hour.caption ?? hour.hour ?? '').trim();

            let candidates = hourBegin
                ? dayLessons.filter((l: any) => normTime(l.beginTime || l.timeRange?.split(/[–-]/)[0]) === hourBegin)
                : [];

            if (candidates.length === 0 && hourCap) {
                candidates = dayLessons.filter((l: any) => String(l.hourCaption ?? l.hourIndex ?? '').trim() === hourCap);
            }
            if (candidates.length === 0) return null;

            if (candidates.length > 1) {
                const subjAbbrev = String(hour.subject || '').trim().toLowerCase();
                const subjName = String(hour.subjectName || '').trim().toLowerCase();
                const exactSubj = candidates.find((l: any) => {
                    const la = String(l.subjectAbbrev || '').trim().toLowerCase();
                    const ln = String(l.subjectName || '').trim().toLowerCase();
                    return (subjAbbrev && la === subjAbbrev) || (subjName && ln === subjName);
                });
                if (exactSubj) return exactSubj;
            }
            return candidates[0];
        }

        getAbsenceBadgeMeta(absence: any) {
            const t = absence?.absentType;
            if (absence?.isMissed || t === 'AbsentMiss') {
                return {
                    short: 'N',
                    label: 'Neomluveno',
                    barClass: 'bg-red-500',
                    chipClass: this.lightMode ? 'bg-red-500 text-white ring-red-600/30' : 'bg-red-500 text-white ring-red-400/50',
                    cardClass: this.lightMode ? 'bg-red-50 ring-red-500/25' : 'bg-red-500/10 ring-red-500/25',
                    titleClass: 'text-red-500',
                    tintClass: this.lightMode ? 'bg-red-500/12 ring-red-500/35 text-red-900' : 'bg-red-500/18 ring-red-500/45 text-red-200'
                };
            }
            if (absence?.isUnsolved || t === 'Absent') {
                return {
                    short: '?',
                    label: this.canExcuse ? 'Neřešeno' : 'Neomluveno',
                    barClass: 'bg-rose-500',
                    chipClass: 'bg-rose-500 text-white ring-rose-400/40',
                    cardClass: this.lightMode ? 'bg-rose-50 ring-rose-500/25' : 'bg-rose-500/10 ring-rose-500/25',
                    titleClass: 'text-rose-500',
                    tintClass: this.lightMode ? 'bg-rose-500/12 ring-rose-500/35 text-rose-900' : 'bg-rose-500/16 ring-rose-500/40 text-rose-200'
                };
            }
            if (absence?.isOk || t === 'AbsentOk') {
                return {
                    short: 'O',
                    label: 'Omluveno',
                    barClass: 'bg-emerald-500',
                    chipClass: this.lightMode ? 'bg-emerald-600 text-white ring-emerald-700/20' : 'bg-emerald-500/90 text-white ring-emerald-400/40',
                    cardClass: this.lightMode ? 'bg-emerald-50 ring-emerald-500/25' : 'bg-emerald-500/10 ring-emerald-500/25',
                    titleClass: this.lightMode ? 'text-emerald-700' : 'text-emerald-400',
                    tintClass: this.lightMode ? 'bg-emerald-500/10 ring-emerald-500/30 text-emerald-900' : 'bg-emerald-500/12 ring-emerald-500/30 text-emerald-200'
                };
            }
            if (absence?.isLate || t === 'AbsentLate') {
                return {
                    short: 'P',
                    label: 'Pozdní příchod',
                    barClass: 'bg-amber-500',
                    chipClass: 'bg-amber-500 text-zinc-950 ring-amber-400/40',
                    cardClass: this.lightMode ? 'bg-amber-50 ring-amber-500/25' : 'bg-amber-500/10 ring-amber-500/25',
                    titleClass: 'text-amber-500',
                    tintClass: this.lightMode ? 'bg-amber-500/12 ring-amber-500/35 text-amber-900' : 'bg-amber-500/15 ring-amber-500/35 text-amber-200'
                };
            }
            if (absence?.isSoon || t === 'AbsentSoon') {
                return {
                    short: 'Od',
                    label: 'Dřívější odchod',
                    barClass: 'bg-orange-500',
                    chipClass: 'bg-orange-500 text-white ring-orange-400/40',
                    cardClass: this.lightMode ? 'bg-orange-50 ring-orange-500/25' : 'bg-orange-500/10 ring-orange-500/25',
                    titleClass: 'text-orange-500',
                    tintClass: this.lightMode ? 'bg-orange-500/12 ring-orange-500/35 text-orange-900' : 'bg-orange-500/15 ring-orange-500/35 text-orange-200'
                };
            }
            if (absence?.isSchool || t === 'AbsentSchool') {
                return {
                    short: 'Š',
                    label: 'Školní akce',
                    barClass: 'bg-sky-400',
                    chipClass: 'bg-sky-500 text-white ring-sky-400/40',
                    cardClass: this.lightMode ? 'bg-sky-50 ring-sky-500/25' : 'bg-sky-500/10 ring-sky-500/25',
                    titleClass: this.lightMode ? 'text-sky-600' : 'text-sky-400',
                    tintClass: this.lightMode ? 'bg-sky-500/10 ring-sky-500/30 text-sky-900' : 'bg-sky-500/12 ring-sky-500/30 text-sky-200'
                };
            }
            return {
                short: 'D',
                label: 'Distanční výuka',
                barClass: 'bg-blue-400',
                chipClass: 'bg-blue-500 text-white ring-blue-400/40',
                cardClass: this.lightMode ? 'bg-blue-50 ring-blue-500/25' : 'bg-blue-500/10 ring-blue-500/25',
                titleClass: 'text-blue-400',
                tintClass: this.lightMode ? 'bg-blue-500/10 ring-blue-500/30 text-blue-900' : 'bg-blue-500/12 ring-blue-500/30 text-blue-200'
            };
        }

        getTaskForHour(hour: any, dayDate: any) {
            if (!hour || !dayDate) return undefined;
            let dayKey = '';
            if (typeof dayDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dayDate)) {
                dayKey = dayDate.slice(0, 10);
            } else {
                const d = dayDate instanceof Date ? dayDate : new Date(dayDate);
                if (isNaN(d.getTime())) return undefined;
                dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            }
            return (
                this.uncompletedTaskByDaySubject.get(`${dayKey}_${hour.subject}`) ||
                (hour.subjectName ? this.uncompletedTaskByDaySubject.get(`${dayKey}_${hour.subjectName}`) : undefined)
            );
        }

        getWeekDays(offsetDays = 0) {
            const monday = new Date(this.currentWeekDate);
            const day = monday.getDay();
            const diff = monday.getDate() - day + (day === 0 ? -6 : 1);
            monday.setDate(diff);
            monday.setHours(0, 0, 0, 0);
            monday.setDate(monday.getDate() + offsetDays);

            const dayNames = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek'];
            return dayNames.map((name, i) => {
                const d = new Date(monday);
                d.setDate(monday.getDate() + i);
                const year = d.getFullYear();
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const dayStr = String(d.getDate()).padStart(2, '0');
                return { dayName: name, date: d, dateStr: `${year}-${month}-${dayStr}`, dayNumber: d.getDate() };
            });
        }

        getDeadlineInfo(deadlineStr: string, isDone: boolean) {
            const dObj = new Date(deadlineStr);
            const deadlineDate = new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate()).getTime();
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            const diffDays = Math.round((deadlineDate - today) / (1000 * 60 * 60 * 24));
            let text = `Do ${dObj.toLocaleDateString('cs-CZ')}`;
            if (diffDays === 0) text = "Dnes!";
            else if (diffDays === 1) text = "Zítra!";
            else if (diffDays === -1) text = "Včera";
            if (isDone) return { text, classes: "text-[10.5px] font-bold opacity-45 ml-auto" };
            if (diffDays < 0) return { text, classes: `text-[10.5px] font-bold ${this.lightMode ? 'text-rose-600 bg-rose-500/10' : 'text-red-500 bg-red-500/10'} px-2 py-0.5 rounded-md ml-auto` };
            if (diffDays === 0) return { text, classes: `text-[10.5px] font-black ${this.lightMode ? 'text-rose-600 bg-rose-500/15 ring-rose-500/30' : 'text-red-500 bg-red-500/15 ring-red-500/30'} px-2 py-0.5 rounded-md ring-1 ring-inset ml-auto` };
            if (diffDays === 1) return { text, classes: `text-[10.5px] font-bold ${this.lightMode ? 'text-blue-600 bg-blue-500/10 ring-blue-500/20' : 'text-blue-400 bg-blue-500/10 ring-blue-500/20'} px-2 py-0.5 rounded-md ring-1 ring-inset ml-auto` };
            if (diffDays <= 3) return { text, classes: `text-[10.5px] font-bold ${this.lightMode ? 'text-amber-600 bg-amber-500/12' : 'text-amber-500 bg-amber-500/10'} px-2 py-0.5 rounded-md ml-auto` };
            return { text, classes: `text-[10.5px] font-bold ${this.lightMode ? 'text-slate-600 bg-slate-100 ring-1 ring-inset ring-slate-200/80' : (this.amoledMode ? 'text-white/60 bg-white/5' : 'text-slate-200 bg-white/10 ring-1 ring-inset ring-white/10')} px-2 py-0.5 rounded-md ml-auto` };
        }

        cleanVersionString(v: string): number[] {
            const clean = String(v || '')
                .trim()
                .replace(/^v/i, '')
                .split(/[-+]/)[0]
                .replace(/[^0-9.]/g, '');
            return clean
                .split('.')
                .filter((part) => part.length > 0)
                .map((n) => parseInt(n, 10) || 0);
        }

        isVersionOlder(current: string, latest: string): boolean {
            const c = this.cleanVersionString(current);
            const l = this.cleanVersionString(latest);
            for (let i = 0; i < Math.max(c.length, l.length); i++) {
                const cv = c[i] || 0;
                const lv = l[i] || 0;
                if (cv < lv) return true;
                if (cv > lv) return false;
            }
            return false;
        }

        openExternalUrl(url: string) {
            if (typeof window !== 'undefined') {
                if ((window as any).AndroidApp?.openUrl) {
                    (window as any).AndroidApp.openUrl(url);
                } else if ((window as any).AndroidApp) {
                    window.location.href = url;
                } else {
                    window.open(url, '_blank', 'noopener,noreferrer');
                }
            }
        }

        getCurrentSubTabs(): string[] | null {
            return this.subSection ? this.subTabs[this.subSection] : null;
        }

        getActiveSubTab(): string | null {
            return this.subSection ? this.getSubTab(this.subSection) : null;
        }

        saveSettings(options?: { skipServerSync?: boolean }) {
            if (typeof window === 'undefined') return;
            this.notifNextLessonMinutes = this.normalizeNextLessonMinutes(this.notifNextLessonMinutes);
            this.persistUserSettingsToStorage();

            this.saveCurrentAccountNotificationPrefs();
            if (!options?.skipServerSync && this.isSettingsSyncEnabled()) {
                this.settingsMutationSeq++;
                this.pushSettingsToServer();
            }
        }

        pushSettingsToServer() {
            if (typeof window === 'undefined' || this.isGuest || !this.isSettingsSyncEnabled()) return;
            const token = this.getSessionToken();
            if (!token) return;
            const expectedUserId = this.centralUser?.id || '';

            if (this.settingsSyncTimeout) clearTimeout(this.settingsSyncTimeout);
            this.settingsSyncTimeout = setTimeout(() => {
                this.settingsSyncTimeout = null;
                const activeToken = this.getSessionToken();
                if (!activeToken || !this.isSettingsSyncEnabled() || (expectedUserId && this.centralUser?.id !== expectedUserId)) return;
                const settingsPayload = this.buildSyncSettingsPayload();
                this.settingsSyncInFlight = true;
                fetch(`${API_BASE}/api/auth/settings`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({ settings: settingsPayload })
                })
                    .catch(() => {})
                    .finally(() => {
                        this.settingsSyncInFlight = false;
                    });
            }, 600);
        }

        unlockApp() {
            this.authError = '';
            if (this.biometricLock) {
                if (typeof window !== 'undefined' && (window as any).AndroidApp?.authenticate) {
                    (window as any).AndroidApp.authenticate();
                } else {
                    this.isUnlocked = true;
                }
            } else {
                this.isUnlocked = true;
            }
        }

        pendingBiometricCallback: ((success: boolean, errMsg?: string) => void) | null = null;

        toggleBiometricLock() {
            if (!this.biometricLock) {
                if (typeof window !== 'undefined' && (window as any).AndroidApp?.isBiometricAvailable) {
                    const available = (window as any).AndroidApp.isBiometricAvailable();
                    if (!available) {
                        this.addToast("Zařízení zámek nepodporuje nebo není nastaven", "error");
                        return;
                    }
                }
                if (typeof window !== 'undefined' && (window as any).AndroidApp?.authenticate) {
                    this.pendingBiometricCallback = (success: boolean) => {
                        if (success) {
                            this.biometricLock = true;
                            this.saveSettings();
                            this.triggerHaptic('success');
                            this.addToast("Biometrický zámek zapnut", "success");
                        } else {
                            this.triggerHaptic('error');
                            this.addToast("Ověření biometrikou bylo zrušeno", "error");
                        }
                    };
                    (window as any).AndroidApp.authenticate();
                    return;
                }
                this.biometricLock = true;
                this.saveSettings();
                this.addToast("Biometrický zámek zapnut", "success");
            } else {
                this.biometricLock = false;
                this.saveSettings();
                this.addToast("Biometrický zámek vypnut", "info");
            }
        }

        triggerHaptic(type: string = 'light') {
            if (typeof window !== 'undefined') {
                const android = (window as any).AndroidApp;
                if (android && typeof android.performHaptic === 'function') {
                    android.performHaptic(type);
                }
            }
        }

        getLocalDateString(dateObj: Date) {
            return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
        }

        findTimetableDayForDate(dateStr: string, dow: number): { dayObj: any; isExactDate: boolean } {
            const actualSources = [
                this.data?.timetable,
                this.timetablesCache?.['actual_0'],
                this.timetablesCache?.['actual_7']
            ];
            for (const src of actualSources) {
                if (!Array.isArray(src)) continue;
                const found = src.find((d: any) => d && d.date === dateStr);
                if (found) return { dayObj: found, isExactDate: true };
            }

            const perm = this.timetablesCache?.['permanent'];
            if (Array.isArray(perm) && dow >= 1 && dow <= 5) {
                const prefixes = ['po', 'út', 'st', 'čt', 'pá'];
                const byName = perm.find((d: any) =>
                    String(d?.dayName || '').trim().toLowerCase().startsWith(prefixes[dow - 1])
                );
                const found = byName || perm[dow - 1] || null;
                if (found) return { dayObj: found, isExactDate: false };
            }
            return { dayObj: null, isExactDate: false };
        }

        extractValidLessons(dayObj: any): any[] {
            if (!dayObj || !Array.isArray(dayObj.hours)) return [];
            const toMin = (hm: string) => {
                const [h, m] = String(hm || '').split(':').map(n => parseInt(n, 10));
                return isNaN(h) || isNaN(m) ? 9999 : h * 60 + m;
            };
            return dayObj.hours
                .filter((h: any) => {
                    if (!h || h.isEmpty) return false;
                    const chType = h.change?.ChangeType || h.change?.Type || '';
                    if (chType === 'Canceled' || chType === 'Removed') return false;
                    return !this.isHourCanceled(h);
                })
                .sort((a: any, b: any) => toMin(a.beginTime) - toMin(b.beginTime));
        }

        hasAfternoonLunchBreak(validLessons: any[]): boolean {
            if (!Array.isArray(validLessons) || validLessons.length < 2) return false;
            const toMin = (hm: string) => {
                if (!/^\d{1,2}:\d{2}/.test(String(hm || ''))) return null;
                const [h, m] = String(hm).slice(0, 5).split(':').map(n => parseInt(n, 10));
                return isNaN(h) || isNaN(m) ? null : h * 60 + m;
            };

            const intervals: Array<[number, number]> = [];
            for (const l of validLessons) {
                const s = toMin(l?.beginTime);
                const e = toMin(l?.endTime);
                if (s !== null && e !== null && e > s) {
                    intervals.push([s, e]);
                }
            }
            if (intervals.length < 2) return false;
            intervals.sort((a, b) => a[0] - b[0]);

            const merged: Array<[number, number]> = [];
            for (const [s, e] of intervals) {
                const last = merged[merged.length - 1];
                if (!last || s > last[1]) {
                    merged.push([s, e]);
                } else if (e > last[1]) {
                    last[1] = e;
                }
            }

            for (let i = 1; i < merged.length; i++) {
                const prevEnd = merged[i - 1][1];
                const nextStart = merged[i][0];
                const gap = nextStart - prevEnd;
                if (gap >= 30 && prevEnd >= 11 * 60 && nextStart <= 16 * 60) {
                    return true;
                }
            }
            return false;
        }

        resolvePostSchoolDelay(
            validLessons: any[],
            targetDow: number
        ): { minutes: number; reason: 'lunch' | 'afternoon_break' | 'no_lunch_day' | 'none' } {
            const noLunchDay = (this.transitConfig.noLunchDays || []).includes(String(targetDow));
            const hadAfternoonBreak =
                this.transitConfig.skipLunchOnAfternoon !== false &&
                this.hasAfternoonLunchBreak(validLessons);

            if (hadAfternoonBreak) {
                return {
                    minutes: Number(this.transitConfig.afternoonBufferMinutes ?? 5),
                    reason: 'afternoon_break'
                };
            }
            if (noLunchDay) {
                return {
                    minutes: Number(this.transitConfig.afternoonBufferMinutes ?? 5),
                    reason: 'no_lunch_day'
                };
            }
            const lunch = Number(this.transitConfig.lunchMinutes || 0);
            return {
                minutes: lunch,
                reason: lunch > 0 ? 'lunch' : 'none'
            };
        }

        getAutoTransitMode(): 'morning' | 'after_school' {
            if (!this.transitConfig.morningEnabled) return 'after_school';
            const now = new Date();
            const dow = now.getDay();
            if (dow === 6 || dow === 0) return 'morning';

            const toMin = (hm: string, fallbackMin: number) => {
                if (!/^\d{1,2}:\d{2}/.test(String(hm || ''))) return fallbackMin;
                const [h, m] = String(hm).slice(0, 5).split(':').map(n => parseInt(n, 10));
                return isNaN(h) || isNaN(m) ? fallbackMin : h * 60 + m;
            };

            const nowMin = now.getHours() * 60 + now.getMinutes();
            const dateStr = this.getLocalDateString(now);
            const { dayObj, isExactDate } = this.findTimetableDayForDate(dateStr, dow);
            const validLessons = this.extractValidLessons(dayObj);

            if (isExactDate && (dayObj?.isHoliday || validLessons.length === 0)) {
                return 'morning';
            }

            const firstStartMin = toMin(
                validLessons[0]?.beginTime || '',
                toMin(this.transitConfig.morningFallbackTime || '08:00', 480)
            );
            const lastEndMin = this.transitConfig.useTimetableEnd && validLessons.length > 0
                ? toMin(validLessons[validLessons.length - 1]?.endTime || '', 810)
                : toMin(this.transitConfig.customEndTimes?.[String(dow)] || '13:30', 810);
            const postDelay = this.resolvePostSchoolDelay(validLessons, dow).minutes;

            const switchAfterMin = Number(this.transitConfig.eveningSwitchMinutes ?? 90);

            if (nowMin < firstStartMin || nowMin > lastEndMin + postDelay + switchAfterMin) {
                return 'morning';
            }
            return 'after_school';
        }

        syncAutoTransitMode() {
            if (!this.transitModeManual) {
                const defMode = this.transitConfig.defaultMode || 'auto';
                if (defMode === 'now') {
                    this.transitMode = 'now';
                } else if (defMode === 'after_school') {
                    this.transitMode = 'after_school';
                } else if (defMode === 'morning') {
                    this.transitMode = this.transitConfig.morningEnabled ? 'morning' : 'after_school';
                } else {
                    this.transitMode = this.getAutoTransitMode();
                }
            }
            if (!this.transitConfig.morningEnabled && this.transitMode === 'morning') {
                this.transitMode = 'after_school';
            }
        }

        computeTransitDepartureTarget(mode: 'morning' | 'after_school' | 'now' = this.transitMode): {
            iso: string;
            label: string;
            arriveBy: boolean;
            direction: 'to_school' | 'to_home';
        } {
            const now = new Date();
            const fmtHm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            const dayLabels: Record<number, string> = { 1: 'Po', 2: 'Út', 3: 'St', 4: 'Čt', 5: 'Pá' };

            if (mode === 'now') {
                return {
                    iso: now.toISOString(),
                    label: `Od teď (${fmtHm(now)})`,
                    arriveBy: false,
                    direction: 'to_home'
                };
            }

            if (mode === 'morning') {
                const bufferMin = Number(this.transitConfig.morningBufferMinutes || 0);
                const todayStr = this.getLocalDateString(now);
                const tomorrow = new Date(now);
                tomorrow.setDate(now.getDate() + 1);
                const tomorrowStr = this.getLocalDateString(tomorrow);

                const candidate = new Date(now);
                if (candidate.getDay() === 6) candidate.setDate(candidate.getDate() + 2);
                else if (candidate.getDay() === 0) candidate.setDate(candidate.getDate() + 1);

                for (let attempt = 0; attempt < 7; attempt++) {
                    const cDow = candidate.getDay();
                    if (cDow === 6 || cDow === 0) {
                        candidate.setDate(candidate.getDate() + 1);
                        continue;
                    }
                    const cDateStr = this.getLocalDateString(candidate);
                    const { dayObj, isExactDate } = this.findTimetableDayForDate(cDateStr, cDow);
                    const validLessons = this.extractValidLessons(dayObj);
                    if (isExactDate && (dayObj?.isHoliday || validLessons.length === 0)) {
                        candidate.setDate(candidate.getDate() + 1);
                        continue;
                    }

                    const startHm = validLessons[0]?.beginTime && /^\d{1,2}:\d{2}/.test(validLessons[0].beginTime)
                        ? validLessons[0].beginTime.slice(0, 5).padStart(5, '0')
                        : (this.transitConfig.morningFallbackTime || '08:00');
                    const [hh, mm] = startHm.split(':').map(n => parseInt(n, 10) || 0);
                    const arrivalDate = new Date(candidate);
                    arrivalDate.setHours(hh, mm, 0, 0);
                    arrivalDate.setMinutes(arrivalDate.getMinutes() - bufferMin);

                    if (arrivalDate.getTime() < now.getTime() - 60000) {
                        candidate.setDate(candidate.getDate() + 1);
                        continue;
                    }

                    const arrHm = fmtHm(arrivalDate);
                    const dayPrefix = cDateStr === todayStr
                        ? `1. hodina ${startHm}`
                        : (cDateStr === tomorrowStr ? `Zítra ${startHm}` : `${dayLabels[cDow] || ''} ${startHm}`);
                    return {
                        iso: arrivalDate.toISOString(),
                        label: `${dayPrefix} · příjezd do ${arrHm}`,
                        arriveBy: true,
                        direction: 'to_school'
                    };
                }

                const fallbackMon = new Date(now);
                const daysUntilMon = ((8 - fallbackMon.getDay()) % 7) || 7;
                fallbackMon.setDate(fallbackMon.getDate() + daysUntilMon);
                const fbHm = this.transitConfig.morningFallbackTime || '08:00';
                const [fhh, fmm] = fbHm.split(':').map(n => parseInt(n, 10) || 0);
                fallbackMon.setHours(fhh, fmm, 0, 0);
                fallbackMon.setMinutes(fallbackMon.getMinutes() - bufferMin);
                return {
                    iso: fallbackMon.toISOString(),
                    label: `Po ${fbHm} · příjezd do ${fmtHm(fallbackMon)}`,
                    arriveBy: true,
                    direction: 'to_school'
                };
            }

            const dow = now.getDay();
            const targetDate = new Date(now);
            let isFutureDay = false;
            if (dow === 6) {
                targetDate.setDate(now.getDate() + 2);
                isFutureDay = true;
            } else if (dow === 0) {
                targetDate.setDate(now.getDate() + 1);
                isFutureDay = true;
            }

            const targetDow = targetDate.getDay() || 1;
            const targetDateStr = this.getLocalDateString(targetDate);

            let endHm = '';
            let fromTimetable = false;
            const { dayObj } = this.findTimetableDayForDate(targetDateStr, targetDow);
            const validLessons = this.extractValidLessons(dayObj);
            if (this.transitConfig.useTimetableEnd) {
                const lastLesson = validLessons[validLessons.length - 1];
                if (lastLesson?.endTime && /^\d{1,2}:\d{2}/.test(lastLesson.endTime)) {
                    endHm = lastLesson.endTime.slice(0, 5);
                    fromTimetable = true;
                }
            }

            if (!endHm) {
                endHm = this.transitConfig.customEndTimes?.[String(targetDow)] || '13:30';
            }

            const [hh, mm] = endHm.split(':').map(n => parseInt(n, 10) || 0);
            const depDate = new Date(targetDate);
            depDate.setHours(hh, mm, 0, 0);
            const postDelay = this.resolvePostSchoolDelay(validLessons, targetDow);
            depDate.setMinutes(depDate.getMinutes() + postDelay.minutes);

            if (!isFutureDay && depDate.getTime() < now.getTime() - 60000) {
                return {
                    iso: now.toISOString(),
                    label: `Po vyučování · od teď (${fmtHm(now)})`,
                    arriveBy: false,
                    direction: 'to_home'
                };
            }

            let delayNote = '';
            if (postDelay.reason === 'afternoon_break') {
                delayNote = ` · oběd v pauze${postDelay.minutes > 0 ? ` (+${postDelay.minutes}m přesun)` : ''}`;
            } else if (postDelay.reason === 'no_lunch_day') {
                delayNote = ` · bez oběda${postDelay.minutes > 0 ? ` (+${postDelay.minutes}m přesun)` : ''}`;
            } else if (postDelay.reason === 'lunch') {
                delayNote = ` + ${postDelay.minutes}m oběd`;
            }

            const prefix = isFutureDay
                ? `${dayLabels[targetDow] || ''} ${endHm}`
                : (fromTimetable ? `Konec rozvrhu ${endHm}` : `Konec ${endHm}`);
            return {
                iso: depDate.toISOString(),
                label: `${prefix}${delayNote}`,
                arriveBy: false,
                direction: 'to_home'
            };
        }

        getUpcomingTransitConnections(nowMs = this.transitNowMs): any[] {
            const nowMinStart = Math.floor(nowMs / 60000) * 60000;
            return (Array.isArray(this.transitConnections) ? this.transitConnections : []).filter(c => {
                const ts = new Date(c?.firstBoardTime || c?.startTime || '').getTime();
                return !isNaN(ts) && ts >= nowMinStart;
            });
        }

        tickTransitClock(autoRefresh = true) {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
                return;
            }
            if (this.isGuest || (!this.transitConfig.enabled && this.menuView !== 'transit' && !this.showTransitModal)) {
                return;
            }
            if (!this.transitConfig.fromStop?.id || !this.transitConfig.toStop?.id) {
                return;
            }
            this.transitNowMs = Date.now();
            if (!autoRefresh || this.transitLoading) return;
            if (this.transitConnections.length > 0 && this.getUpcomingTransitConnections(this.transitNowMs).length < this.transitConnections.length) {
                void this.fetchTransitConnections(true);
            }
        }

        private async _requestTransitConnections(
            effFrom: any,
            effTo: any,
            targetIso: string,
            arriveBy: boolean,
            numItineraries: number
        ): Promise<{ ok: boolean; connections: any[]; idosUrl: string; error: string }> {
            const cfg = this.transitConfig;
            const params = new URLSearchParams({
                from: effFrom.id,
                to: effTo.id,
                fromName: effFrom.name,
                toName: effTo.name,
                time: targetIso,
                arriveBy: arriveBy ? 'true' : 'false',
                numItineraries: String(numItineraries),
                maxTransfers: String(cfg.maxTransfers ?? -1),
                transportModes: String(cfg.transportModes || 'all')
            });
            const res = await fetch(`${API_BASE}/api/transit/connections?${params.toString()}`, {
                headers: this.getAuthHeaders({ includeAccount: false }),
                cache: 'no-store'
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return {
                    ok: false,
                    connections: [],
                    idosUrl: '',
                    error: data.error || 'Nepodařilo se načíst spoje.'
                };
            }
            const nowMinStart = Math.floor(Date.now() / 60000) * 60000;
            const rawList = Array.isArray(data.connections) ? data.connections : [];
            return {
                ok: true,
                connections: rawList.filter((c: any) => {
                    const ts = new Date(c?.firstBoardTime || c?.startTime || '').getTime();
                    return !isNaN(ts) && ts >= nowMinStart;
                }),
                idosUrl: data.idosUrl || '',
                error: ''
            };
        }

        async fetchTransitConnectionsAt(
            targetIso: string,
            arriveBy: boolean = false,
            limit?: number
        ): Promise<{ ok: boolean; connections: any[]; idosUrl: string; error: string }> {
            if (this.isGuest) {
                return { ok: false, connections: [], idosUrl: '', error: '' };
            }
            const cfg = this.transitConfig;
            if (!cfg.fromStop?.id || !cfg.toStop?.id) {
                return { ok: false, connections: [], idosUrl: '', error: 'Chybí zastávky.' };
            }
            const isToSchool = this.transitMode === 'morning';
            const effFrom = isToSchool ? cfg.toStop : cfg.fromStop;
            const effTo = isToSchool ? cfg.fromStop : cfg.toStop;
            try {
                return await this._requestTransitConnections(
                    effFrom,
                    effTo,
                    targetIso,
                    arriveBy,
                    limit ?? (cfg.maxResults ?? 4)
                );
            } catch {
                return { ok: false, connections: [], idosUrl: '', error: 'Spoje se nepodařilo načíst.' };
            }
        }

        async fetchTransitConnections(force = false) {
            if (this.isGuest) return;
            const cfg = this.transitConfig;
            if (!cfg.fromStop?.id || !cfg.toStop?.id || (!cfg.enabled && this.menuView !== 'transit' && !force)) {
                this.transitConnections = [];
                this.transitIdosUrl = '';
                this.transitError = '';
                this.lastTransitKey = '';
                return;
            }

            this.transitNowMs = Date.now();
            this.syncAutoTransitMode();
            const target = this.computeTransitDepartureTarget(this.transitMode);
            this.transitContextLabel = target.label;
            const effFrom = target.direction === 'to_school' ? cfg.toStop : cfg.fromStop;
            const effTo = target.direction === 'to_school' ? cfg.fromStop : cfg.toStop;
            const reqKey = `${effFrom.id}|${effTo.id}|${this.transitMode}|${target.arriveBy ? 'arr' : 'dep'}|${target.iso.slice(0, 16)}|${cfg.maxResults}|${cfg.maxTransfers}|${cfg.transportModes}`;
            const hasExpired = this.getUpcomingTransitConnections(this.transitNowMs).length < this.transitConnections.length;
            if (!force && !hasExpired && reqKey === this.lastTransitKey && this.transitConnections.length > 0) {
                return;
            }
            this.lastTransitKey = reqKey;
            this.transitLoading = true;
            this.transitError = '';

            try {
                const res = await this._requestTransitConnections(
                    effFrom,
                    effTo,
                    target.iso,
                    target.arriveBy,
                    cfg.maxResults ?? 4
                );
                if (!res.ok) {
                    this.transitError = res.error;
                    this.transitConnections = [];
                    return;
                }
                this.transitConnections = res.connections;
                this.transitIdosUrl = res.idosUrl;
            } catch {
                this.transitError = 'Spoje se nepodařilo načíst.';
            } finally {
                this.transitLoading = false;
            }
        }

        exportSettings() {
            const accounts = Array.isArray(this.storedAccounts) ? this.storedAccounts : [];
            const safeAccounts = accounts.map(acc => ({
                id: acc.id, baseUrl: acc.baseUrl, username: acc.username, name: acc.name, className: acc.className
            }));
            const exportData = {
                customWeights: this.customWeights,
                accounts: safeAccounts,
                primaryAccountId: this.primaryAccountId,
                settings: {
                    lightMode: this.lightMode, amoledMode: this.amoledMode, autoLoginEnabled: this.autoLoginEnabled, notifMarks: this.notifMarks,
                    notifTasks: this.notifTasks, notifMessages: this.notifMessages, notifNextLesson: this.notifNextLesson,
                    notifNextLessonMinutes: this.notifNextLessonMinutes, notifWeightThreshold: this.notifWeightThreshold,
                    notifQuietHours: this.notifQuietHours, defaultTab: this.defaultTab, colorMarks: this.colorMarks,
                    defaultMarksView: this.defaultMarksView, defaultSimWeight: this.defaultSimWeight, includePointMarks: this.includePointMarks,
                    biometricLock: this.biometricLock, privacyBlur: this.privacyBlur, blurName: this.blurName,
                    chatPlacement: this.chatPlacement, dashboardWidgets: this.dashboardWidgets, transitConfig: this.transitConfig
                }
            };
            const jsonString = JSON.stringify(exportData, null, 2);
            const filename = `studentplus_zaloha_${this.getLocalDateString(new Date())}.json`;

            if (typeof window !== 'undefined' && (window as any).AndroidApp?.downloadFile) {
                const base64Json = btoa(unescape(encodeURIComponent(jsonString)));
                (window as any).AndroidApp.downloadFile(filename, 'application/json', base64Json);
                this.addToast('Záloha stažena', 'success');
            } else {
                const blob = new Blob([jsonString], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                a.click();
                URL.revokeObjectURL(url);
                this.addToast('Záloha stažena', 'success');
            }
        }

        importSettings(event: Event) {
            const file = (event.target as HTMLInputElement).files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const parsed = JSON.parse(e.target?.result as string);
                    if (parsed.customWeights) {
                        this.customWeights = parsed.customWeights;
                        localStorage.setItem(`bakaCustomWeights_${this.getCurrentAccountId()}`, JSON.stringify(this.customWeights));
                    }
                    if (parsed.settings) {
                        this.lightMode = parsed.settings.lightMode ?? this.lightMode;
                        this.amoledMode = parsed.settings.amoledMode ?? this.amoledMode;
                        this.autoLoginEnabled = parsed.settings.autoLoginEnabled ?? this.autoLoginEnabled;
                        this.notifMarks = parsed.settings.notifMarks ?? this.notifMarks;
                        this.notifTasks = parsed.settings.notifTasks ?? this.notifTasks;
                        this.notifMessages = parsed.settings.notifMessages ?? this.notifMessages;
                        this.notifNextLesson = parsed.settings.notifNextLesson ?? this.notifNextLesson;
                        this.notifNextLessonMinutes = this.normalizeNextLessonMinutes(parsed.settings.notifNextLessonMinutes ?? this.notifNextLessonMinutes);
                        this.notifWeightThreshold = parsed.settings.notifWeightThreshold ?? this.notifWeightThreshold;
                        this.notifQuietHours = parsed.settings.notifQuietHours ?? this.notifQuietHours;
                        const rawImportedTab = parsed.settings.defaultTab ?? this.defaultTab;
                        this.defaultTab = ['dashboard', 'marks', 'homeworks'].includes(rawImportedTab) ? rawImportedTab : 'dashboard';
                        this.colorMarks = parsed.settings.colorMarks ?? this.colorMarks;
                        this.defaultMarksView = parsed.settings.defaultMarksView ?? this.defaultMarksView;
                        this.defaultSimWeight = parsed.settings.defaultSimWeight ?? this.defaultSimWeight;
                        this.includePointMarks = parsed.settings.includePointMarks ?? this.includePointMarks;
                        this.biometricLock = parsed.settings.biometricLock ?? this.biometricLock;
                        this.privacyBlur = parsed.settings.privacyBlur ?? this.privacyBlur;
                        this.blurName = parsed.settings.blurName ?? this.blurName;
                        if (typeof parsed.settings.chatPlacement === 'string') {
                            this.chatPlacement = this.normalizeChatPlacement(parsed.settings.chatPlacement);
                        }

                        this.isPrivacyBlurred = this.privacyBlur;
                        this.isNameBlurred = this.blurName;
                        if (parsed.settings.dashboardWidgets) {
                            this.dashboardWidgets = normalizeDashboardWidgets(parsed.settings.dashboardWidgets);
                        }
                        if (parsed.settings.transitConfig) {
                            this.transitConfig = normalizeTransitConfig(parsed.settings.transitConfig);
                        }

                        this.saveSettings();
                    }
                    if (parsed.accounts && Array.isArray(parsed.accounts)) {
                        let currentAccs = [];
                        try { currentAccs = JSON.parse(localStorage.getItem('bakaAccounts') || '[]'); } catch(e){}
                        parsed.accounts.forEach((importedAcc: any) => {
                            if (!currentAccs.find((a: any) => a.id === importedAcc.id)) currentAccs.push(importedAcc);
                        });
                            localStorage.setItem('bakaAccounts', JSON.stringify(currentAccs));
                            this.storedAccounts = currentAccs;
                    }
                    if (parsed.primaryAccountId) {
                        this.primaryAccountId = parsed.primaryAccountId;
                        localStorage.setItem('primaryAccountId', parsed.primaryAccountId);
                    }
                    this.addToast('Záloha obnovena', 'success');
                    setTimeout(() => location.reload(), 1000);
                } catch (err) {
                    this.addToast('Chybný soubor zálohy', 'error');
                }
            };
            reader.readAsText(file);
        }

        processBackupData(parsed: any) {
            if (parsed.customWeights) {
                this.customWeights = parsed.customWeights;
                try {
                    localStorage.setItem(`bakaCustomWeights_${this.getCurrentAccountId()}`, JSON.stringify(this.customWeights));
                } catch (e) {
                    console.warn("Nepodařilo se uložit customWeights:", e);
                }
            }

            if (parsed.settings) {
                this.lightMode = parsed.settings.lightMode ?? this.lightMode;
                this.amoledMode = parsed.settings.amoledMode ?? this.amoledMode;
                this.autoLoginEnabled = parsed.settings.autoLoginEnabled ?? this.autoLoginEnabled;
                this.notifMarks = parsed.settings.notifMarks ?? this.notifMarks;
                this.notifTasks = parsed.settings.notifTasks ?? this.notifTasks;
                this.notifMessages = parsed.settings.notifMessages ?? this.notifMessages;
                this.notifNextLesson = parsed.settings.notifNextLesson ?? this.notifNextLesson;
                this.notifNextLessonMinutes = this.normalizeNextLessonMinutes(parsed.settings.notifNextLessonMinutes ?? this.notifNextLessonMinutes);
                this.notifWeightThreshold = parsed.settings.notifWeightThreshold ?? this.notifWeightThreshold;
                this.notifQuietHours = parsed.settings.notifQuietHours ?? this.notifQuietHours;
                const rawBackupTab = parsed.settings.defaultTab ?? this.defaultTab;
                this.defaultTab = ['dashboard', 'marks', 'homeworks'].includes(rawBackupTab) ? rawBackupTab : 'dashboard';
                this.colorMarks = parsed.settings.colorMarks ?? this.colorMarks;
                this.defaultMarksView = parsed.settings.defaultMarksView ?? this.defaultMarksView;
                this.defaultSimWeight = parsed.settings.defaultSimWeight ?? this.defaultSimWeight;
                this.includePointMarks = parsed.settings.includePointMarks ?? this.includePointMarks;
                this.biometricLock = parsed.settings.biometricLock ?? this.biometricLock;
                this.privacyBlur = parsed.settings.privacyBlur ?? this.privacyBlur;
                this.blurName = parsed.settings.blurName ?? this.blurName;
                if (typeof parsed.settings.chatPlacement === 'string') {
                    this.chatPlacement = this.normalizeChatPlacement(parsed.settings.chatPlacement);
                }

                this.isPrivacyBlurred = this.privacyBlur;
                this.isNameBlurred = this.blurName;
                if (parsed.settings.dashboardWidgets) {
                    this.dashboardWidgets = normalizeDashboardWidgets(parsed.settings.dashboardWidgets);
                }
                if (parsed.settings.transitConfig) {
                    this.transitConfig = normalizeTransitConfig(parsed.settings.transitConfig);
                }

                this.saveSettings();
            }

            if (parsed.accounts && Array.isArray(parsed.accounts)) {
                let currentAccs = [];
                try {
                    currentAccs = JSON.parse(localStorage.getItem('bakaAccounts') || '[]');
                } catch(e) {
                    currentAccs = [];
                }

                parsed.accounts.forEach((importedAcc: any) => {
                    if (!currentAccs.find((a: any) => a.id === importedAcc.id)) {
                        currentAccs.push(importedAcc);
                    }
                });

                try {
                    localStorage.setItem('bakaAccounts', JSON.stringify(currentAccs));
                    this.storedAccounts = [...currentAccs];
                } catch (e) {
                    this.addToast('Málo místa v úložišti pro účty', 'error');
                }
            }

            if (parsed.primaryAccountId) {
                this.primaryAccountId = parsed.primaryAccountId;
                try {
                    localStorage.setItem('primaryAccountId', parsed.primaryAccountId);
                } catch (e) {
                    console.warn("Nepodařilo se uložit primaryAccountId:", e);
                }
            }

            this.addToast('Záloha úspěšně obnovena', 'success');
        }

        handleBackupLoaded(base64Data: string | null) {
            if (!base64Data) {
                this.addToast('Nepodařilo se načíst soubor', 'error');
                return;
            }

            try {
                const jsonStr = decodeURIComponent(escape(atob(base64Data)));
                const parsed = JSON.parse(jsonStr);
                this.processBackupData(parsed);
            } catch (err) {
                console.error('Import parse error:', err);
                this.addToast('Chybný nebo poškozený soubor zálohy', 'error');
            }
        }

        clearCache() {
            const accId = this.getCurrentAccountId();
            localStorage.removeItem(`cachedDashboardData_${accId}`);
            localStorage.removeItem(`cachedTimetables_${accId}`);
            localStorage.removeItem(`cachedHistory_${accId}`);
            this.addToast('Mezipaměť vymazána', 'success');
            setTimeout(() => location.reload(), 800);
        }

        getMarkColor(grade: string, isPoints: boolean) {
            if (!this.colorMarks) return this.lightMode ? 'text-slate-900' : 'text-white';
            if (isPoints) return this.lightMode ? 'text-sky-600' : 'text-sky-400';
            const val = parseFloat(grade.replace(',', '.').replace('-', '.5'));
            if (isNaN(val)) return this.lightMode ? 'text-slate-500' : 'text-zinc-400';
            if (val <= 1.5) return this.lightMode ? 'text-emerald-600' : 'text-emerald-400';
            if (val <= 2.5) return this.lightMode ? 'text-green-600' : 'text-green-400';
            if (val <= 3.5) return this.lightMode ? 'text-amber-600' : 'text-amber-400';
            if (val <= 4.5) return this.lightMode ? 'text-orange-600' : 'text-orange-400';
            return this.lightMode ? 'text-rose-600' : 'text-red-400';
        }

        setCustomWeight(mark: any, weight: number) {
            if (!weight || weight <= 0) return;
            const key = `${mark.subjectName}_${mark.desc}_${mark.date}`;
            this.customWeights[key] = weight;
            localStorage.setItem(`bakaCustomWeights_${this.getCurrentAccountId()}`, JSON.stringify(this.customWeights));
        }

        loadAccounts() {
            try {
                const accs = JSON.parse(localStorage.getItem('bakaAccounts') || '[]');
                if (Array.isArray(accs)) {
                    this.storedAccounts = accs;
                }
            } catch(e) {}
        }

        updateAccountData(userObj: any) {
            const parsedName = userObj?.displayName || userObj?.FullName?.split(',')[0].trim() || '';
            const curId = this.getCurrentAccountId();
            if (!curId || !parsedName) return;
            const accs = Array.isArray(this.storedAccounts) ? [...this.storedAccounts] : [];
            const accIndex = accs.findIndex((a: any) => a.id === curId);
            if (accIndex !== -1) {
                accs[accIndex] = {
                    ...accs[accIndex],
                    name: parsedName,
                    className: userObj?.Class?.Abbrev || userObj?.cleanClass || accs[accIndex].className || ''
                };
                this.storedAccounts = accs;
                localStorage.setItem('bakaAccounts', JSON.stringify(accs));
            }
        }

        addNewAccount() {
            haptic('light');
            this.showAccountSwitcher = false;
            this.showLinkBakalariModal = true;
        }

        private createDefaultNotifPrefs(): AccountNotifPrefs {
            return {
                enabled: true,
                notifMarks: true,
                notifTasks: true,
                notifMessages: true,
                notifNextLesson: false,
                notifNextLessonMinutes: 10,
                notifWeightThreshold: 1,
                notifQuietHours: false
            };
        }

        private normalizeNotifPrefs(raw: any): AccountNotifPrefs {
            const def = this.createDefaultNotifPrefs();
            if (!raw || typeof raw !== 'object') return def;
            const wt = Number(raw.notifWeightThreshold);
            return {
                enabled: raw.enabled !== false,
                notifMarks: raw.notifMarks !== false,
                notifTasks: raw.notifTasks !== false,
                notifMessages: raw.notifMessages !== false,
                notifNextLesson: raw.notifNextLesson === true,
                notifNextLessonMinutes: this.normalizeNextLessonMinutes(raw.notifNextLessonMinutes ?? def.notifNextLessonMinutes),
                notifWeightThreshold: Number.isFinite(wt) && wt >= 1 && wt <= 100 ? wt : def.notifWeightThreshold,
                notifQuietHours: raw.notifQuietHours === true
            };
        }

        private getDeviceNotifMap(): Record<string, boolean> {
            if (typeof window === 'undefined') return {};
            try {
                const raw = localStorage.getItem('deviceAccountNotifs');
                if (!raw) return {};
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : {};
            } catch {
                return {};
            }
        }

        private getDeviceNotifPrefsMap(): Record<string, AccountNotifPrefs> {
            if (typeof window === 'undefined') return {};
            try {
                const raw = localStorage.getItem('deviceAccountNotifPrefs');
                if (!raw) return {};
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object') return {};
                const out: Record<string, AccountNotifPrefs> = {};
                for (const [k, v] of Object.entries(parsed)) {
                    const nk = String(k || '').trim().toLowerCase();
                    if (nk && v && typeof v === 'object') {
                        out[nk] = this.normalizeNotifPrefs(v);
                    }
                }
                return out;
            } catch {
                return {};
            }
        }

        private saveDeviceNotifPrefsMap(map: Record<string, AccountNotifPrefs>) {
            if (typeof window === 'undefined') return;
            try {
                localStorage.setItem('deviceAccountNotifPrefs', JSON.stringify(map));
            } catch {}
            const legacyMap = this.getDeviceNotifMap();
            for (const [k, v] of Object.entries(map)) {
                legacyMap[k] = v.enabled !== false;
            }
            try {
                localStorage.setItem('deviceAccountNotifs', JSON.stringify(legacyMap));
            } catch {}
        }

        private resolveAccountNotifStorageKey(userId?: string, schoolAccountId?: string): string {
            const explicitUser = (userId || '').trim().toLowerCase();
            if (explicitUser) return explicitUser;
            const currentUser = (this.centralUser?.id || '').trim().toLowerCase();
            if (currentUser) return currentUser;
            if (typeof window !== 'undefined') {
                const tok = this.getSessionToken();
                const matched = (this.centralAccounts || []).find((a: any) => tok && a.token === tok);
                if (matched?.userId) return String(matched.userId).trim().toLowerCase();
            }
            const rawSchool = (schoolAccountId || this.getCurrentAccountId() || '').trim().toLowerCase();
            if (!rawSchool) return '';
            return rawSchool.includes('::') ? rawSchool.split('::')[0] : rawSchool;
        }

        private removeAccountNotifPrefsKeys(userId?: string, schoolAccountId?: string) {
            if (typeof window === 'undefined') return;
            const keysToRemove = new Set<string>();
            const uKey = (userId || '').trim().toLowerCase();
            const sKey = (schoolAccountId || '').trim().toLowerCase();
            if (uKey) keysToRemove.add(uKey);
            if (sKey) keysToRemove.add(sKey);
            if (keysToRemove.size === 0) return;

            const prefsMap = this.getDeviceNotifPrefsMap();
            for (const k of Object.keys(prefsMap)) {
                if (keysToRemove.has(k.toLowerCase()) || (uKey && k.toLowerCase().startsWith(`${uKey}::`))) {
                    delete prefsMap[k];
                }
            }
            try {
                localStorage.setItem('deviceAccountNotifPrefs', JSON.stringify(prefsMap));
            } catch {}

            const legacyMap = this.getDeviceNotifMap();
            for (const k of Object.keys(legacyMap)) {
                if (keysToRemove.has(k.toLowerCase()) || (uKey && k.toLowerCase().startsWith(`${uKey}::`))) {
                    delete legacyMap[k];
                }
            }
            try {
                localStorage.setItem('deviceAccountNotifs', JSON.stringify(legacyMap));
            } catch {}

            this.notifPrefsVersion++;
            this.syncNativeSettings();
        }

        getAccountNotifPrefs(userId?: string, schoolAccountId?: string): AccountNotifPrefs {
            const map = this.getDeviceNotifPrefsMap();
            const key = this.resolveAccountNotifStorageKey(userId, schoolAccountId);
            const normSchool = (schoolAccountId || '').trim().toLowerCase();

            if (key && map[key]) return this.normalizeNotifPrefs(map[key]);
            if (normSchool && map[normSchool]) return this.normalizeNotifPrefs(map[normSchool]);

            const next = this.createDefaultNotifPrefs();
            const legacyMap = this.getDeviceNotifMap();
            for (const [lk, lEnabled] of Object.entries(legacyMap)) {
                const nlk = lk.trim().toLowerCase();
                if (lEnabled === false && ((key && nlk === key) || (normSchool && nlk === normSchool))) {
                    next.enabled = false;
                }
            }

            let seededFromLegacyGlobals = false;
            if (typeof window !== 'undefined' && key && localStorage.getItem('deviceAccountNotifPrefsMigrated') !== '1') {
                const hasAnyLegacyKey = [
                    'notifMarks',
                    'notifTasks',
                    'notifMessages',
                    'notifNextLesson',
                    'notifNextLessonMinutes',
                    'notifWeightThreshold',
                    'notifQuietHours'
                ].some((k) => localStorage.getItem(k) !== null);
                if (hasAnyLegacyKey) {
                    if (localStorage.getItem('notifMarks') !== null) next.notifMarks = localStorage.getItem('notifMarks') !== 'false';
                    if (localStorage.getItem('notifTasks') !== null) next.notifTasks = localStorage.getItem('notifTasks') !== 'false';
                    if (localStorage.getItem('notifMessages') !== null) next.notifMessages = localStorage.getItem('notifMessages') !== 'false';
                    if (localStorage.getItem('notifNextLesson') !== null) next.notifNextLesson = localStorage.getItem('notifNextLesson') === 'true';
                    if (localStorage.getItem('notifNextLessonMinutes') !== null) {
                        next.notifNextLessonMinutes = this.normalizeNextLessonMinutes(localStorage.getItem('notifNextLessonMinutes') || '10');
                    }
                    if (localStorage.getItem('notifWeightThreshold') !== null) {
                        const wt = parseFloat(localStorage.getItem('notifWeightThreshold') || '1');
                        next.notifWeightThreshold = Number.isFinite(wt) && wt >= 1 && wt <= 100 ? wt : 1;
                    }
                    if (localStorage.getItem('notifQuietHours') !== null) next.notifQuietHours = localStorage.getItem('notifQuietHours') === 'true';
                    seededFromLegacyGlobals = true;
                }
                localStorage.setItem('deviceAccountNotifPrefsMigrated', '1');
            }

            if (typeof window !== 'undefined' && key && (seededFromLegacyGlobals || next.enabled === false)) {
                map[key] = next;
                this.saveDeviceNotifPrefsMap(map);
            }

            return next;
        }

        isCentralAccountNotificationsEnabled(userId: string, schoolAccountId?: string): boolean {
            void this.notifPrefsVersion;
            return this.getAccountNotifPrefs(userId, schoolAccountId).enabled !== false;
        }

        loadAccountNotificationPrefs(userId = this.centralUser?.id || '', schoolAccountId = this.getCurrentAccountId() || '') {
            if (typeof window === 'undefined') return;
            if (this.isGuest) {
                const def = this.createDefaultNotifPrefs();
                this.notifEnabled = false;
                this.notifMarks = def.notifMarks;
                this.notifTasks = def.notifTasks;
                this.notifMessages = def.notifMessages;
                this.notifNextLesson = def.notifNextLesson;
                this.notifNextLessonMinutes = def.notifNextLessonMinutes;
                this.notifWeightThreshold = def.notifWeightThreshold;
                this.notifQuietHours = def.notifQuietHours;
                this.notifPrefsVersion++;
                return;
            }
            const prefs = this.getAccountNotifPrefs(userId, schoolAccountId);
            this.notifEnabled = prefs.enabled !== false;
            this.notifMarks = prefs.notifMarks;
            this.notifTasks = prefs.notifTasks;
            this.notifMessages = prefs.notifMessages;
            this.notifNextLesson = this.normalizeNextLessonMinutes(prefs.notifNextLessonMinutes) > 0 ? prefs.notifNextLesson : false;
            this.notifNextLessonMinutes = this.normalizeNextLessonMinutes(prefs.notifNextLessonMinutes);
            this.notifWeightThreshold = prefs.notifWeightThreshold;
            this.notifQuietHours = prefs.notifQuietHours;
            this.notifPrefsVersion++;
        }

        saveCurrentAccountNotificationPrefs() {
            if (typeof window === 'undefined') return;
            const key = this.resolveAccountNotifStorageKey();
            const schoolId = this.getCurrentAccountId() || '';
            const normThreshold = Number(this.notifWeightThreshold);
            const entry: AccountNotifPrefs = {
                enabled: this.notifEnabled !== false,
                notifMarks: this.notifMarks,
                notifTasks: this.notifTasks,
                notifMessages: this.notifMessages,
                notifNextLesson: this.notifNextLesson,
                notifNextLessonMinutes: this.normalizeNextLessonMinutes(this.notifNextLessonMinutes),
                notifWeightThreshold: Number.isFinite(normThreshold) && normThreshold >= 1 && normThreshold <= 100 ? normThreshold : 1,
                notifQuietHours: this.notifQuietHours
            };
            this.notifNextLessonMinutes = entry.notifNextLessonMinutes;
            this.notifWeightThreshold = entry.notifWeightThreshold;

            if (key) {
                const map = this.getDeviceNotifPrefsMap();
                map[key] = entry;
                const normSchool = schoolId.trim().toLowerCase();
                if (normSchool && normSchool !== key && map[normSchool]) {
                    delete map[normSchool];
                }
                localStorage.setItem('deviceAccountNotifPrefsMigrated', '1');
                this.saveDeviceNotifPrefsMap(map);
                if (normSchool && normSchool !== key) {
                    const legacy = this.getDeviceNotifMap();
                    legacy[normSchool] = entry.enabled;
                    try {
                        localStorage.setItem('deviceAccountNotifs', JSON.stringify(legacy));
                    } catch {}
                }
            }

            if (Array.isArray(this.storedAccounts) && this.storedAccounts.length > 0) {
                const updated = this.storedAccounts.map((a: any, idx: number) =>
                    idx === 0 || (schoolId && a.id === schoolId)
                        ? { ...a, notificationsEnabled: entry.enabled }
                        : a
                );
                this.storedAccounts = updated;
                try {
                    localStorage.setItem('bakaAccounts', JSON.stringify(updated));
                } catch {}
            }

            this.notifPrefsVersion++;
            this.syncNativeSettings();
        }

        private buildNativeAccountNotifPrefsMap(): Record<string, AccountNotifPrefs> {
            const nativeMap: Record<string, AccountNotifPrefs> = {};
            const stored = this.getDeviceNotifPrefsMap();
            for (const [k, v] of Object.entries(stored)) {
                nativeMap[k.toLowerCase()] = this.normalizeNotifPrefs(v);
            }

            const registerPair = (uid?: string, sid?: string) => {
                const nu = (uid || '').trim().toLowerCase();
                const ns = (sid || '').trim().toLowerCase();
                if (!nu && !ns) return;
                const prefs = this.getAccountNotifPrefs(nu, ns);
                if (nu) nativeMap[nu] = prefs;
                if (ns) nativeMap[ns] = prefs;
            };

            for (const cAcc of (this.centralAccounts || [])) {
                registerPair(cAcc?.userId, cAcc?.linkedSchool?.id);
            }
            if (this.centralUser?.id) {
                registerPair(this.centralUser.id, this.getCurrentAccountId() || this.storedAccounts?.[0]?.id);
            } else if (this.getCurrentAccountId()) {
                registerPair('', this.getCurrentAccountId());
            }
            for (const acc of (this.storedAccounts || [])) {
                registerPair('', acc?.id);
            }

            return nativeMap;
        }

        getDisabledNotificationAccountIds(): string[] {
            const disabledSet = new Set<string>();
            const nativeMap = this.buildNativeAccountNotifPrefsMap();
            for (const [id, prefs] of Object.entries(nativeMap)) {
                if (id && prefs.enabled === false) {
                    disabledSet.add(id);
                }
            }
            const legacyMap = this.getDeviceNotifMap();
            for (const [id, enabled] of Object.entries(legacyMap)) {
                const nid = (id || '').trim().toLowerCase();
                if (nid && enabled === false) {
                    disabledSet.add(nid);
                }
            }
            for (const acc of (this.storedAccounts || [])) {
                const nid = (acc?.id || '').trim().toLowerCase();
                if (nid && acc.notificationsEnabled === false) {
                    disabledSet.add(nid);
                }
            }
            return Array.from(disabledSet);
        }

        syncNativeSettings() {
            if (typeof window === 'undefined' || !(window as any).AndroidApp?.syncSettings) return;
            try {
                (window as any).AndroidApp.syncSettings(JSON.stringify({
                    activeUserId: this.centralUser?.id || '',
                    activeAccountId: this.getCurrentAccountId() || '',
                    notifEnabled: this.notifEnabled,
                    notifMarks: this.notifMarks,
                    notifTasks: this.notifTasks,
                    notifMessages: this.notifMessages,
                    notifNextLesson: this.notifNextLesson,
                    notifNextLessonMinutes: this.notifNextLessonMinutes,
                    notifWeightThreshold: this.notifWeightThreshold,
                    notifQuietHours: this.notifQuietHours,
                    accountNotifPrefs: JSON.stringify(this.buildNativeAccountNotifPrefsMap()),
                    disabledAccountNotifs: JSON.stringify(this.getDisabledNotificationAccountIds()),
                    disabledAccountSync: JSON.stringify([])
                }));
            } catch {}
        }

        private getLocalAccountNotifEnabled(accountId: string): boolean {
            if (!accountId) return true;
            return this.getAccountNotifPrefs('', accountId).enabled !== false;
        }

        toggleCentralAccountNotifications(userId: string, schoolAccountId?: string, label?: string) {
            haptic('light');
            const key = this.resolveAccountNotifStorageKey(userId, schoolAccountId);
            if (!key) return;

            const current = this.getAccountNotifPrefs(userId, schoolAccountId);
            const nextEnabled = !current.enabled;
            const updated: AccountNotifPrefs = { ...current, enabled: nextEnabled };

            const map = this.getDeviceNotifPrefsMap();
            map[key] = updated;
            const normSchool = (schoolAccountId || '').trim().toLowerCase();
            if (normSchool && normSchool !== key && map[normSchool]) {
                delete map[normSchool];
            }
            localStorage.setItem('deviceAccountNotifPrefsMigrated', '1');
            this.saveDeviceNotifPrefsMap(map);

            if (normSchool && normSchool !== key) {
                const legacy = this.getDeviceNotifMap();
                legacy[normSchool] = nextEnabled;
                try {
                    localStorage.setItem('deviceAccountNotifs', JSON.stringify(legacy));
                } catch {}
            }

            const activeKey = this.resolveAccountNotifStorageKey();
            if (activeKey && activeKey === key) {
                this.notifEnabled = nextEnabled;
                if (Array.isArray(this.storedAccounts) && this.storedAccounts.length > 0) {
                    const accs = this.storedAccounts.map((a: any, idx: number) =>
                        idx === 0 || (schoolAccountId && a.id === schoolAccountId)
                            ? { ...a, notificationsEnabled: nextEnabled }
                            : a
                    );
                    this.storedAccounts = accs;
                    try {
                        localStorage.setItem('bakaAccounts', JSON.stringify(accs));
                    } catch {}
                }
            }

            this.notifPrefsVersion++;
            this.syncNativeSettings();

            const targetName = label || 'účet';
            this.addToast(
                nextEnabled
                    ? `Notifikace pro ${targetName} na tomto zařízení zapnuty`
                    : `Notifikace pro ${targetName} na tomto zařízení ztlumeny`,
                'info'
            );
        }

        private applyServerAccountSettings(accountId: string, accountSettings: any, expectedMutationSeq?: number) {
            if (!accountSettings || !Array.isArray(this.storedAccounts)) return;
            const accIdx = this.storedAccounts.findIndex((a: any) => a.id === accountId);
            if (accIdx === -1) return;

            const srvSyncSettings = typeof accountSettings.syncSettingsEnabled === 'boolean'
                ? accountSettings.syncSettingsEnabled
                : true;

            if (this.storedAccounts[accIdx].syncSettingsEnabled !== srvSyncSettings) {
                this.storedAccounts[accIdx].syncSettingsEnabled = srvSyncSettings;
                if (typeof window !== 'undefined') {
                    localStorage.setItem('bakaAccounts', JSON.stringify(this.storedAccounts));
                }
            }

            if (
                srvSyncSettings &&
                accountSettings.settings &&
                typeof accountSettings.settings === 'object' &&
                this.settingsSyncTimeout === null &&
                !this.settingsSyncInFlight &&
                (expectedMutationSeq === undefined || expectedMutationSeq === this.settingsMutationSeq)
            ) {
                this.applyLocalSettingsObject(accountSettings.settings, { persist: true });
            }
        }

        toggleAccountNotifications(accountId: string) {
            const accs = Array.isArray(this.storedAccounts) ? this.storedAccounts : [];
            const acc = accs.find((a: any) => a.id === accountId);
            const label = acc?.name || acc?.username || this.centralUser?.displayName || this.centralUser?.username || 'školní účet';
            this.toggleCentralAccountNotifications(this.centralUser?.id || '', accountId, label);
        }

        toggleAccountSync(accountId: string) {
            haptic('light');
            let accs = Array.isArray(this.storedAccounts) ? [...this.storedAccounts] : [];
            const idx = accs.findIndex((a: any) => a.id === accountId);
            if (idx === -1) return;

            const current = accs[idx].syncSettingsEnabled !== false;
            accs[idx].syncSettingsEnabled = !current;
            this.storedAccounts = accs;
            localStorage.setItem('bakaAccounts', JSON.stringify(accs));
            if (accs[idx].syncSettingsEnabled) {
                this.settingsMutationSeq++;
                this.saveSettings({ skipServerSync: true });
            } else {
                this.cancelPendingSettingsSync();
                this.syncNativeSettings();
            }

            fetch(`${API_BASE}/api/account/settings`, {
                method: 'POST',
                headers: this.getAuthHeaders({ accountId, json: true }),
                body: JSON.stringify({
                    syncSettingsEnabled: accs[idx].syncSettingsEnabled,
                    ...(accs[idx].syncSettingsEnabled ? { settings: this.buildSyncSettingsPayload() } : {})
                })
            }).catch(() => {});

            this.addToast(
                accs[idx].syncSettingsEnabled
                    ? `Synchronizace nastavení pro ${accs[idx].name || accs[idx].username} zapnuta`
                    : `Synchronizace nastavení pro ${accs[idx].name || accs[idx].username} vypnuta`,
                'info'
            );
        }

        checkNextLessonNotification() {
            if (!this.notifEnabled || !this.notifNextLesson) return;
            const activeAccId = this.getCurrentAccountId();
            if (activeAccId && !this.getLocalAccountNotifEnabled(activeAccId)) return;
            const now = new Date();
            if (this.notifQuietHours && (now.getHours() >= 22 || now.getHours() < 6)) return;
            const dayOfWeek = now.getDay();
            if (dayOfWeek === 0 || dayOfWeek === 6) return;

            const timetableData = this.data?.timetable || this.timetablesCache['actual_0'];
            if (!timetableData || !Array.isArray(timetableData)) return;

            const todayDay = timetableData.find((d: any) => {
                if (d?.date) return this.isSameDay(d.date, now);
                const days = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
                return (d?.dayName || '').toLowerCase().startsWith(days[dayOfWeek]);
            });

            if (!todayDay || !Array.isArray(todayDay.hours)) return;

            const currentMinutes = now.getHours() * 60 + now.getMinutes();

            const leadMinutes = this.normalizeNextLessonMinutes(this.notifNextLessonMinutes);

            for (const h of todayDay.hours) {
                if (h.isEmpty || h.isCanceled || this.isHourCanceled(h) || !h.beginTime) continue;
                const [bh, bm] = h.beginTime.split(':').map(Number);
                if (isNaN(bh) || isNaN(bm)) continue;

                const lessonStartMinutes = bh * 60 + bm;
                const diffMinutes = lessonStartMinutes - currentMinutes;

                if (diffMinutes >= 0 && diffMinutes <= leadMinutes) {
                    const todayStr = this.getLocalDateString(now);
                    const notifKey = `${todayStr}_${h.hour}_${h.subject || h.subjectName || ''}`;
                    if (this.lastNotifiedLessonKey === notifKey) return;
                    this.lastNotifiedLessonKey = notifKey;

                    const subj = h.subject || h.subjectName || 'Výuka';
                    const roomInfo = h.room ? ` (učebna ${h.room})` : '';
                    const teacherInfo = (h.teacher || h.teacherName) ? ` • ${h.teacher || h.teacherName}` : '';
                    const changeInfo = h.change ? ` • ${h.change.Description || 'Změna'}` : '';
                    const timeRange = `${h.beginTime} – ${h.endTime || ''}`;

                    const title = `Další hodina: ${subj}${roomInfo}`;
                    const body = `${timeRange}${teacherInfo}${changeInfo}`;

                    if (typeof window !== 'undefined' && (window as any).AndroidApp?.showNotification) {
                        (window as any).AndroidApp.showNotification(title, body, 'baka_timetable');
                    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                        try {
                            new Notification(title, { body, icon: '/favicon.png' });
                        } catch {}
                    }

                    if (this.isUnlocked && document.visibilityState === 'visible') {
                        this.addToast(title, 'info');
                    }
                    return;
                }
            }
        }

        async switchAccount(acc: any, options?: { skipTabReset?: boolean; skipFetch?: boolean; immediate?: boolean }) {
            haptic('light');
            this.currentFetchId++;
            this.showAccountSwitcher = false;
            this.selectedHourIndex = null;
            this.selectedMessage = null;
            this.selectedMark = null;
            this.selectedCertificate = null;
            this.showCertificates = false;
            this.showNewMessageModal = false;
            this.addToast(`Přepnuto na ${acc.name || acc.username}`, "info");

            const applySwitch = async () => {
                this.loading = true;
                if (!options?.skipTabReset) {
                    this.switchTab(this.defaultTab);
                }
                this.noticeboardMessages = [];
                this.noticeboardFetched = false;
                this.teachingHistory = {};
                this.timetablesCache = {};

                this.activeAccountId = acc.id;
                localStorage.setItem('activeAccountId', acc.id);
                this.syncNativeSettings();

                this.data = null;
                if (!options?.skipFetch) {
                    await this.fetchData();
                }
            };

            if (options?.immediate) {
                await applySwitch();
                return;
            }

            await new Promise<void>((resolve) => {
                setTimeout(async () => {
                    await applySwitch();
                    resolve();
                }, 180);
            });
        }

        async registerDeviceFcm(tokenOverride?: string) {
            if (typeof window === 'undefined' || this.isGuest) return;
            const prevToken = localStorage.getItem('fcmToken') || '';
            const fcmToken = (tokenOverride || prevToken || '').trim();
            if (!fcmToken || fcmToken.startsWith('native_device_')) return;

            if (tokenOverride && tokenOverride !== prevToken) {
                localStorage.setItem('fcmToken', fcmToken);
            }

            const sessionToken = this.getSessionToken();
            if (!sessionToken) return;

            const deviceId = (window as any).AndroidApp?.getDeviceId?.() || localStorage.getItem('deviceId') || 'web_fallback';
            if (deviceId && deviceId !== 'web_fallback') {
                localStorage.setItem('deviceId', deviceId);
            }

            try {
                await fetch(`${API_BASE}/api/register-device`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({
                        fcmToken,
                        oldToken: tokenOverride && prevToken && prevToken !== fcmToken ? prevToken : undefined,
                        deviceId
                    })
                });
            } catch {}
        }

        syncHashes(type: string, dataToHash: any) {
            if (this.isGuest) return;
            const accountId = this.getCurrentAccountId();
            if (!accountId) return;
            const fcmToken = localStorage.getItem('fcmToken');
            fetch(`${API_BASE}/api/sync-hashes`, {
                method: 'POST',
                headers: this.getAuthHeaders({ accountId, json: true }),
                body: JSON.stringify({ fcmToken, type, data: dataToHash })
            }).catch(()=>{});
        }

        indexMessagesInWorker(msgs?: any[]) {
            if (typeof window === 'undefined') return;
            const list = msgs || [
                ...(this.data?.messages || []),
                ...(this.data?.sentMessages || []),
                ...(this.noticeboardMessages || [])
            ];
            if (!list.length) return;
            const schedule = (cb: (d?: { timeRemaining: () => number }) => void) =>
                'requestIdleCallback' in window
                    ? (window as any).requestIdleCallback(cb, { timeout: 400 })
                    : setTimeout(() => cb({ timeRemaining: () => 4 }), 16);
            const indexed: Record<string, { plainPreview: string; searchKey: string; ts: number }> = {};
            let i = 0;
            const step = (deadline?: { timeRemaining: () => number }) => {
                const start = performance.now();
                while (i < list.length) {
                    const m = list[i++];
                    if (m?.id) {
                        const plainText = stripHtml(String(m.text || ''));
                        indexed[m.id] = {
                            plainPreview: plainText.slice(0, 220),
                            searchKey: normalizeSearch(`${m.subject || m.title || ''} ${m.sender || m.receiver || ''} ${plainText}`),
                            ts: new Date(m.date || m.sentDate || 0).getTime() || 0
                        };
                    }
                    const budget = deadline ? deadline.timeRemaining() : 3 - (performance.now() - start);
                    if (budget <= 1 && i < list.length) {
                        schedule(step);
                        return;
                    }
                }
                this.messageIndex = { ...this.messageIndex, ...indexed };
            };
            setTimeout(() => schedule(step), 450);
        }

        private scheduleTimetableCacheSave(accountId: string) {
            if (this.isGuest || !accountId) return;
            const run = () => {
                try {
                    localStorage.setItem(`cachedTimetables_${accountId}`, JSON.stringify(this.timetablesCache));
                } catch {}
            };
            if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
                (window as any).requestIdleCallback(run, { timeout: 1200 });
            } else {
                setTimeout(run, 120);
            }
        }

        scheduleCacheSave(accountId: string) {
            if (this.isGuest) return;
            const run = () => {
                try {
                    localStorage.setItem(
                        `cachedDashboardData_${accountId}`,
                        JSON.stringify({
                            data: this.data,
                            newMarksCount: this.newMarksCount,
                            completedTasks: this.completedTasks,
                            confirmedMessages: this.confirmedMessages
                        })
                    );
                } catch {}
            };
            if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
                (window as any).requestIdleCallback(run, { timeout: 1200 });
            } else {
                setTimeout(run, 120);
            }
        }

        loadFromCache(options?: { silent?: boolean; setServerErrorOnMiss?: boolean }): boolean {
            const silent = options?.silent ?? false;
            const setServerErrorOnMiss = options?.setServerErrorOnMiss ?? true;
            const accId = this.getCurrentAccountId();
            const cached = localStorage.getItem(`cachedDashboardData_${accId}`);
            const tCacheStr = localStorage.getItem(`cachedTimetables_${accId}`);
            const hCacheStr = localStorage.getItem(`cachedHistory_${accId}`);
            if (tCacheStr) {
                try { this.timetablesCache = JSON.parse(tCacheStr); } catch {}
            }
            if (hCacheStr) {
                try { this.teachingHistory = JSON.parse(hCacheStr); } catch {}
            }
            if (cached) {
                try {
                    const parsed = JSON.parse(cached);
                    const loadedData = parsed?.data;
                    if (loadedData) {
                        const cacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
                        if (this.timetablesCache[cacheKey]) {
                            loadedData.timetable = this.timetablesCache[cacheKey];
                            this.timetableError = false;
                        }
                        this.data = loadedData;
                        this.newMarksCount = parsed.newMarksCount;
                        this.completedTasks = parsed.completedTasks || [];
                        this.confirmedMessages = parsed.confirmedMessages || [];
                        this.indexMessagesInWorker();
                        if (!silent) {
                            this.addToast("Offline režim.", "info");
                        }
                        return true;
                    }
                } catch {}
            }
            if (setServerErrorOnMiss) {
                this.serverError = true;
            }
            return false;
        }

        async fetchData() {
            const fetchId = ++this.currentFetchId;
            const fetchStartSettingsSeq = this.settingsMutationSeq;
            this.checkStravaStatus();

            const accountId = this.getCurrentAccountId();
            if (!accountId) {
                this.data = null;
                this.loading = false;
                this.loadingTimetable = false;
                return;
            }

            this.loading = true;
            this.serverError = false;
            this.timetableError = false;

            const tCacheStr = localStorage.getItem(`cachedTimetables_${accountId}`);
            if (tCacheStr) {
                try { this.timetablesCache = JSON.parse(tCacheStr); } catch (e) {}
            }

            this.fetchTimetable();
            scheduleAfterAnimation(() => {
                if (fetchId === this.currentFetchId && accountId === this.getCurrentAccountId()) {
                    void this.prefetchNextWeek();
                }
            }, 900);

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000);
            try {
                const [dataRes, newMarksRes] = await Promise.all([
                    fetch(`${API_BASE}/api/dashboard-data`, {
                        headers: this.getAuthHeaders({ accountId }),
                          cache: 'no-store', signal: controller.signal
                    }),
                    fetch(`${API_BASE}/api/marks/new-count`, {
                        headers: this.getAuthHeaders({ accountId }),
                          cache: 'no-store', signal: controller.signal
                    })
                ]);
                clearTimeout(timeoutId);

                if (fetchId !== this.currentFetchId || accountId !== this.getCurrentAccountId()) return;

                if (dataRes.status === 401 || newMarksRes.status === 401) {
                    const failedRes = dataRes.status === 401 ? dataRes : newMarksRes;
                    await this.handleUnauthorizedResponse(failedRes);
                    throw new Error("Auth failed");
                }
                if (dataRes.status === 404) {
                    this.data = null;
                    return;
                }
                if (!dataRes.ok || !newMarksRes.ok) throw new Error("Server error");

                const result = await dataRes.json();
                const newMarksData = await newMarksRes.json();

                const currentCacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
                if (this.data?.timetable) {
                    result.timetable = this.data.timetable;
                } else if (this.timetablesCache[currentCacheKey]) {
                    result.timetable = this.timetablesCache[currentCacheKey];
                }

                const cached = localStorage.getItem(`cachedDashboardData_${accountId}`);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    this.completedTasks = parsed.completedTasks || [];
                    this.confirmedMessages = parsed.confirmedMessages || [];
                }
                if (Array.isArray(result.homeworksList)) {
                    this.completedTasks = this._reconcileCompletedTasks(result.homeworksList);
                }
                if (result.messages) {
                    result.unreadMessages = result.messages.filter((m: any) => m.unread || (m.canConfirm && !m.confirmed && !this.confirmedMessages.includes(m.id))).length;
                }

                this.data = result;
                this.serverError = false;
                if (result?.provider === 'edupage' && result?.hasEdupageCanteenHint === true) {
                    this.edupageCanteenAvailable = true;
                    if (!this.isStravaLinked) this.stravaSource = 'edupage';
                }
                this.newMarksCount = newMarksData.count || 0;
                this.updateAccountData(result.user);
                this.lastFetchTime = Date.now();
                if (result.accountSettings) {
                    this.applyServerAccountSettings(accountId, result.accountSettings, fetchStartSettingsSeq);
                }
                this.syncAutoTransitMode();
                if (this.transitConfig.enabled && this.transitConfig.fromStop && this.transitConfig.toStop) {
                    this.fetchTransitConnections();
                }

                this.indexMessagesInWorker();
                this.scheduleCacheSave(accountId);

            } catch (e) {
                clearTimeout(timeoutId);
                if (fetchId !== this.currentFetchId) return;

                if ((e as any).message === "Auth failed") return;

                const hasCache = this.loadFromCache({ silent: true, setServerErrorOnMiss: false });
                const hasDashboardData = Boolean(this.data && (this.data.user || Array.isArray(this.data.marks)));
                if (!hasCache && !hasDashboardData) {
                    this.serverError = true;
                } else if (document.visibilityState === 'visible') {
                    if ((e as any).name === 'AbortError') {
                        this.addToast("Server neodpověděl včas – zobrazena uložená data", "info");
                    } else {
                        this.addToast("Offline režim – zobrazena uložená data", "info");
                    }
                }
            } finally {
                if (fetchId === this.currentFetchId) {
                    this.loading = false;
                }
            }
        }

        fetchTimetable(isSilent = false) {
            const accountId = this.getCurrentAccountId();
            if (!accountId) {
                this.loadingTimetable = false;
                this.timetableError = false;
                return Promise.resolve();
            }
            const cacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
            const cachedWeek = this.timetablesCache[cacheKey];

            this.timetableError = false;
            if (!isSilent) {
                this.loadingTimetable = true;
            }

            if (this.timetableAbortController) {
                this.timetableAbortController.abort();
            }
            this.timetableAbortController = new AbortController();
            const controller = this.timetableAbortController;
            const timeoutId = setTimeout(() => controller.abort(), 8000);

            return (async () => {
                try {
                    let url = `${API_BASE}/api/timetable?type=${this.timetableType}`;
                    if (this.timetableType === 'actual') url += `&date=${this.getLocalDateString(this.currentWeekDate)}`;
                    let res = await fetch(url, {
                        headers: this.getAuthHeaders({ accountId }),
                        cache: 'no-store', signal: controller.signal
                    });

                    if (res.status === 401) {
                        if (accountId !== this.getCurrentAccountId()) return;

                        await this.handleUnauthorizedResponse(res);
                        throw new Error("Auth failed");
                    }
                    clearTimeout(timeoutId);

                    if (res.ok) {
                        const newTimetable = await res.json();
                        this.timetablesCache = { ...this.timetablesCache, [cacheKey]: newTimetable };
                        this.scheduleTimetableCacheSave(accountId);

                        const currentCacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
                        if (cacheKey === currentCacheKey && accountId === this.getCurrentAccountId()) {
                            this.timetableError = false;
                            this.data = { ...(this.data || {}), timetable: newTimetable };
                            if (this.timetableType === 'actual' && this.weekOffset === 0 && newTimetable && newTimetable.length > 0) {
                                const firstValid = newTimetable.find((d: any) => d.date);
                                if (firstValid) this.currentWeekDate = new Date(firstValid.date);
                                this.prefetchNextWeek();
                            }
                            this.checkNextLessonNotification();
                            this.syncAutoTransitMode();
                            if (this.transitConfig.enabled && this.transitConfig.fromStop && this.transitConfig.toStop) {
                                this.fetchTransitConnections();
                            }
                        }
                    } else {
                        throw new Error("API error");
                    }
                } catch(e) {
                    clearTimeout(timeoutId);
                    if (accountId !== this.getCurrentAccountId()) return;
                    if (this.timetableAbortController !== controller && (e as any)?.name === 'AbortError') return;

                    const currentCacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
                    if (cacheKey === currentCacheKey) {
                        if (this.timetablesCache[cacheKey]) {
                            this.timetableError = false;
                            this.data = { ...(this.data || {}), timetable: this.timetablesCache[cacheKey] };
                            if (!isSilent && !cachedWeek && document.visibilityState === 'visible') {
                                this.addToast("Zobrazen uložený rozvrh", "info");
                            }
                        } else {
                            this.timetableError = true;
                            if (this.data) {
                                this.data = { ...this.data, timetable: null };
                            }
                            if (!isSilent && document.visibilityState === 'visible') {
                                this.addToast("Rozvrh se nepodařilo načíst", "error");
                            }
                        }
                    }
                } finally {
                    clearTimeout(timeoutId);
                    if (this.timetableAbortController === controller) {
                        this.timetableAbortController = null;
                        const currentCacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
                        if (cacheKey === currentCacheKey && accountId === this.getCurrentAccountId()) {
                            this.loadingTimetable = false;
                        }
                    }
                }
            })();
        }

        dismissUpdateModal() {
            this.showUpdateModal = false;
            this.isUpdating = false;
            if (this.newVersion) {
                this.dismissedUpdateVersion = this.newVersion;
            }
            if (typeof window !== 'undefined') {
                try {
                    localStorage.removeItem('bakaplus_dismissed_update');
                } catch {}
            }
        }

        async checkForUpdates() {
            if (typeof window === 'undefined') return;
            const GITHUB_REPO = 'PianoDev0/BakaPlus';
            const ua = navigator.userAgent;
            const detectedVer = this.getNativeAppVersion();
            let currentVersion: string | null = null;
            if (detectedVer) {
                currentVersion = detectedVer;
            } else if ((window as any).AndroidApp || ua.includes('wv')) {
                currentVersion = '1.0.0';
            } else {
                return;
            }

            const CACHE_KEY = 'bakaplus_latest_version';
            const CACHE_URL_KEY = 'bakaplus_apk_url';
            const CACHE_NOTES_KEY = 'bakaplus_release_notes';

            let latestVersion = localStorage.getItem(CACHE_KEY) || '';
            let apkUrl = localStorage.getItem(CACHE_URL_KEY) || '';
            let notes = localStorage.getItem(CACHE_NOTES_KEY) || '';

            try {
                const response = await fetch(`${API_BASE}/api/app/latest-version`, { cache: 'no-store' });
                if (response.ok) {
                    const data = await response.json();
                    if (data?.ok && data.version) {
                        latestVersion = String(data.version).trim().replace(/^v/i, '');
                        apkUrl = String(data.apkUrl || data.releaseUrl || '');
                        notes = String(data.changelog || '').trim();
                        localStorage.setItem(CACHE_KEY, latestVersion);
                        localStorage.setItem(CACHE_URL_KEY, apkUrl);
                        localStorage.setItem(CACHE_NOTES_KEY, notes);
                    }
                }
            } catch {}

            try {
                localStorage.removeItem('bakaplus_dismissed_update');
            } catch {}

            if (this.dismissedUpdateVersion && this.dismissedUpdateVersion === latestVersion) {
                return;
            }

            if (latestVersion && currentVersion && this.isVersionOlder(currentVersion, latestVersion)) {
                this.newVersion = latestVersion;
                this.downloadUrl = apkUrl || `https://github.com/${GITHUB_REPO}/releases/latest`;
                this.releaseNotes = notes;
                this.isApkAvailable = this.downloadUrl.toLowerCase().endsWith('.apk');
                this.showUpdateModal = true;
            }
        }

        async silentRefresh(): Promise<boolean> {
            if (this.loading || this.isReloading) return false;
            const accountId = this.getCurrentAccountId();
            this.checkStravaStatus();
            if (!accountId) return false;
            if (!this.data || this.serverError) {
                await this.fetchData();
                return !this.serverError;
            }
            const fetchId = ++this.currentFetchId;
            const fetchStartSettingsSeq = this.settingsMutationSeq;

            const timetablePromise = this.fetchTimetable(true);

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 12000);
            try {
                const [dataRes, newMarksRes] = await Promise.all([
                    fetch(`${API_BASE}/api/dashboard-data`, {
                        headers: this.getAuthHeaders({ accountId }),
                        cache: 'no-store', signal: controller.signal
                    }).catch(() => null),
                    fetch(`${API_BASE}/api/marks/new-count`, {
                        headers: this.getAuthHeaders({ accountId }),
                        cache: 'no-store', signal: controller.signal
                    }).catch(() => null)
                ]);
                clearTimeout(timeoutId);
                await timetablePromise;
                if (fetchId !== this.currentFetchId || accountId !== this.getCurrentAccountId()) return false;
                if ((dataRes && dataRes.status === 401) || (newMarksRes && newMarksRes.status === 401)) {
                    const failedRes = (dataRes && dataRes.status === 401) ? dataRes : newMarksRes!;
                    await this.handleUnauthorizedResponse(failedRes);
                    return false;
                }
                if (dataRes && dataRes.ok) {
                    const result = await dataRes.json();

                    const currentCacheKey = this.timetableType === 'permanent' ? 'permanent' : `actual_${this.weekOffset}`;
                    if (this.data?.timetable) {
                        result.timetable = this.data.timetable;
                    } else if (this.timetablesCache[currentCacheKey]) {
                        result.timetable = this.timetablesCache[currentCacheKey];
                    }

                    if (Array.isArray(result.homeworksList)) {
                        this.completedTasks = this._reconcileCompletedTasks(result.homeworksList);
                    }
                    if (result.messages) {
                        result.unreadMessages = result.messages.filter((m: any) => m.unread || (m.canConfirm && !m.confirmed && !this.confirmedMessages.includes(m.id))).length;
                    }
                    this.data = result;
                    if (result?.provider === 'edupage' && result?.hasEdupageCanteenHint === true) {
                        this.edupageCanteenAvailable = true;
                        if (!this.isStravaLinked) this.stravaSource = 'edupage';
                    }
                    if (newMarksRes && newMarksRes.ok) {
                        try {
                            const newMarksData = await newMarksRes.json();
                            this.newMarksCount = newMarksData.count || 0;
                        } catch {}
                    }
                    this.updateAccountData(result.user);
                    this.lastFetchTime = Date.now();

                    if (result.accountSettings) {
                        this.applyServerAccountSettings(accountId, result.accountSettings, fetchStartSettingsSeq);
                    }

                    this.indexMessagesInWorker();
                    this.scheduleCacheSave(accountId);
                    this.checkNextLessonNotification();
                    this.prefetchNextWeek();
                    return true;
                }
                return false;
            } catch (e) {
                clearTimeout(timeoutId);
                return false;
            }
        }

        handleAppResume() {
            this.tickTransitClock(true);
            if (this.loading || this.isReloading || this.isResumeRefreshing || !this.hasLinkedSchoolAccount) return;
            if (!this.data || this.serverError) {
                void this.fetchData();
                return;
            }

            const RESUME_REFRESH_COOLDOWN_MS = 120000;
            const now = Date.now();
            const lastRefreshTs = Math.max(this.lastFetchTime || 0, this.lastResumeAttemptTime || 0);
            if (lastRefreshTs && (now - lastRefreshTs < RESUME_REFRESH_COOLDOWN_MS)) return;

            this.lastResumeAttemptTime = now;
            this.triggerResumeRefreshNow();
        }

        async triggerResumeRefreshNow() {
            if (this.isResumeRefreshing || this.loading || this.isReloading || !this.hasLinkedSchoolAccount) return;
            this.isResumeRefreshing = true;
            try {
                await this.silentRefresh();
            } catch (e) {
            } finally {
                this.isResumeRefreshing = false;
            }
        }

        cancelResumeCountdown() {
            this.resumeCountdown = 0;
        }

        dismissResumeBanner() {
            this.resumeCountdown = 0;
            this.resumeSuccess = false;
        }

        async handleReload() {
            if (this.isReloading || this.reloadCooldown) return;
            this.isReloading = true;
            await this.fetchData();
            this.isReloading = false;
            if (!this.serverError) {
                this.reloadCooldown = true;
                this.addToast("Aktualizováno");
                setTimeout(() => this.reloadCooldown = false, 10000);
            }
        }

        async fetchHistory(force = false) {
            if (!force && Object.keys(this.teachingHistory).length > 0) return;
            if (this.loadingHistory) return;
            const accountId = this.getCurrentAccountId();
            if (!accountId) return;
            this.loadingHistory = true;
            if (force) this.teachingHistory = {};
            try {
                let res = await fetch(`${API_BASE}/api/themes`, {
                    headers: this.getAuthHeaders({ accountId })
                });
                if (res.status === 401) {
                    if (accountId !== this.getCurrentAccountId()) return;

                    await this.handleUnauthorizedResponse(res);
                    throw new Error("Auth failed");
                }
                if (res.ok && res.body) {
                    const stream = res.body.pipeThrough(new TextDecoderStream());
                    const reader = stream.getReader();
                    let buffer = '';
                    while (true) {
                        const { value, done } = await reader.read();
                        if (done) break;
                        if (accountId !== this.getCurrentAccountId()) return;

                        buffer += value;
                        const lines = buffer.split('\n');
                        buffer = lines.pop() || '';
                        for (const line of lines) {
                            if (line.trim()) {
                                try {
                                    const parsedChunk = JSON.parse(line);
                                    this.teachingHistory = { ...this.teachingHistory, [parsedChunk.subject]: parsedChunk.history };
                                } catch (err) {}
                            }
                        }
                    }
                    localStorage.setItem(`cachedHistory_${accountId}`, JSON.stringify(this.teachingHistory));
                }
            } catch (e) {
                if (!force && accountId === this.getCurrentAccountId()) this.addToast("Chyba při načítání učiva", "error");
            } finally {
                if (accountId === this.getCurrentAccountId()) this.loadingHistory = false;
            }
        }

        changeWeek(offsetDays: number) {
            if (this.timetableType === 'permanent') return;
            haptic('tick');
            this.timetableSlideDirection = offsetDays >= 0 ? 1 : -1;
            this.timetableAnimKey++;
            this.weekOffset += offsetDays;
            const newDate = new Date(this.currentWeekDate);
            newDate.setDate(newDate.getDate() + offsetDays);
            this.currentWeekDate = newDate;
            this.fetchTimetable();
        }

        resetWeek() {
            if (this.weekOffset === 0) return;
            haptic('tick');
            this.timetableSlideDirection = this.weekOffset < 0 ? 1 : -1;
            this.timetableAnimKey++;
            this.weekOffset = 0;
            this.currentWeekDate = new Date();
            this.fetchTimetable();
        }

        toggleTimetableType() {
            haptic('tick');
            this.timetableSlideDirection = this.timetableType === 'actual' ? 1 : -1;
            this.timetableAnimKey++;
            this.timetableType = this.timetableType === 'actual' ? 'permanent' : 'actual';
            if (this.timetableType === 'actual') {
                this.weekOffset = 0;
                this.currentWeekDate = new Date();
            }
            this.fetchTimetable();
        }

        async downloadTimetable() {
            this.addToast("Připravuji obrázek...", "info");
            const element = document.getElementById('timetable-capture-area');
            const wrapper = document.getElementById('timetable-wrapper');
            if (!element || !wrapper) return;
            const origElementOverflow = element.style.overflow;
            const origElementWidth = element.style.width;
            const origWrapperOverflow = wrapper.style.overflow;
            const origScrollLeft = wrapper.scrollLeft;
            const origScrollTop = wrapper.scrollTop;
            wrapper.style.overflow = 'visible';
            element.style.overflow = 'visible';
            element.style.width = 'max-content';
            try {
                const { toPng } = await import('html-to-image');
                const dataUrl = await toPng(element, {
                    backgroundColor: this.lightMode ? '#f3f4f6' : (this.amoledMode ? '#000000' : '#141414'), pixelRatio: 2, width: element.scrollWidth, height: element.scrollHeight, style: { margin: '0', transform: 'translate(0,0)' }
                });
                const filename = `rozvrh-${this.getLocalDateString(this.currentWeekDate)}.png`;
                if (typeof window !== 'undefined' && (window as any).AndroidApp?.downloadFile) {
                    (window as any).AndroidApp.downloadFile(filename, 'image/png', dataUrl);
                    this.addToast("Uloženo do galerie!", "success");
                    return;
                }
                const blob = await (await fetch(dataUrl)).blob();
                const file = new File([blob], filename, { type: 'image/png' });
                let shared = false;
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    try {
                        await navigator.share({ files: [file], title: 'Můj rozvrh' });
                        shared = true;
                    } catch (err) {
                        if ((err as any).name === 'AbortError') shared = true;
                    }
                }
                if (!shared) {
                    const link = document.createElement('a');
                    link.href = dataUrl;
                    link.download = filename;
                    link.click();
                    this.addToast("Staženo!", "success");
                }
            } catch (e) {
                this.addToast("Chyba při stahování", "error");
            } finally {
                wrapper.style.overflow = origWrapperOverflow;
                element.style.overflow = origElementOverflow;
                element.style.width = origElementWidth;
                wrapper.scrollLeft = origScrollLeft;
                wrapper.scrollTop = origScrollTop;
            }
        }

        async downloadCertificate() {
            if (!this.selectedCertificate) return;
            this.addToast("Vytvářím dokument...", "info");
            const gradeStr = String(this.selectedCertificate.grade).replace(/\.$/, '').trim();
            const group = this.groupedCertificates.find((g: any) => g.grade === gradeStr);
            if (!group) return;
            const getSemNum = (cert: any) => String(cert.semester).replace(/[^12]/g, '');
            const sem1 = group.semesters.find((s: any) => getSemNum(s) === '1');
            const sem2 = group.semesters.find((s: any) => getSemNum(s) === '2');
            const getFullName = (m: any) => (m.subjectName || m.subject || m.subjectAbbrev || '').trim();
            const allSubjects = new Set();
            if (sem1 && sem1.marks) sem1.marks.forEach((m: any) => allSubjects.add(getFullName(m)));
            if (sem2 && sem2.marks) sem2.marks.forEach((m: any) => allSubjects.add(getFullName(m)));
            const subjectsArray = Array.from(allSubjects).filter(Boolean);
            const paper = document.createElement('div');
            paper.style.cssText = "width: 800px; padding: 80px 60px; background-color: #ffffff !important; position: fixed; left: -9999px; top: -9999px; z-index: -1;";
            let html = `
            <style>
            .cert-export, .cert-export * { color: #000000 !important; background-color: transparent !important; font-family: 'Georgia', serif !important; box-sizing: border-box; }
            .cert-export table { width: 100%; border-collapse: collapse; font-size: 16px; margin-bottom: 40px; }
            .cert-export th { border-bottom: 2px solid #000 !important; padding: 12px 8px; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; text-align: center; }
            .cert-export th:first-child { text-align: left; }
            .cert-export td { border-bottom: 1px solid #ccc !important; padding: 14px 8px; font-weight: bold; text-align: center; font-style: italic; }
            .cert-export td:first-child { text-align: left; font-style: normal; text-transform: uppercase; }
            </style>
            <div class="cert-export">
            <div style="text-align: center; margin-bottom: 50px;">
            <h1 style="font-size: 36px; font-weight: bold; margin: 0; text-transform: uppercase; letter-spacing: 2px;">Výpis z klasifikace</h1>
            <h2 style="font-size: 22px; font-weight: normal; margin-top: 15px; color: #333 !important;">${gradeStr.toUpperCase()}. ROČNÍK</h2>
            </div>
            <table>
            <thead>
            <tr><th style="width: 60%;">Předmět</th><th style="width: 20%;">1. pololetí</th><th style="width: 20%;">2. pololetí</th></tr>
            </thead>
            <tbody>
            `;
            subjectsArray.forEach((subj: any) => {
                const mark1 = sem1?.marks?.find((m: any) => getFullName(m) === subj)?.grade || '—';
                const mark2 = sem2?.marks?.find((m: any) => getFullName(m) === subj)?.grade || '—';
                html += `<tr><td>${subj}</td><td>${mark1}</td><td>${mark2}</td></tr>`;
            });
            html += `
            </tbody>
            </table>
            <div style="display: flex; justify-content: space-between; font-size: 18px; font-weight: bold; padding: 20px 8px; border-top: 2px solid #000 !important;">
            <div>Průměr (1. pololetí): <span style="font-style: italic; margin-left: 8px;">${sem1?.average || '—'}</span></div>
            <div>Průměr (2. pololetí): <span style="font-style: italic; margin-left: 8px;">${sem2?.average || '—'}</span></div>
            </div>
            <div style="text-align: center; font-size: 12px; color: #888 !important; margin-top: 60px;">
            Vygenerováno aplikací Student+ dne ${new Date().toLocaleDateString('cs-CZ')}
            </div>
            </div>
            `;
            paper.innerHTML = html;
            document.body.appendChild(paper);
            await new Promise(resolve => setTimeout(resolve, 200));
            try {
                const { toPng } = await import('html-to-image');
                const dataUrl = await toPng(paper, { backgroundColor: '#ffffff', pixelRatio: 2, style: { position: 'static', left: '0', top: '0' } });
                const filename = `vysvedceni-${gradeStr}-rocnik.png`;
                if (typeof window !== 'undefined' && (window as any).AndroidApp?.downloadFile) {
                    (window as any).AndroidApp.downloadFile(filename, 'image/png', dataUrl);
                    this.addToast("Uloženo do galerie!", "success");
                } else {
                    const blob = await (await fetch(dataUrl)).blob();
                    const file = new File([blob], filename, { type: 'image/png' });
                    let shared = false;
                    if (navigator.canShare && navigator.canShare({ files: [file] })) {
                        try {
                            await navigator.share({ files: [file], title: 'Výpis z klasifikace' });
                            shared = true;
                        } catch (err) {
                            if ((err as any).name === 'AbortError') shared = true;
                        }
                    }
                    if (!shared) {
                        const link = document.createElement('a');
                        link.href = dataUrl;
                        link.download = filename;
                        link.click();
                        this.addToast("Staženo!", "success");
                    }
                }
            } catch (e) {
                this.addToast("Chyba při generování", "error");
            } finally {
                document.body.removeChild(paper);
            }
        }

        addSimulation(subjectName: string) {
            if (!this.simGrade) return this.addToast("Vyberte známku", "error");
            const g = parseFloat(this.simGrade);
            const w = this.schoolUsesWeights ? (parseFloat(this.simWeight) || 1) : 1;
            if (!this.simulations[subjectName]) this.simulations[subjectName] = [];
            this.simulations[subjectName] = [...this.simulations[subjectName], { grade: g, weight: w }];
            this.simGrade = '';
        }

        toggleHaptics() {
            this.hapticsEnabled = !this.hapticsEnabled;
            this.persistUserSettingsToStorage();
            if (this.hapticsEnabled) {
                haptic('confirm');
            }
            this.addToast(
                this.hapticsEnabled ? 'Haptická odezva zapnuta' : 'Haptická odezva vypnuta',
                this.hapticsEnabled ? 'success' : 'info'
            );
        }

        openContextMenu(menu: AppContextMenu) {
            this.contextMenu = menu;
        }

        closeContextMenu() {
            this.contextMenu = null;
        }

        async copyToClipboard(text: string, toastMsg = 'Zkopírováno do schránky') {
            const clean = String(text || '').trim();
            if (!clean || typeof window === 'undefined') return;
            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(clean);
                } else {
                    const ta = document.createElement('textarea');
                    ta.value = clean;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                }
                haptic('confirm');
                this.addToast(toastMsg, 'success');
            } catch {
                this.addToast('Kopírování se nezdařilo', 'error');
            }
        }

        removeSimulation(subjectName: string, index: number) {
            this.simulations[subjectName] = this.simulations[subjectName].filter((_, i) => i !== index);
        }

        toggleMarkExclusion(subjectName: string, index: number) {
            if (!this.excludedMarks[subjectName]) this.excludedMarks[subjectName] = [];
            if (this.excludedMarks[subjectName].includes(index)) {
                this.excludedMarks[subjectName] = this.excludedMarks[subjectName].filter(i => i !== index);
            } else {
                this.excludedMarks[subjectName] = [...this.excludedMarks[subjectName], index];
            }
        }

        getSubjectAverage(subject: any) {
            let sum = 0, wSum = 0, hasNormal = false;
            const excluded = this.excludedMarks[subject.subjectName] || [];
            subject.marks.forEach((m: any, i: number) => {
                if (!m.isPoints && !excluded.includes(i)) {
                    if (!this.includePointMarks && m.isPoints) return;
                    const v = parseFloat(m.grade.replace(',', '.').replace('-', '.5'));
                    if (!isNaN(v)) {
                        hasNormal = true;
                        const key = `${subject.subjectName}_${m.desc}_${m.date}`;
                        const w = this.customWeights[key] !== undefined ? this.customWeights[key] : ((m.weight !== undefined && m.weight !== null) ? Number(m.weight) : 1);
                        sum += v * w;
                        wSum += w;
                    }
                }
            });
            const sims = this.simulations[subject.subjectName] || [];
            sims.forEach(s => {
                hasNormal = true;
                sum += s.grade * s.weight;
                wSum += s.weight;
            });
            if (wSum > 0) return (sum / wSum).toFixed(2);
            if (subject.isPointsOnly) return 'Bodové';
            if (!hasNormal && subject.average) return subject.average;
            return '-';
        }

        isMarkHighlighted(subjectName: string, mark: any): boolean {
            if (!this.highlightedMarkKey) return false;
            const key = `${subjectName}_${mark.grade}_${mark.date}_${mark.caption || mark.desc}`;
            return this.highlightedMarkKey === key;
        }

        async openTabFromNotification(tabName: string, subjectName?: string) {
            if (!tabName || !this.tabOrder.includes(tabName)) return;

            const isKomens = tabName === 'menu' && (subjectName === 'komens' || !!subjectName?.startsWith('komens:'));
            const targetMsgId = isKomens && subjectName?.startsWith('komens:') ? subjectName.slice('komens:'.length) : '';

            this.setTabImmediate(tabName, isKomens ? 'komens' : 'main');

            if (tabName === 'marks') {
                this.marksTab = 'subjects';
                if (subjectName) {
                    this.selectedSub = subjectName;
                    this.expandedSubject = subjectName;
                    this.highlightedSubject = subjectName;
                }
                this.isSubjectDropdownOpen = false;
            } else if (isKomens) {
                this.setTabImmediate('menu', 'komens');
                this.komensTab = 'received';
            } else if (tabName === 'homeworks') {
                this.homeworksTab = 'pending';
                this.selectedSub = 'Vše';
            } else {
                this.selectedSub = 'Vše';
            }

            this.selectedHourIndex = null;
            this.selectedMessage = null;
            this.selectedMark = null;
            this.selectedCertificate = null;
            this.showCertificates = false;
            this.showNewMessageModal = false;
            this.showAccountSwitcher = false;
            this.showTransitModal = false;

            this.isNotificationLoading = true;
            try {
                await this.fetchData();
            } catch (e) {
                console.error('[Notification] Chyba při stahování dat po kliknutí na notifikaci:', e);
            } finally {
                this.isNotificationLoading = false;
            }

            this.setTabImmediate(tabName, isKomens ? 'komens' : 'main');

            if (tabName === 'marks' && subjectName) {
                this.marksTab = 'subjects';
                this.selectedSub = subjectName;
                this.expandedSubject = subjectName;
                this.highlightedSubject = subjectName;

                const sub = (this.data?.marks || []).find((s: any) =>
                    (s.subjectName || '').toLowerCase() === subjectName.toLowerCase() ||
                    (s.subjectAbbrev || '').toLowerCase() === subjectName.toLowerCase()
                );

                if (sub && sub.marks && sub.marks.length > 0) {
                    const sorted = [...sub.marks].sort((a: any, b: any) => {
                        const dateA = a.date ? new Date(a.date).getTime() : 0;
                        const dateB = b.date ? new Date(b.date).getTime() : 0;
                        return dateB - dateA;
                    });
                    const newest = sorted[0];
                    this.highlightedMarkKey = `${sub.subjectName}_${newest.grade}_${newest.date}_${newest.caption || newest.desc}`;
                }

                setTimeout(() => {
                    const el = document.getElementById('highlighted-mark') || document.querySelector('[data-highlighted-mark="true"]');
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }, 350);

                setTimeout(() => {
                    this.highlightedSubject = '';
                    this.highlightedMarkKey = '';
                }, 8000);
            } else if (isKomens) {
                this.menuView = 'komens';
                this.komensTab = 'received';

                const allReceived = this.chronologicMessages || this.data?.messages || [];
                let targetMsg = null;

                if (targetMsgId) {
                    targetMsg = allReceived.find((m: any) => String(m.id) === String(targetMsgId));
                }
                if (!targetMsg && allReceived.length > 0) {
                    targetMsg = allReceived.find((m: any) => m.unread) || allReceived[0];
                }

                if (targetMsg) {
                    this.openMessageDetail(targetMsg);
                }
            }
        }

        async downloadAttachment(attachmentId: string, filename: string, mimeType: string) {
            this.addToast("Stahuji přílohu...", "info");

            try {
                const accountId = this.getCurrentAccountId();
                const res = await fetch(`${API_BASE}/api/komens/attachment/${attachmentId}`, {
                    method: 'GET',
                    headers: this.getAuthHeaders({ accountId })
                });

                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    throw new Error("Auth failed");
                }
                if (!res.ok) throw new Error("Chyba stažení");

                const blob = await res.blob();

                if (typeof window !== 'undefined' && (window as any).AndroidApp?.downloadFile) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                        const base64data = (reader.result as string).split(',')[1];
                        (window as any).AndroidApp.downloadFile(filename, mimeType, base64data);
                        this.addToast("Uloženo do zařízení", "success");
                    };
                    reader.readAsDataURL(blob);
                } else {
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    window.URL.revokeObjectURL(url);
                    document.body.removeChild(a);
                    this.addToast("Staženo", "success");
                }
            } catch (e) {
                this.addToast("Přílohu nelze stáhnout", "error");
            }
        }

        private _reconcileCompletedTasks(homeworksList: any[]) {
            const returnedIds = new Set(homeworksList.map((h: any) => h.id));
            const preserved = this.completedTasks.filter((id: string) => !returnedIds.has(id));
            const serverDone = homeworksList.filter((h: any) => h.bakalariDone).map((h: any) => h.id);
            return [...new Set([...preserved, ...serverDone])];
        }

        triggerTaskFeedback(newState: boolean) {
            haptic(newState ? 'confirm' : 'light');
            if (!navigator.onLine) {
                this.addToast(newState ? "Odevzdáno (Uloženo lokálně)" : "Vráceno (Uloženo lokálně)", "info");
            } else {
                this.addToast(newState ? "Odevzdáno" : "Vráceno", newState ? "success" : "info");
            }
        }

        toggleTask(taskId: string, skipFeedback = false) {
            const isDone = this.completedTasksSet.has(taskId);
            const newState = !isDone;

            this.completedTasks = newState
                ? [...this.completedTasks, taskId]
                : this.completedTasks.filter(id => id !== taskId);

            if (!skipFeedback) {
                this.triggerTaskFeedback(newState);
            }

            const accountId = this.getCurrentAccountId();

            setTimeout(() => {
                if (!this.isGuest) {
                    try {
                        localStorage.setItem(`cachedDashboardData_${accountId}`, JSON.stringify({
                            data: this.data,
                            newMarksCount: this.newMarksCount,
                            completedTasks: this.completedTasks,
                            confirmedMessages: this.confirmedMessages
                        }));
                    } catch (e) {
                        console.error("Cache save error", e);
                    }
                    const doneSet = this.completedTasksSet;
                    this.syncHashes('homeworks', this.data?.homeworksList?.filter((h: any) => !doneSet.has(h.id)).map((h: any) => `${h.id}|${h.subject}`));
                }
            }, 350);

            fetch(`${API_BASE}/api/homeworks/${encodeURIComponent(taskId)}/done`, {
                method: 'PUT',
                headers: this.getAuthHeaders({ accountId, json: true }),
                body: JSON.stringify({ state: newState })
            }).then(async res => {
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                } else if (!res.ok) {
                    throw new Error("Chyba serveru");
                }
            }).catch(e => {
                if ((e as any)?.message === "Chyba serveru") {
                    this.addToast("Chyba synchronizace", "error");
                    this.completedTasks = isDone
                        ? [...this.completedTasks, taskId]
                        : this.completedTasks.filter(id => id !== taskId);
                } else {
                    this.addToast("Uloženo lokálně (bez připojení)", "info");
                }
            });
        }

        sendMessage() {
            if (!this.messageRecipient || !this.messageText) return this.addToast("Chybí údaje", "error");

            const payload = {
                subject: this.messageSubject || "Zpráva",
                text: this.messageText,
                recipient: this.messageRecipient
            };

            this.showNewMessageModal = false;
            this.messageText = "";
            this.messageSubject = "";
            this.messageRecipient = "";
            this.addToast("Odesílám zprávu...", "info");

            const accountId = this.getCurrentAccountId();
            fetch(`${API_BASE}/api/komens/send`, {
                method: 'POST',
                headers: this.getAuthHeaders({ accountId, json: true }),
                body: JSON.stringify({
                    MessageType: "OBECNA", Title: payload.subject, Text: payload.text, RecipientType: "U", Recipients: [payload.recipient]
                })
            }).then(async res => {
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                } else if(!res.ok) {
                    throw new Error("Chyba");
                } else {
                    this.addToast("Zpráva byla úspěšně odeslána!", "success");
                }
            }).catch(e => {
                this.addToast("Chyba při odesílání zprávy", "error");
            });
        }

        getLessonTimes(hourNumber: number): { beginTime: string, endTime: string } {
            if (this.data?.timetable) {
                for (const day of this.data.timetable) {
                    if (day.hours) {
                        const found = day.hours.find((h: any) => h.hour === hourNumber || h.caption === String(hourNumber));
                        if (found && found.beginTime && found.endTime) {
                            return { beginTime: found.beginTime, endTime: found.endTime };
                        }
                    }
                }
            }
            const defaults: Record<number, { beginTime: string, endTime: string }> = {
                0: { beginTime: '07:10', endTime: '07:55' },
                1: { beginTime: '08:00', endTime: '08:45' },
                2: { beginTime: '08:55', endTime: '09:40' },
                3: { beginTime: '10:00', endTime: '10:45' },
                4: { beginTime: '10:55', endTime: '11:40' },
                5: { beginTime: '11:50', endTime: '12:35' },
                6: { beginTime: '12:45', endTime: '13:30' },
                7: { beginTime: '13:40', endTime: '14:25' },
                8: { beginTime: '14:35', endTime: '15:20' },
                9: { beginTime: '15:30', endTime: '16:15' },
                10: { beginTime: '16:20', endTime: '17:05' }
            };
            if (defaults[hourNumber]) return defaults[hourNumber];
            const startH = Math.min(23, 7 + hourNumber);
            return {
                beginTime: `${String(startH).padStart(2, '0')}:00`,
                endTime: `${String(startH).padStart(2, '0')}:45`
            };
        }

        async sendExcuse() {
            if (this.isSendingExcuse) return;
            if (!this.canExcuse) return this.addToast("Nemáte oprávnění odesílat omluvenky", "error");
            if (!this.excuseReason || !this.excuseReason.trim()) return this.addToast("Vyplňte důvod absence", "error");
            if (!navigator.onLine) return this.addToast("Chyba sítě", "error");

            await this.ensureMessageTypes();

            let recipientCode = this.excuseTeacher?.code || "";
            let recipientType = this.excuseTeacher?.recipientType || "";
            if (!recipientCode || !recipientType) {
                const recTypes = Array.isArray(this.excuseConfig?.RecipientsTypes) ? this.excuseConfig.RecipientsTypes : [];
                const recTypeObj =
                    recTypes.find((r: any) => r.Code === 'U' && Array.isArray(r.Recipients) && r.Recipients.length > 0) ||
                    recTypes.find((r: any) => Array.isArray(r.Recipients) && r.Recipients.length > 0) ||
                    recTypes.find((r: any) => r.Code === 'U') ||
                    recTypes[0];
                if (!recipientType && recTypeObj?.Code) {
                    recipientType = recTypeObj.Code;
                }
                if (!recipientCode && Array.isArray(recTypeObj?.Recipients) && recTypeObj.Recipients.length > 0) {
                    const defaultRecipient = recTypeObj.Recipients.find((r: any) => r.IsDefault) || recTypeObj.Recipients[0];
                    if (defaultRecipient?.Code) recipientCode = defaultRecipient.Code;
                }
            }

            const messageType = this.excuseConfig?.Abbreviation || this.excuseConfig?.Code || "OMLUVENKA";
            let dateFromStr = "";
            let dateToStr = "";
            let finalReason = this.excuseReason.trim();
            let periodFrom: number | undefined = undefined;
            let periodTo: number | undefined = undefined;

            const padHhMm = (raw: string) => {
                const parts = String(raw || '').trim().split(':').slice(0, 2);
                const h = (parts[0] || '08').padStart(2, '0');
                const m = (parts[1] || '00').padStart(2, '0');
                return `${h}:${m}`;
            };

            if (this.excuseMode === 'whole_day') {
                if (!this.excuseFrom || !this.excuseTo) return this.addToast("Vyberte rozsah dnů", "error");
                dateFromStr = `${this.excuseFrom}T00:00:00.000`;
                dateToStr = `${this.excuseTo}T23:59:59.000`;
            } else {
                if (!this.excuseDate) return this.addToast("Vyberte datum absence", "error");
                const hFrom = Math.min(this.excuseHourFrom, this.excuseHourTo);
                const hTo = Math.max(this.excuseHourFrom, this.excuseHourTo);
                periodFrom = hFrom;
                periodTo = hTo;
                const timeFrom = padHhMm(this.getLessonTimes(hFrom).beginTime);
                const timeTo = padHhMm(this.getLessonTimes(hTo).endTime);
                dateFromStr = `${this.excuseDate}T${timeFrom}:00.000`;
                dateToStr = `${this.excuseDate}T${timeTo}:00.000`;
                const lessonLabel = hFrom === hTo ? `${hFrom}. hodina` : `${hFrom}.–${hTo}. hodina`;
                if (!finalReason.toLowerCase().includes('hodin')) {
                    finalReason = `Omluva na vyučovací hodiny (${lessonLabel}): ${finalReason}`;
                }
            }

            this.isSendingExcuse = true;
            this.addToast("Odesílám omluvenku...", "info");

            try {
                const accountId = this.getCurrentAccountId();
                const res = await fetch(`${API_BASE}/api/absence/excuse`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ accountId, json: true }),
                    body: JSON.stringify({
                        MessageType: messageType,
                        Text: finalReason,
                        RecipientType: recipientType || "U",
                        Recipients: recipientCode ? [recipientCode] : [],
                        DateFrom: dateFromStr,
                        DateTo: dateToStr,
                        ...(periodFrom !== undefined ? { periodfrom: periodFrom, periodto: periodTo } : {})
                    })
                });
                const resData = await res.json().catch(() => ({}));
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return;
                }
                if (!res.ok) {
                    throw new Error(resData?.error || "Chyba při odesílání omluvenky");
                }
                this.excuseReason = "";
                this.omluvenkyTab = 'history';
                this.addToast("Omluvenka odeslána", "success");
                this.silentRefresh();
            } catch (e: any) {
                this.addToast(e?.message || "Chyba při odesílání omluvenky", "error");
            } finally {
                this.isSendingExcuse = false;
            }
        }

        async ensureMessageTypes() {
            if (this.data?.messageTypes && Array.isArray(this.data.messageTypes) && this.data.messageTypes.length > 0) return;
            try {
                const accountId = this.getCurrentAccountId();
                const res = await fetch(`${API_BASE}/api/komens/message-types`, {
                    headers: this.getAuthHeaders({ accountId })
                });
                if (res.ok) {
                    const d = await res.json();
                    const types = d.MessageTypes || (Array.isArray(d) ? d : []);
                    if (this.data) {
                        this.data = { ...this.data, messageTypes: types };
                    }
                }
            } catch {}
        }

        openExcuseForDate(dateStr: string, hourFrom?: number, hourTo?: number) {
            if (!this.canExcuse) return;
            haptic('light');
            if (hourFrom !== undefined && !isNaN(hourFrom)) {
                this.excuseMode = 'lessons';
                this.excuseDate = dateStr;
                this.excuseHourFrom = hourFrom;
                this.excuseHourTo = hourTo !== undefined && !isNaN(hourTo) ? hourTo : hourFrom;
            } else {
                this.excuseMode = 'whole_day';
                this.excuseDate = dateStr;
                this.excuseFrom = dateStr;
                this.excuseTo = dateStr;
            }
            this.omluvenkyTab = 'new';
            this.switchTab('menu', 'omluvenky', true);
            scheduleAfterAnimation(() => {
                this.ensureMessageTypes();
            }, 180);
        }

        async fetchAbsenceDetails() {
            if (this.loadingAbsenceDetails) return;
            const accountId = this.getCurrentAccountId();
            if (!accountId) return;
            this.loadingAbsenceDetails = true;
            try {
                const res = await fetch(`${API_BASE}/api/absence/details`, {
                    headers: this.getAuthHeaders({ accountId })
                });
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return;
                }
                if (res.ok) {
                    const details = await res.json();
                    if (this.data?.absence) {
                        this.data = {
                            ...this.data,
                            absence: {
                                ...this.data.absence,
                                dailyDetails: details.dailyDetails || [],
                                unresolvedHours: details.unresolvedHours || []
                            }
                        };
                    }
                }
            } catch (e) {
            } finally {
                this.loadingAbsenceDetails = false;
            }
        }

        openMessageDetail(msg: any) {
            haptic('light');
            this.selectedMessage = msg;

            if (msg.unread) {
                scheduleAfterAnimation(() => {
                    if (this.data?.messages) {
                        const updatedMessages = this.data.messages.map((m: any) =>
                            m.id === msg.id ? { ...m, unread: false } : m
                        );
                        const unreadMessages = updatedMessages.filter((m: any) => m.unread || (m.canConfirm && !m.confirmed && !this.confirmedMessages.includes(m.id))).length;
                        this.data = { ...this.data, messages: updatedMessages, unreadMessages };
                    }
                    this.selectedMessage = { ...msg, unread: false };

                    const accountId = this.getCurrentAccountId();
                    this.scheduleCacheSave(accountId);
                    this.syncHashes('messages', this.data?.messages?.map((m:any) => JSON.stringify({ id: m.id, sender: m.sender, subject: m.subject })));

                    fetch(`${API_BASE}/api/messages/${encodeURIComponent(msg.id)}/read`, {
                        method: 'PUT',
                        headers: this.getAuthHeaders({ accountId })
                    }).then(async res => {
                        if (res.status === 401) await this.handleUnauthorizedResponse(res);
                    }).catch(() => {});
                }, 190);
            }
        }

        confirmMessage(msg: any) {
            haptic('confirm');
            this.confirmedMessages = [...this.confirmedMessages, msg.id];
            this.selectedMessage = { ...msg, confirmed: true, canConfirm: false, unread: false };

            if (this.data?.messages) {
                const updatedMessages = this.data.messages.map((m: any) =>
                    m.id === msg.id ? { ...m, confirmed: true, canConfirm: false, unread: false } : m
                );
                const unreadMessages = updatedMessages.filter((m: any) => m.unread || (m.canConfirm && !m.confirmed && !this.confirmedMessages.includes(m.id))).length;
                this.data = { ...this.data, messages: updatedMessages, unreadMessages };
            }

            if (!navigator.onLine) {
                this.addToast("Potvrzeno (Uloženo lokálně)", "info");
            } else {
                this.addToast("Potvrzeno", "success");
            }

            const accountId = this.getCurrentAccountId();
            setTimeout(() => {
                if (!this.isGuest) {
                    try {
                        localStorage.setItem(`cachedDashboardData_${accountId}`, JSON.stringify({ data: this.data, newMarksCount: this.newMarksCount, completedTasks: this.completedTasks, confirmedMessages: this.confirmedMessages }));
                    } catch (e) {}
                    this.syncHashes('messages', this.data?.messages?.map((m:any) => JSON.stringify({ id: m.id, sender: m.sender, subject: m.subject })));
                }
            }, 350);

            fetch(`${API_BASE}/api/messages/${encodeURIComponent(msg.id)}/confirm`, {
                method: 'PUT',
                headers: this.getAuthHeaders({ accountId })
            }).then(async res => {
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                } else if (!res.ok && res.status !== 204) {
                    throw new Error("API error");
                }
            }).catch(e => {
                this.addToast("Potvrzení selhalo", "error");
            });
        }

        openNewMessage() {
            haptic('light');
            this.showNewMessageModal = true;
            if (this.messageTypes.length === 0) {
                scheduleAfterAnimation(async () => {
                    try {
                        const accountId = this.getCurrentAccountId();
                        let res = await fetch(`${API_BASE}/api/komens/message-types`, {
                            headers: this.getAuthHeaders({ accountId })
                        });
                        if (res.status === 401) {
                            await this.handleUnauthorizedResponse(res);
                            throw new Error("Auth failed");
                        }
                        const d = await res.json();
                        this.messageTypes = d.Recipients || [];
                    } catch (e) {
                        this.addToast("Nelze načíst učitele", "error");
                    }
                }, 190);
            }
        }

        async fetchNoticeboard() {
            if (this.noticeboardFetched || this.loadingNoticeboard) return;
            const accountId = this.getCurrentAccountId();
            if (!accountId) return;

            this.loadingNoticeboard = true;
            try {
                let res = await fetch(`${API_BASE}/api/komens/noticeboard`, {
                    headers: this.getAuthHeaders({ accountId })
                });

                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return;
                }

                if (res.ok) {
                    this.noticeboardMessages = await res.json();
                    this.noticeboardFetched = true;
                    this.indexMessagesInWorker(this.noticeboardMessages);
                } else {
                    this.addToast("Chyba načítání nástěnky", "error");
                }
            } catch (e) {
                this.addToast("Server neodpovídá", "error");
            } finally {
                this.loadingNoticeboard = false;
            }
        }

        async fetchStravaCanteens() {
            if (this.stravaCanteens.length > 0) return;
            try {
                let res = await fetch(`${API_BASE}/api/strava/canteens`);
                if (res.ok) {
                    this.stravaCanteens = await res.json();
                }
            } catch (e) {
                console.error("Nelze načíst seznam jídelen", e);
            }
        }

        async unlinkStrava() {
            const cacheKey = this.centralUser?.id || 'local';
            try {
                let res = await fetch(`${API_BASE}/api/strava/unlink`, {
                    method: 'DELETE',
                    headers: this.getAuthHeaders({ includeAccount: false })
                });
                if (res.status === 401) {
                    await this.handleUnauthorizedResponse(res);
                    return;
                }
                if (res.ok) {
                    this.isStravaLinked = false;
                    this.stravaMeta = { cislo: '', jmeno: '' };
                    localStorage.setItem(`stravaLinked_${cacheKey}`, 'false');
                    this.stravaCislo = "";
                    this.stravaJmeno = "";
                    this.stravaHeslo = "";
                    this.stravaData = null;
                    this.addToast("Strava.cz odpojena", "success");
                    if (this.edupageCanteenAvailable) {
                        void this.fetchEdupageCanteenMenu({ switchIfAvailable: true });
                    }
                } else {
                    this.addToast("Chyba při odpojování", "error");
                }
            } catch(e) {
                this.addToast("Server neodpovídá", "error");
            }
        }

        async checkStravaStatus() {
            if (this.isGuest) {
                this.isStravaLinked = false;
                return;
            }
            const cacheKey = this.centralUser?.id || 'local';

            try {
                let res = await fetch(`${API_BASE}/api/strava/status`, {
                    headers: this.getAuthHeaders({ includeAccount: false })
                });

                if (res.ok) {
                    const result = await res.json();
                    this.isStravaLinked = Boolean(result.isLinked);
                    this.stravaMeta = { cislo: result.cislo || '', jmeno: result.jmeno || '' };
                    localStorage.setItem(`stravaLinked_${cacheKey}`, result.isLinked.toString());
                } else {
                    this.isStravaLinked = localStorage.getItem(`stravaLinked_${cacheKey}`) === 'true';
                }
            } catch (e) {
                this.isStravaLinked = localStorage.getItem(`stravaLinked_${cacheKey}`) === 'true';
            }
        }

        async saveStravaCredentials() {
            if (!this.stravaCislo || !this.stravaJmeno || !this.stravaHeslo) return this.addToast("Chybí údaje", "error");

            this.addToast("Ověřuji údaje...", "info");
            try {
                const cacheKey = this.centralUser?.id || 'local';
                let res = await fetch(`${API_BASE}/api/strava/credentials`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({ stravaCislo: this.stravaCislo, stravaJmeno: this.stravaJmeno, stravaHeslo: this.stravaHeslo })
                });

                const errData = await res.json().catch(() => ({}));
                if (res.ok) {
                    this.addToast("Strava.cz úspěšně propojena!", "success");
                    this.stravaMeta = { cislo: errData.cislo || this.stravaCislo, jmeno: errData.jmeno || this.stravaJmeno };
                    this.stravaHeslo = "";
                    this.isStravaLinked = true;
                    this.showStravaConnectForm = false;
                    this.stravaSource = 'strava';
                    localStorage.setItem(`stravaLinked_${cacheKey}`, 'true');
                    this.fetchStravaMenu();
                } else if (res.status === 401 && errData.code === 'SESSION_EXPIRED') {
                    await this.handleUnauthorizedResponse(res);
                } else {
                    this.addToast(errData.error || "Špatné přihlašovací údaje", "error");
                }
            } catch(e) {
                this.addToast("Chyba sítě", "error");
            }
        }

        async fetchEdupageCanteenMenu(options?: { switchIfAvailable?: boolean }) {
            this.loadingStrava = true;
            try {
                const res = await fetch(`${API_BASE}/api/strava/edupage/menu`, {
                    headers: this.getAuthHeaders()
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data?.available) {
                        this.edupageCanteenAvailable = true;
                        if (options?.switchIfAvailable || this.stravaSource === 'edupage' || !this.isStravaLinked) {
                            this.stravaSource = 'edupage';
                            this.stravaData = data;
                            this.stravaChanges = {};
                        }
                    } else {
                        this.edupageCanteenAvailable = false;
                        if (this.stravaSource === 'edupage') {
                            this.stravaSource = 'strava';
                            this.stravaData = null;
                        }
                    }
                } else if (res.status === 401) {
                    const errData = await res.json().catch(() => ({}));
                    if (errData.code === 'SESSION_EXPIRED') {
                        await this.handleUnauthorizedResponse(res);
                        return;
                    }
                    this.edupageCanteenAvailable = false;
                    this.addToast(errData.error || "Relace EduPage vypršela", "error");
                } else {
                    this.addToast("Chyba načítání EduPage jídelny", "error");
                }
            } catch {
                this.addToast("Server neodpovídá", "error");
            } finally {
                this.loadingStrava = false;
            }
        }

        async setStravaSource(src: 'strava' | 'edupage') {
            this.stravaSource = src;
            this.showStravaConnectForm = false;
            this.stravaData = null;
            this.stravaChanges = {};
            if (src === 'edupage') {
                await this.fetchEdupageCanteenMenu({ switchIfAvailable: true });
            } else {
                await this.fetchStravaMenu();
            }
        }

        async fetchStravaMenu() {
            if (this.stravaSource === 'edupage' || (!this.isStravaLinked && this.isActiveAccountEdupage && this.edupageCanteenAvailable !== false)) {
                return await this.fetchEdupageCanteenMenu({ switchIfAvailable: true });
            }
            this.loadingStrava = true;
            try {
                const cacheKey = this.centralUser?.id || 'local';
                let res = await fetch(`${API_BASE}/api/strava/menu`, {
                    headers: this.getAuthHeaders({ includeAccount: false })
                });
                if (res.ok) {
                    this.stravaData = await res.json();
                    this.stravaChanges = {};
                } else if (res.status === 401) {
                    const errData = await res.json().catch(() => ({}));
                    if (errData.code === 'SESSION_EXPIRED') {
                        await this.handleUnauthorizedResponse(res);
                        return;
                    }
                    this.isStravaLinked = false;
                    localStorage.setItem(`stravaLinked_${cacheKey}`, 'false');
                    this.stravaData = null;
                    this.stravaChanges = {};
                    this.addToast("Relace Strava.cz vypršela, přihlaste se prosím znovu", "error");
                } else {
                    this.addToast("Chyba načítání Strava.cz", "error");
                }
            } catch(e) {
                this.addToast("Server neodpovídá", "error");
            } finally {
                this.loadingStrava = false;
            }
        }

        async saveStravaChanges(): Promise<boolean> {
            const changesArray = Object.entries(this.stravaChanges).map(([veta, pocet]) => ({ veta, pocet }));
            if (changesArray.length === 0) return false;

            this.loadingStrava = true;

            try {
                const cacheKey = this.centralUser?.id || 'local';
                let res = await fetch(`${API_BASE}/api/strava/save-all`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({ changes: changesArray, alreadyStaged: true })
                });

                if (res.ok) {
                    this.addToast("Změny úspěšně uloženy", "success");
                    await this.fetchStravaMenu();
                    return true;
                } else if (res.status === 401) {
                    const errData = await res.json().catch(() => ({}));
                    if (errData.code === 'SESSION_EXPIRED') {
                        await this.handleUnauthorizedResponse(res);
                        return false;
                    }
                    this.isStravaLinked = false;
                    localStorage.setItem(`stravaLinked_${cacheKey}`, 'false');
                    this.stravaData = null;
                    this.stravaChanges = {};
                    this.addToast("Relace Strava.cz vypršela, přihlaste se prosím znovu", "error");
                    return false;
                } else {
                    const errData = await res.json().catch(() => ({}));
                    this.addToast(errData.error || "Nepodařilo se uložit změny", "error");
                    if (errData.code === 18) {
                        await this.fetchStravaMenu();
                    }
                    return false;
                }
            } catch(e) {
                this.addToast("Chyba komunikace se serverem", "error");
                return false;
            } finally {
                this.loadingStrava = false;
            }
        }

        getHourStyle(hour: any) {
            if (this.isHourCanceled(hour)) {
                return this.lightMode
                    ? 'bg-emerald-500/12 ring-1 ring-inset ring-emerald-500/30 text-emerald-700'
                    : 'bg-green-500/20 ring-1 ring-inset ring-green-500/40 text-green-400 opacity-90';
            }
            const isUnknown = !hour.subject || hour.subject === '?' || hour.subjectName === 'Neznámý předmět';
            if (isUnknown && !hour.change) {
                return this.lightMode
                    ? 'bg-slate-100/70 ring-1 ring-inset ring-dashed ring-slate-300 text-slate-400 opacity-60 shadow-none'
                    : 'bg-white/5 ring-1 ring-inset ring-dashed ring-white/10 opacity-30 shadow-none';
            }
            if (hour.change) {
                if (this.lightMode) {
                    return hour.recorded
                        ? 'bg-rose-500/12 ring-2 ring-inset ring-sky-500/55 text-rose-700 shadow-xs'
                        : 'bg-rose-500/12 ring-1 ring-inset ring-rose-500/30 text-rose-700 shadow-xs';
                }
                return hour.recorded
                    ? 'bg-red-500/20 ring-2 ring-inset ring-sky-400/60 text-red-400 shadow-sm'
                    : 'bg-red-500/20 ring-1 ring-inset ring-red-500/40 text-red-400 shadow-sm';
            }
            if (this.lightMode) {
                return hour.recorded
                    ? 'bg-sky-500/12 ring-1 ring-inset ring-sky-500/30 text-sky-800 shadow-xs'
                    : 'bg-slate-100/90 ring-1 ring-inset ring-slate-200/90 text-slate-800 shadow-xs';
            }
            if (this.amoledMode) {
                return hour.recorded
                    ? 'bg-sky-400/14 ring-1 ring-inset ring-sky-400/35 text-sky-300 shadow-sm'
                    : 'bg-white/5 ring-1 ring-inset ring-white/10 shadow-sm';
            }
            return hour.recorded
                ? 'bg-sky-400/18 ring-1 ring-inset ring-sky-300/40 text-sky-200 shadow-sm'
                : 'bg-[#242424] ring-1 ring-inset ring-white/15 text-white/95 shadow-sm';
        }

        isHourCanceled(hour: any) {
            const type = hour.change?.ChangeType || hour.change?.Type || '';
            const desc = (hour.change?.Description || '').toLowerCase();
            const typeName = (hour.change?.TypeName || '').toLowerCase();

            if (desc.includes('projekt') || typeName.includes('projekt') || desc.includes('exkurze') || desc.includes('výlet') || desc.includes('akce') || typeName.includes('exkurze') || typeName.includes('výlet') || typeName.includes('akce')) {
                return false;
            }

            return type === 'Canceled' || type === 'Removed' || desc.includes('zrušeno') || desc.includes('odpadá') || desc.includes('absence') || desc.includes('ředitelské volno') || typeName.includes('ředitelské volno');
        }

        getTileSubject(hour: any) {
            if (this.isHourCanceled(hour)) return '';
            const desc = (hour.change?.Description || '').toLowerCase();
            const typeName = (hour.change?.TypeName || '').toLowerCase();

            if (desc.includes('projekt') || typeName.includes('projekt')) return 'Projekt';
            if (desc.includes('exkurze') || typeName.includes('exkurze')) return 'Exkurze';
            if (desc.includes('výlet') || typeName.includes('výlet')) return 'Výlet';
            if (desc.includes('akce') || typeName.includes('akce')) return 'Akce';

            const subj = (hour.subject || '').trim();
            if (subj && subj !== '?' && subj !== 'Neznámý předmět') return subj;

            if (hour.change?.TypeAbbrev) return hour.change.TypeAbbrev;
            if (hour.change?.TypeName) {
                const parts = hour.change.TypeName.split(' ');
                if (parts.length > 1) return parts.map((p: string) => p[0].toUpperCase()).join('');
                return hour.change.TypeName.substring(0, 3);
            }

            return (hour.theme && hour.theme !== '?') ? hour.theme : '';
        }

        getModalTitle(hour: any) {
            if (this.isHourCanceled(hour)) return 'Odpadá';
            if (hour.change && (hour.change.TypeName || hour.change.Description)) {
                const desc = (hour.change.Description || '').toLowerCase();
                const typeName = (hour.change.TypeName || '').toLowerCase();
                if (desc.includes('projekt') || typeName.includes('projekt')) return hour.change.TypeName || 'Projektový den';
                if (desc.includes('exkurze') || desc.includes('výlet') || desc.includes('akce') || typeName.includes('exkurze') || typeName.includes('výlet') || typeName.includes('akce')) {
                    return hour.change.TypeName || 'Školní akce';
                }
            }
            const isUnknown = !hour.subject || hour.subject === '?' || hour.subjectName === 'Neznámý předmět';
            return isUnknown ? ((hour.theme && hour.theme !== '?') ? hour.theme : 'Bez předmětu') : hour.subjectName;
        }

        triggerSelfUpdate() {
            if (this.isApkAvailable && typeof window !== 'undefined' && (window as any).AndroidApp?.startAppUpdate) {
                this.isUpdating = true;
                this.updateProgress = 0;
                this.updateStatus = 'Připojování...';
                (window as any).AndroidApp.startAppUpdate(this.downloadUrl);
            } else {
                this.openExternalUrl(this.downloadUrl);
                this.dismissUpdateModal();
            }
        }

        parseDate(d: string | Date): Date {
            if (d instanceof Date) return d;
            if (typeof d === 'string' && d.includes('.')) {
                const parts = d.split('.');
                if (parts.length === 3) return new Date(`${parts[2].trim()}-${parts[1].trim()}-${parts[0].trim()}`);
            }
            return new Date(d);
        }

        isSameDay(d1: string | Date, d2: string | Date) {
            if (!d1 || !d2) return false;
            return this.parseDate(d1).toDateString() === this.parseDate(d2).toDateString();
        }

        isPastDay(d: string | Date) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const date = this.parseDate(d);
            date.setHours(0, 0, 0, 0);
            return date < today;
        }

        formatDayDate(datumStr: string) {
            const date = this.parseDate(datumStr);
            const dayNames = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
            return `${dayNames[date.getDay()]} ${datumStr}`;
        }

        stagingStravaVeta = $state<string | null>(null);

        async toggleMealLocal(meal: any, dayMeals: any[]) {
            if (this.stagingStravaVeta || this.loadingStrava) return;

            const currentEffective = this.stravaChanges[meal.veta] !== undefined ? this.stravaChanges[meal.veta] : meal.pocet;
            const targetPocet = currentEffective > 0 ? 0 : 1;

            this.stagingStravaVeta = String(meal.veta);
            try {
                if (meal?.edupageMeta) {
                    const res = await fetch(`${API_BASE}/api/strava/edupage/order`, {
                        method: 'POST',
                        headers: this.getAuthHeaders({ json: true }),
                        body: JSON.stringify({
                            ...meal.edupageMeta,
                            targetPocet,
                            prevStav: meal.edupageMeta.stav,
                            prevObj: meal.edupageMeta.obj
                        })
                    });
                    if (res.status === 401) {
                        const errData = await res.json().catch(() => ({}));
                        if (errData.code === 'SESSION_EXPIRED') {
                            await this.handleUnauthorizedResponse(res);
                            return;
                        }
                        this.addToast(errData.error || "Relace EduPage vypršela", "error");
                        return;
                    }
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                        this.addToast(data.error || "Objednávku pro tento den nelze změnit", "error");
                        return;
                    }
                    this.addToast(targetPocet === 0 ? "Oběd odhlášen" : "Objednávka uložena", "success");
                    await this.fetchEdupageCanteenMenu({ switchIfAvailable: true });
                    return;
                }

                const cacheKey = this.centralUser?.id || 'local';
                const res = await fetch(`${API_BASE}/api/strava/stage`, {
                    method: 'POST',
                    headers: this.getAuthHeaders({ includeAccount: false, json: true }),
                    body: JSON.stringify({ veta: meal.veta, pocet: targetPocet })
                });

                if (res.status === 401) {
                    const errData = await res.json().catch(() => ({}));
                    if (errData.code === 'SESSION_EXPIRED') {
                        await this.handleUnauthorizedResponse(res);
                        return;
                    }
                    this.isStravaLinked = false;
                    localStorage.setItem(`stravaLinked_${cacheKey}`, 'false');
                    this.stravaData = null;
                    this.stravaChanges = {};
                    this.addToast("Relace Strava.cz vypršela, přihlaste se prosím znovu", "error");
                    return;
                }

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    this.addToast(data.error || "Objednávku pro tento den nelze změnit", "error");
                    if (data.code === 18) {
                        await this.fetchStravaMenu();
                    }
                    return;
                }

                const newChanges = { ...this.stravaChanges };
                const produkty = data?.result?.produkt;

                if (Array.isArray(produkty) && produkty.length > 0) {
                    for (const p of produkty) {
                        const attrs = p?.$ || p;
                        const pVeta = String(attrs?.Veta ?? '');
                        const dayMeal = dayMeals.find((m: any) => String(m.veta) === pVeta);
                        if (!dayMeal) continue;

                        if (dayMeal.omezeniObj) {
                            if (attrs.NelzeObj !== undefined) dayMeal.omezeniObj.obj = attrs.NelzeObj;
                            if (attrs.NelzeZm !== undefined) dayMeal.omezeniObj.zm = attrs.NelzeZm;
                            if (attrs.NelzeBur !== undefined) dayMeal.omezeniObj.bur = attrs.NelzeBur;
                        }

                        const serverPocet = parseInt(attrs.Pocet, 10);
                        if (!isNaN(serverPocet)) {
                            if (serverPocet === Number(dayMeal.pocet)) {
                                delete newChanges[dayMeal.veta];
                            } else {
                                newChanges[dayMeal.veta] = serverPocet;
                            }
                        }
                    }
                } else {
                    if (targetPocet === 1) {
                        for (const otherMeal of dayMeals) {
                            if (otherMeal.veta !== meal.veta) {
                                const otherEffective = this.stravaChanges[otherMeal.veta] !== undefined ? this.stravaChanges[otherMeal.veta] : otherMeal.pocet;
                                if (otherEffective > 0) newChanges[otherMeal.veta] = 0;
                            }
                        }
                    }
                    if (targetPocet === meal.pocet) delete newChanges[meal.veta];
                    else newChanges[meal.veta] = targetPocet;
                }

                this.stravaChanges = newChanges;
            } catch (e) {
                this.addToast("Chyba komunikace se serverem", "error");
            } finally {
                this.stagingStravaVeta = null;
            }
        }

        getMealStatus(meal: any) {
            const nazev = (meal.nazev || '').toLowerCase();
            if (nazev.includes('prázdniny') || nazev.includes('svátek') || nazev.includes('ředitelské volno')) return 'holiday';

            if (!meal?.edupageMeta) {
                const cena = parseFloat((meal.cena || '0').replace(',', '.'));
                if (cena === 0) return 'free';
            }

            const effectivePocet = this.stravaChanges[meal.veta] !== undefined ? this.stravaChanges[meal.veta] : meal.pocet;
            if (meal?.edupageMeta?.stav === 'V') return 'locked';
            if (meal.omezeniObj) {
                if (effectivePocet > 0 && meal.omezeniObj.zm === "I") return 'locked';
                if (effectivePocet <= 0 && meal.omezeniObj.obj === "I") return 'locked';
            }

            return 'orderable';
        }

        getHourNumberFromTime(beginTime?: string, fallbackHour?: any): string {
            if (beginTime) {
                const parts = beginTime.trim().split(':');
                if (parts.length >= 2) {
                    const m = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
                    if (!isNaN(m)) {
                        if (m < 460) return '0';
                        if (m <= 505) return '1';
                        if (m <= 560) return '2';
                        if (m <= 620) return '3';
                        if (m <= 675) return '4';
                        if (m <= 730) return '5';
                        if (m <= 785) return '6';
                        if (m <= 840) return '7';
                        if (m <= 895) return '8';
                        if (m <= 950) return '9';
                        if (m <= 1005) return '10';
                    }
                }
            }
            if (fallbackHour !== undefined && fallbackHour !== null && String(fallbackHour).trim() !== '') {
                return String(fallbackHour).trim();
            }
            return '';
        }

        getFullSubjectName(hour: any): string {
            if (this.isHourCanceled(hour)) return 'Odpadá';
            if (hour.change && (hour.change.TypeName || hour.change.Description)) {
                const desc = (hour.change.Description || '').toLowerCase();
                const typeName = (hour.change.TypeName || '').toLowerCase();
                if (desc.includes('projekt') || typeName.includes('projekt')) return hour.change.TypeName || 'Projektový den';
                if (desc.includes('exkurze') || desc.includes('výlet') || desc.includes('akce') || typeName.includes('exkurze') || typeName.includes('výlet') || typeName.includes('akce')) {
                    return hour.change.TypeName || 'Školní akce';
                }
            }
            const name = (hour.subjectName || '').trim();
            if (name && name !== '?' && name !== 'Neznámý předmět') return name;

            const abbrev = (hour.subject || '').trim();
            if (abbrev && this.data?.marks) {
                const match = this.data.marks.find((s: any) =>
                    (s.subjectAbbrev || '').toLowerCase() === abbrev.toLowerCase() ||
                    (s.subjectName || '').toLowerCase().startsWith(abbrev.toLowerCase())
                );
                if (match?.subjectName) return match.subjectName;
            }

            if (abbrev && abbrev !== '?') return abbrev;
            return (hour.theme && hour.theme !== '?') ? hour.theme : '';
        }

        getRealWeekDays(offsetDays = 0) {
            const today = new Date();
            const monday = new Date(today);
            const day = monday.getDay();
            const diff = monday.getDate() - day + (day === 0 ? -6 : 1);
            monday.setDate(diff);
            monday.setHours(0, 0, 0, 0);
            monday.setDate(monday.getDate() + offsetDays);

            const dayNames = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek'];
            return dayNames.map((name, i) => {
                const d = new Date(monday);
                d.setDate(monday.getDate() + i);
                const year = d.getFullYear();
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const dayStr = String(d.getDate()).padStart(2, '0');
                return { dayName: name, date: d, dateStr: `${year}-${month}-${dayStr}`, dayNumber: d.getDate() };
            });
        }

        async prefetchNextWeek() {
            if (this.timetableType === 'permanent') return;
            const accountId = this.getCurrentAccountId();
            if (!accountId) return;
            const nextWeekMonday = this.getRealWeekDays(7)[0].date;
            const dateStr = this.getLocalDateString(nextWeekMonday);
            const cacheKey = 'actual_7';

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);
            try {
                const res = await fetch(`${API_BASE}/api/timetable?type=actual&date=${dateStr}`, {
                    headers: this.getAuthHeaders({ accountId }),
                    cache: 'no-store',
                    signal: controller.signal
                });
                if (res.ok) {
                    const nextTimetable = await res.json();
                    this.timetablesCache = { ...this.timetablesCache, [cacheKey]: nextTimetable };
                    this.scheduleTimetableCacheSave(accountId);
                    this.syncTimetableWidget();
                }
            } catch (e) {} finally {
                clearTimeout(timeoutId);
            }
        }

        formatTimetableDaysForWidget(rawTimetable: any[], weekDays: any[]): any[] {
            const grouped = (rawTimetable || []).map((day: any) => {
                const groupedHours: any[] = [];
                let currentGroup: any[] = [];
                (day.hours || []).forEach((h: any) => {
                    if (currentGroup.length === 0) currentGroup.push(h);
                    else if (currentGroup[0].hour === h.hour) currentGroup.push(h);
                    else { groupedHours.push(currentGroup); currentGroup = [h]; }
                });
                if (currentGroup.length > 0) groupedHours.push(currentGroup);
                return { ...day, groupedHours };
            });

            return weekDays.map(cal => {
                const apiMatch = grouped.find((d: any) => {
                    if (d?.date) return this.isSameDay(d.date, cal.date);
                    if (d?.dayName) return d.dayName.toLowerCase().startsWith(cal.dayName.substring(0, 2).toLowerCase());
                    return false;
                });

                const groupedHours = apiMatch?.groupedHours || [];
                const isHoliday = apiMatch ? (apiMatch.isHoliday || !groupedHours || groupedHours.length === 0) : false;
                const description = apiMatch?.description || (apiMatch ? 'Volno' : '');

                const hours = groupedHours.flatMap((group: any[]) => {
                    return (group || []).map((h: any) => {
                        if (!h) return null;
                        const isCanceled = this.isHourCanceled(h);
                        if (h.isEmpty && !isCanceled) return null;
                        const fullSubj = this.getFullSubjectName(h);
                        const tileSubj = this.getTileSubject(h);
                        const subj = fullSubj || tileSubj || (isCanceled ? 'Odpadá' : (h.subject || ''));
                        if (!subj && !isCanceled) return null;

                        const hourNum = this.getHourNumberFromTime(
                            h.beginTime,
                            (h.caption !== undefined && h.caption !== null && String(h.caption).trim() !== '') ? h.caption : h.hour
                        );

                        return {
                            hour: hourNum,
                            beginTime: h.beginTime || '',
                            endTime: h.endTime || '',
                            subject: h.subject || fullSubj,
                            subjectName: fullSubj,
                            room: (h.room && !isCanceled) ? h.room : '',
                            teacher: h.teacherName || h.teacher || '',
                            isCanceled: isCanceled,
                            isChanged: !isCanceled && !!h.change,
                            changeDesc: h.change?.Description || h.change?.TypeName || '',
                            isRecorded: !!h.recorded || !!(h.theme && h.theme.trim() && h.theme.trim() !== '?'),
                            theme: (h.theme && h.theme !== '?') ? h.theme.trim() : '',
                            notice: (h.notice && h.notice !== '?') ? h.notice.trim() : ''
                        };
                    }).filter(Boolean);
                });

                return {
                    dayName: cal.dayName,
                    dayNumber: cal.dayNumber,
                    date: cal.dateStr,
                    isHoliday: isHoliday && hours.length === 0,
                    description: description,
                    hours: hours
                };
            });
        }

        buildWidgetDays(): any[] {
            if (this.timetableType === 'permanent') {
                return this.formatTimetableDaysForWidget(
                    this.data?.timetable || this.timetablesCache['permanent'] || [],
                    this.getRealWeekDays(0)
                );
            }

            const currentWeekRaw = (this.weekOffset === 0 && this.data?.timetable)
                ? this.data.timetable
                : (this.timetablesCache['actual_0'] || this.data?.timetable || []);

            const nextWeekRaw = (this.weekOffset === 7 && this.data?.timetable)
                ? this.data.timetable
                : (this.timetablesCache['actual_7'] || []);

            const week0Days = this.formatTimetableDaysForWidget(currentWeekRaw, this.getRealWeekDays(0));

            const nextWeekMonday = this.getRealWeekDays(7)[0].date;
            const hasValidNextWeek = Array.isArray(nextWeekRaw) && nextWeekRaw.length > 0 &&
                nextWeekRaw.some((d: any) => d.date && this.isSameDay(d.date, nextWeekMonday));

            if (hasValidNextWeek) {
                const week1Days = this.formatTimetableDaysForWidget(nextWeekRaw, this.getRealWeekDays(7));
                return [...week0Days, ...week1Days];
            }

            if (navigator.onLine) {
                this.prefetchNextWeek();
            }

            return week0Days;
        }

        syncTimetableWidget() {
            if (typeof window === 'undefined' || !(window as any).AndroidApp?.updateTimetableWidget) return;

            if (this.widgetSyncTimer) {
                clearTimeout(this.widgetSyncTimer);
            }
            this.widgetSyncTimer = setTimeout(() => {
                this.widgetSyncTimer = null;
                scheduleAfterAnimation(() => {
                    const days = this.buildWidgetDays();
                    if (!days || days.length === 0) return;

                    try {
                        const widgetPayload = {
                            studentName: this.cleanName || 'Student',
                            weekRange: this.currentWeekRange || '',
                            updatedAt: new Date().toISOString(),
                            days: days
                        };

                        (window as any).AndroidApp.updateTimetableWidget(JSON.stringify(widgetPayload));
                    } catch (e) {
                        console.error('[Widget] Chyba při synchronizaci widgetu:', e);
                    }
                }, 0);
            }, 220);
        }

        initTipsState() {
            const hidden = this.centralUser?.id
                ? this.hideTips
                : (typeof window !== 'undefined' && localStorage.getItem('hideTips') === 'true');
            this.hideTips = hidden;
            this.didYouKnowDismissed = hidden;
            if (DID_YOU_KNOW_TIPS.length > 0) {
                this.didYouKnowIndex = Math.floor(Math.random() * DID_YOU_KNOW_TIPS.length);
            }
        }

        setHideTips(hidden: boolean, options?: { silent?: boolean }) {
            haptic('tick');
            this.hideTips = hidden;
            this.didYouKnowDismissed = hidden;
            if (typeof window !== 'undefined' && hidden) {
                try { localStorage.setItem('studentplus_tutorial_seen_v1', '1'); } catch {}
            }
            this.saveSettings();
            if (!options?.silent) {
                this.addToast(
                    hidden ? 'Tipy byly trvale skryty (lze znovu zapnout v Nastavení)' : 'Tipy v Menu znovu zapnuty',
                    'info'
                );
            }
        }

        openTutorial(tab: 'guide' | 'tips' = 'guide') {
            haptic('light');
            this.tutorialInitialTab = tab;
            this.showTutorialModal = true;
        }

        closeTutorial(markSeen = true) {
            this.showTutorialModal = false;
            if (markSeen && typeof window !== 'undefined') {
                try {
                    localStorage.setItem('studentplus_tutorial_seen_v1', '1');
                } catch (e) {}
            }
        }

        maybeShowFirstVisitTutorial() {
            if (typeof window === 'undefined' || this.hideTips) return;
            try {
                if (localStorage.getItem('studentplus_tutorial_seen_v1') === '1') return;
                if (this.showTutorialModal) return;
                this.tutorialInitialTab = 'guide';
                this.showTutorialModal = true;
            } catch (e) {}
        }

        dismissDidYouKnow(permanent = false) {
            if (permanent) {
                this.setHideTips(true);
                return;
            }
            haptic('light');
            this.didYouKnowDismissed = true;
        }

        openSettingsSection(section: SettingsSectionId) {
            if (section === 'transit') {
                this.switchTab('menu', 'transit', true);
                return;
            }
            this.settingsHighlightSection = section;
            this.settingsHighlightNonce += 1;
            this.switchTab('menu', 'settings', true);
        }

        runTipAction(action: TipAction) {
            haptic('light');
            if (action.type === 'tutorial') {
                this.openTutorial(action.modalTab ?? 'guide');
                return;
            }
            this.closeTutorial(true);
            if (action.type === 'settings') {
                this.openSettingsSection(action.section);
                return;
            }
            if (action.type === 'transit') {
                if (this.transitConfig.enabled && this.transitConfig.fromStop?.id && this.transitConfig.toStop?.id) {
                    this.showTransitModal = true;
                } else {
                    this.openSettingsSection('transit');
                }
                return;
            }
            if (action.type === 'tab') {
                this.switchTab(action.tab, action.view ?? 'main', true);
                if (action.komensTab) {
                    this.switchSubTab('komens', action.komensTab, true);
                }
                if (action.marksTab) {
                    this.switchSubTab('marks', action.marksTab, true);
                }
                if (action.homeworksTab) {
                    this.switchSubTab('homeworks', action.homeworksTab, true);
                }
            }
        }
}

export const app = new AppStore();
