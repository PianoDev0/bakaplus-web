import { Client, type StompSubscription, type IMessage } from '@stomp/stompjs';
import { parseQeroTimestampMs } from '$lib/components/chat/qeroUtils';
import type {
    QeroChat,
    QeroContact,
    QeroFriendRequest,
    QeroFriendRequestsResponse,
    QeroMessage,
    QeroMessagesPage,
    QeroRegisterPayload,
    QeroSession,
    QeroStatus,
    QeroUploadType,
    QeroUser
} from './types';

const LS_HOST_KEY = 'qero_api_host';
const LS_TOKEN_KEY = 'qero_token';
const LS_CAPTCHA_SITEKEY = 'qero_turnstile_sitekey';
const LS_PROXY_KEY = 'qero_use_proxy';

export const DEFAULT_QERO_HOST = 'https://api.qero.chat';
export const QERO_TERMS_VERSION = '2026-13-12.2';
export const ENV_TURNSTILE_SITEKEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

function decodeJwtPayload(token: string): { exp?: number; sid?: string; jti?: string } | null {
    try {
        const parts = String(token || '').split('.');
        if (parts.length < 2 || !parts[1]) return null;
        let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4 !== 0) b64 += '=';
        const bin = atob(b64);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        const json = new TextDecoder().decode(bytes);
        return JSON.parse(json);
    } catch {
        return null;
    }
}

function getJwtExpMs(token: string): number | null {
    const p = decodeJwtPayload(token);
    return typeof p?.exp === 'number' ? p.exp * 1000 : null;
}

function hasJwtSessionId(token: string): boolean {
    const p = decodeJwtPayload(token);
    return Boolean(p?.sid);
}

export function validateQeroPassword(password: string): string | null {
    if (!password || password.length < 6 || password.length > 50) {
        return 'Heslo musí mít 6 až 50 znaků.';
    }
    const byteLen = new TextEncoder().encode(password).length;
    if (byteLen > 72) {
        return 'Heslo může mít maximálně 72 bajtů.';
    }
    if (/\p{Extended_Pictographic}/u.test(password)) {
        return 'Heslo nesmí obsahovat emoji.';
    }
    return null;
}

export function normalizeQeroHost(raw: string): string {
    let val = String(raw || '').trim();
    if (!val) return DEFAULT_QERO_HOST;
    val = val.replace(/\/+$/, '');
    if (val.endsWith('/v1')) val = val.slice(0, -3).replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(val)) {
        const isLocal = /^(localhost|127\.0\.0\.1|192\.168\.|10\.)/i.test(val);
        val = `${isLocal ? 'http' : 'https'}://${val}`;
    }
    return val;
}

export interface QeroAccountSyncBridge {
    apiBase: string;
    getAuthHeaders: () => Record<string, string>;
    isAccountSyncAvailable: () => boolean;
}

class QeroApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

class QeroStore {
    apiHost = $state<string>(DEFAULT_QERO_HOST);
    useLocalProxy = $state<boolean>(Boolean(import.meta.env.DEV));
    turnstileSiteKey = $state<string>(ENV_TURNSTILE_SITEKEY);
    studentUserId = $state<string | null>(null);
    token = $state<string>('');
    user = $state<QeroUser | null>(null);

    initializing = $state<boolean>(true);
    authLoading = $state<boolean>(false);
    authError = $state<string>('');
    captchaRequired = $state<boolean>(false);
    isOffline = $state<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);
    connectionError = $state<boolean>(false);

    wsState = $state<'disconnected' | 'connecting' | 'connected' | 'reconnecting'>('disconnected');
    wsError = $state<string>('');

    contacts = $state<QeroContact[]>([]);
    chats = $state<QeroChat[]>([]);
    incomingRequests = $state<QeroFriendRequest[]>([]);
    outgoingRequests = $state<QeroFriendRequest[]>([]);

    activeChatId = $state<string | null>(null);
    selectedContactId = $state<string | null>(null);
    messagesByChat = $state<Record<string, QeroMessage[]>>({});
    hasMoreByChat = $state<Record<string, boolean>>({});
    loadingMessagesByChat = $state<Record<string, boolean>>({});
    loadingOlderByChat = $state<Record<string, boolean>>({});
    sendingMessage = $state<boolean>(false);

    typingUsersByChat = $state<Record<string, string[]>>({});
    highlightedMessageId = $state<string | null>(null);

    showProfileModal = $state<boolean>(false);
    showFriendsPanel = $state<boolean>(false);
    profileContactId = $state<string | null>(null);

    pendingCrop = $state<{
        file: File;
        fileType: QeroUploadType;
        onConfirm: (cropped: File) => void | Promise<void>;
    } | null>(null);

    messageMenu = $state<{
        chatId: string;
        msg: QeroMessage;
        authorName: string;
        locked: boolean;
        onReply: (msg: QeroMessage) => void;
        onEdit: (msg: QeroMessage) => void;
    } | null>(null);

    channelModal = $state<{
        mode: 'create' | 'edit';
        contact: QeroContact | null;
        chat: QeroChat | null;
    } | null>(null);

    imagePreview = $state<{
        url: string;
        title: string;
        kind: 'avatar' | 'banner';
    } | null>(null);

    sessions = $state<QeroSession[]>([]);
    sessionsLoading = $state<boolean>(false);
    accountLinked = $state<boolean>(false);

    private stompClient: Client | null = null;
    private personalSubs: StompSubscription[] = [];
    private chatSubs = new Map<string, StompSubscription>();
    private typingResetTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private lastSentTypingAt = new Map<string, number>();
    private stopTypingTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private activeTypingChats = new Set<string>();
    private initialized = false;
    private studentScopeInitialized = false;
    private refreshTimer: ReturnType<typeof setTimeout> | null = null;
    private refreshPromise: Promise<string | null> | null = null;
    private listenersAttached = false;
    private syncBridge: QeroAccountSyncBridge | null = null;
    private toastFn: ((msg: string, type?: 'info' | 'success' | 'error') => void) | null = null;

    setToastHandler(fn: (msg: string, type?: 'info' | 'success' | 'error') => void) {
        this.toastFn = fn;
    }

    setAccountSyncBridge(bridge: QeroAccountSyncBridge) {
        this.syncBridge = bridge;
    }

    private canSyncWithStudentAccount(): boolean {
        return Boolean(
            this.syncBridge?.isAccountSyncAvailable() &&
                normalizeQeroHost(this.apiHost) === DEFAULT_QERO_HOST
        );
    }

    private async fetchLinkedSessionFromStudentAccount(): Promise<{
        ok: boolean;
        linked?: boolean;
        token?: string;
        apiHost?: string;
        expired?: boolean;
        message?: string;
    }> {
        if (!this.syncBridge) return { ok: false };
        try {
            const res = await fetch(`${this.syncBridge.apiBase}/api/qero/session`, {
                method: 'GET',
                headers: this.syncBridge.getAuthHeaders(),
                cache: 'no-store'
            });
            if (!res.ok) return { ok: false };
            const data = await res.json();
            return { ok: true, ...(data || {}) };
        } catch {
            return { ok: false };
        }
    }

    private async pushSessionToStudentAccount(
        token: string,
        user?: QeroUser | null
    ): Promise<void> {
        if (!this.syncBridge || !this.canSyncWithStudentAccount() || !hasJwtSessionId(token)) {
            return;
        }
        try {
            const res = await fetch(`${this.syncBridge.apiBase}/api/qero/session`, {
                method: 'PUT',
                headers: this.syncBridge.getAuthHeaders(),
                body: JSON.stringify({
                    token,
                    apiHost: normalizeQeroHost(this.apiHost),
                    qeroUserId: user?.id || null,
                    qeroName: user?.name || null
                }),
                cache: 'no-store'
            });
            if (res.ok) {
                this.accountLinked = true;
            }
        } catch {}
    }

    private async deleteLinkedSessionFromStudentAccount(revokeRemote = true): Promise<void> {
        if (!this.syncBridge || !this.syncBridge.isAccountSyncAvailable()) return;
        try {
            await fetch(`${this.syncBridge.apiBase}/api/qero/session`, {
                method: 'DELETE',
                headers: this.syncBridge.getAuthHeaders(),
                body: JSON.stringify({ revokeRemote }),
                cache: 'no-store'
            });
        } catch {}
    }

    openCropper(
        file: File,
        fileType: QeroUploadType,
        onConfirm: (cropped: File) => void | Promise<void>
    ) {
        this.pendingCrop = { file, fileType, onConfirm };
    }

    closeCropper() {
        this.pendingCrop = null;
    }

    openMessageMenu(payload: {
        chatId: string;
        msg: QeroMessage;
        authorName: string;
        locked: boolean;
        onReply: (msg: QeroMessage) => void;
        onEdit: (msg: QeroMessage) => void;
    }) {
        this.messageMenu = payload;
    }

    closeMessageMenu() {
        this.messageMenu = null;
    }

    openContactProfile(contactId: string | null | undefined) {
        if (!contactId) return;
        this.profileContactId = contactId;
    }

    closeContactProfile() {
        this.profileContactId = null;
    }

    openCreateChannelModal(contact: QeroContact | null | undefined) {
        if (!contact || this.isContactDisabled(contact)) return;
        this.channelModal = {
            mode: 'create',
            contact,
            chat: null
        };
    }

    openEditChannelModal(chat: QeroChat | null | undefined) {
        if (!chat || chat.global) return;
        const contact = this.contacts.find((c) => c.id === chat.contactId) ?? null;
        this.channelModal = {
            mode: 'edit',
            contact,
            chat
        };
    }

    closeChannelModal() {
        this.channelModal = null;
    }

    openImagePreview(url: string | null | undefined, title: string, kind: 'avatar' | 'banner' = 'avatar') {
        if (!url) return;
        this.imagePreview = { url, title, kind };
    }

    closeImagePreview() {
        this.imagePreview = null;
    }

    private notify(msg: string, type: 'info' | 'success' | 'error' = 'info') {
        this.toastFn?.(msg, type);
    }

    readonly isAuthenticated = $derived(Boolean(this.token && this.user));

    readonly unreadTotal = $derived(
        this.chats.reduce((sum, chat) => sum + Math.max(0, Number(chat.unread) || 0), 0)
    );

    readonly incomingCount = $derived(this.incomingRequests.length);

    readonly activeChat = $derived(
        this.activeChatId ? this.chats.find((c) => c.id === this.activeChatId) || null : null
    );

    readonly activeContact = $derived.by(() => {
        const chat = this.activeChat;
        if (!chat) return null;
        return this.contacts.find((c) => c.id === chat.contactId) || null;
    });

    readonly profileContact = $derived.by(() => {
        if (!this.profileContactId) return null;
        return this.contacts.find((c) => c.id === this.profileContactId) || null;
    });

    get restBase(): string {
        if (this.useLocalProxy && import.meta.env.DEV) {
            return '/__qero_proxy/v1';
        }
        return `${normalizeQeroHost(this.apiHost)}/v1`;
    }

    get wsUrl(): string {
        if (this.useLocalProxy && import.meta.env.DEV && typeof window !== 'undefined') {
            const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const target = encodeURIComponent(normalizeQeroHost(this.apiHost));
            return `${proto}//${window.location.host}/__qero_proxy/qero-websocket?target=${target}`;
        }
        return `${normalizeQeroHost(this.apiHost).replace(/^http/i, 'ws')}/qero-websocket`;
    }

    isContactDisabled(contact: QeroContact | null | undefined): boolean {
        if (!contact) return true;
        return Boolean(
            contact.blocked ||
            contact.blockedMe ||
            contact.removed ||
            contact.removedMe ||
            contact.deleted
        );
    }

    contactLockReason(contact: QeroContact | null | undefined): string {
        if (!contact) return 'Kontakt není dostupný.';
        if (contact.deleted) return 'Tento uživatel smazal svůj účet.';
        if (contact.blocked) return 'Tohoto uživatele jsi zablokoval(a).';
        if (contact.blockedMe) return 'Tento uživatel tě zablokoval.';
        if (contact.removed || contact.removedMe) return 'Nejste již přátelé – nelze posílat zprávy.';
        return '';
    }

    private checkOnline(): boolean {
        if (typeof navigator === 'undefined') return true;
        const offline = !navigator.onLine;
        this.isOffline = offline;
        return !offline;
    }

    async init(force = false): Promise<void> {
        if (typeof window === 'undefined') return;
        this.checkOnline();
        if (this.initialized && !force) return;
        this.initialized = true;

        try {
            const savedHost = localStorage.getItem(LS_HOST_KEY);
            if (savedHost) this.apiHost = normalizeQeroHost(savedHost);
            const savedProxy = localStorage.getItem(LS_PROXY_KEY);
            if (savedProxy !== null) {
                this.useLocalProxy = import.meta.env.DEV && savedProxy !== '0';
            } else {
                this.useLocalProxy = Boolean(import.meta.env.DEV);
            }
            const savedSiteKey = localStorage.getItem(LS_CAPTCHA_SITEKEY);
            if (savedSiteKey && savedSiteKey.trim()) {
                this.turnstileSiteKey = savedSiteKey.trim();
            } else {
                this.turnstileSiteKey = ENV_TURNSTILE_SITEKEY;
            }
        } catch {}

        if (!this.listenersAttached) {
            this.listenersAttached = true;
            window.addEventListener('offline', () => {
                this.isOffline = true;
                this.clearRefreshTimer();
                this.disconnectWs();
                this.wsError = '';
            });
            window.addEventListener('online', () => {
                this.isOffline = false;
                if (this.isAuthenticated) {
                    void this.refreshAll();
                    this.connectWs();
                } else if (this.token || this.studentUserId) {
                    void this.retryConnection();
                }
            });
            window.addEventListener('storage', (e) => {
                const key = this.scopedTokenKey(this.studentUserId);
                if (e.key !== key) return;
                const next = e.newValue || '';
                if (next && next !== this.token) {
                    this.token = next;
                    this.scheduleTokenRefresh();
                } else if (!next && (this.user || this.token)) {
                    this.clearRefreshTimer();
                    this.resetSessionViewState();
                    this.token = '';
                }
            });
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible' && this.token && this.user && this.checkOnline()) {
                    const expMs = getJwtExpMs(this.token);
                    if (expMs && expMs - Date.now() <= 90_000) {
                        void this.refreshToken(this.token);
                    }
                }
            });
        }
    }

    async retryConnection(): Promise<void> {
        if (!this.checkOnline()) {
            this.notify('Stále jsi offline.', 'info');
            return;
        }
        this.authError = '';
        this.connectionError = false;
        if (this.isAuthenticated) {
            await this.refreshAll();
            this.connectWs();
            return;
        }
        if (this.studentUserId) {
            this.studentScopeInitialized = false;
            await this.syncStudentUser(this.studentUserId);
            return;
        }
        if (this.token) {
            await this.restoreSession();
        }
    }

    private scopedTokenKey(uid: string | null): string {
        return uid ? `${LS_TOKEN_KEY}_${uid}` : LS_TOKEN_KEY;
    }

    private scopedHostKey(uid: string | null): string {
        return uid ? `${LS_HOST_KEY}_${uid}` : LS_HOST_KEY;
    }

    async syncStudentUser(studentUserId: string | null | undefined): Promise<void> {
        if (typeof window === 'undefined') return;
        const nextId = studentUserId ? String(studentUserId).trim() : null;
        if (this.studentScopeInitialized && nextId === this.studentUserId) return;

        this.studentScopeInitialized = true;
        this.studentUserId = nextId;
        this.accountLinked = false;
        this.resetSessionViewState();
        this.showProfileModal = false;
        this.showFriendsPanel = false;
        this.authError = '';
        this.connectionError = false;
        this.captchaRequired = false;

        let localToken = '';
        try {
            const scopedHost = localStorage.getItem(this.scopedHostKey(nextId));
            const fallbackHost = localStorage.getItem(LS_HOST_KEY);
            this.apiHost = normalizeQeroHost(scopedHost || fallbackHost || DEFAULT_QERO_HOST);

            const tokenKey = this.scopedTokenKey(nextId);
            localToken = localStorage.getItem(tokenKey) || '';
            if (nextId && !localToken) {
                const legacyToken = localStorage.getItem(LS_TOKEN_KEY) || '';
                if (legacyToken) {
                    localToken = legacyToken;
                    localStorage.setItem(tokenKey, legacyToken);
                    localStorage.removeItem(LS_TOKEN_KEY);
                }
            }
            this.token = localToken;
        } catch {
            this.token = '';
        }

        if (!this.checkOnline()) {
            this.initializing = false;
            return;
        }

        if (nextId && this.canSyncWithStudentAccount()) {
            this.initializing = true;
            const remote = await this.fetchLinkedSessionFromStudentAccount();
            if (this.studentUserId !== nextId) return;

            if (remote.ok && remote.linked && remote.token) {
                this.accountLinked = true;
                if (remote.apiHost) {
                    this.setApiHost(remote.apiHost);
                }
                this.saveToken(remote.token);
            } else if (remote.ok && !remote.linked) {
                if (remote.expired) {
                    this.saveToken('');
                    this.authError = remote.message || 'Přihlášení v Qero vypršelo, přihlas se prosím znovu.';
                    this.initializing = false;
                    return;
                }
                if (!localToken || !hasJwtSessionId(localToken)) {
                    this.saveToken('');
                    this.initializing = false;
                    return;
                }
            }
        }

        if (!this.token) {
            this.initializing = false;
            return;
        }

        await this.restoreSession();
    }

    setApiHost(nextHost: string) {
        const normalized = normalizeQeroHost(nextHost);
        this.apiHost = normalized;
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(LS_HOST_KEY, normalized);
                if (this.studentUserId) {
                    localStorage.setItem(this.scopedHostKey(this.studentUserId), normalized);
                }
            } catch {}
        }
    }

    setUseLocalProxy(enabled: boolean) {
        this.useLocalProxy = Boolean(import.meta.env.DEV && enabled);
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem(LS_PROXY_KEY, this.useLocalProxy ? '1' : '0');
            } catch {}
        }
        if (this.stompClient?.active) {
            this.reconnectWs();
        }
    }

    setTurnstileSiteKey(siteKey: string) {
        const clean = siteKey.trim();
        this.turnstileSiteKey = clean || ENV_TURNSTILE_SITEKEY;
        if (typeof window !== 'undefined') {
            try {
                if (clean && clean !== ENV_TURNSTILE_SITEKEY) {
                    localStorage.setItem(LS_CAPTCHA_SITEKEY, clean);
                } else {
                    localStorage.removeItem(LS_CAPTCHA_SITEKEY);
                }
            } catch {}
        }
    }

    private clearRefreshTimer() {
        if (this.refreshTimer) {
            clearTimeout(this.refreshTimer);
            this.refreshTimer = null;
        }
    }

    private scheduleTokenRefresh() {
        this.clearRefreshTimer();
        if (!this.token || typeof window === 'undefined') return;
        const expMs = getJwtExpMs(this.token);
        if (!expMs) return;

        const delay = expMs - Date.now() - 60_000;
        const maxTimeout = 2_000_000_000;
        const scheduledMs =
            delay <= 0
                ? this.user
                    ? 1_000
                    : null
                : Math.min(Math.max(delay, 5_000), maxTimeout);

        if (scheduledMs === null) return;
        const tokenSnapshot = this.token;
        this.refreshTimer = setTimeout(() => {
            if (this.token === tokenSnapshot) {
                void this.refreshToken(tokenSnapshot);
            }
        }, scheduledMs);
    }

    private saveToken(nextToken: string) {
        this.token = nextToken;
        if (typeof window !== 'undefined') {
            try {
                const key = this.scopedTokenKey(this.studentUserId);
                if (nextToken) {
                    localStorage.setItem(key, nextToken);
                } else {
                    localStorage.removeItem(key);
                    if (this.studentUserId) localStorage.removeItem(LS_TOKEN_KEY);
                }
            } catch {}
        }
        if (nextToken) {
            this.scheduleTokenRefresh();
        } else {
            this.clearRefreshTimer();
        }
    }

    async refreshToken(expectedToken?: string): Promise<string | null> {
        if (typeof window === 'undefined' || !this.checkOnline()) return null;
        if (this.refreshPromise) return this.refreshPromise;

        const startingToken = expectedToken || this.token;
        if (!startingToken) return null;

        const tokenKey = this.scopedTokenKey(this.studentUserId);
        const execRefresh = async (): Promise<string | null> => {
            try {
                const stored = localStorage.getItem(tokenKey) || '';
                if (stored && stored !== startingToken) {
                    this.token = stored;
                    this.scheduleTokenRefresh();
                    return stored;
                }
            } catch {}

            const currentToken = this.token || startingToken;
            if (!currentToken) return null;

            if (this.syncBridge && this.canSyncWithStudentAccount() && this.accountLinked) {
                try {
                    const res = await fetch(`${this.syncBridge.apiBase}/api/qero/session/refresh`, {
                        method: 'POST',
                        headers: this.syncBridge.getAuthHeaders(),
                        body: JSON.stringify({ failedToken: currentToken }),
                        cache: 'no-store'
                    });
                    const data = await res.json().catch(() => null);
                    if (res.ok && data?.token) {
                        this.saveToken(data.token);
                        return data.token;
                    }
                    if (res.status === 401 || res.status === 404) {
                        this.accountLinked = false;
                        this.handleUnauthorized(
                            data?.error || 'Přihlášení v Qero vypršelo, přihlas se prosím znovu.'
                        );
                        return null;
                    }
                } catch {}

                this.clearRefreshTimer();
                if (this.token) {
                    const retrySnap = this.token;
                    this.refreshTimer = setTimeout(() => {
                        if (this.token === retrySnap) {
                            void this.refreshToken(retrySnap);
                        }
                    }, 60_000);
                }
                return null;
            }

            try {
                const data = await this.request<{ token: string }>('/auth/refresh', {
                    method: 'POST',
                    auth: true,
                    tokenOverride: currentToken,
                    skipAuthRefresh: true
                });
                if (data?.token) {
                    this.saveToken(data.token);
                    return data.token;
                }
                return null;
            } catch (err: any) {
                if (err instanceof QeroApiError && err.status === 401) {
                    this.handleUnauthorized(err.message || 'Přihlášení vypršelo, přihlas se prosím znovu.');
                    return null;
                }
                this.clearRefreshTimer();
                if (this.token) {
                    const retrySnap = this.token;
                    this.refreshTimer = setTimeout(() => {
                        if (this.token === retrySnap) {
                            void this.refreshToken(retrySnap);
                        }
                    }, 60_000);
                }
                return null;
            }
        };

        const runWithLock = async (): Promise<string | null> => {
            const locks = (navigator as any)?.locks;
            if (locks && typeof locks.request === 'function') {
                return locks.request(
                    `qero_token_refresh_${this.studentUserId || 'default'}`,
                    async () => execRefresh()
                );
            }
            return execRefresh();
        };

        this.refreshPromise = runWithLock().finally(() => {
            this.refreshPromise = null;
        });
        return this.refreshPromise;
    }

    private async request<T>(
        path: string,
        options: {
            method?: string;
            body?: unknown;
            formData?: FormData;
            auth?: boolean;
            tokenOverride?: string;
            skipAuthRefresh?: boolean;
        } = {}
    ): Promise<T> {
        const useAuth = options.auth !== false;
        const headers: Record<string, string> = {};
        const activeToken = options.tokenOverride ?? this.token;

        if (this.useLocalProxy && import.meta.env.DEV) {
            headers['x-qero-target'] = normalizeQeroHost(this.apiHost);
        }
        if (useAuth && activeToken) {
            headers['Authorization'] = `Bearer ${activeToken}`;
        }
        if (options.body !== undefined && !options.formData) {
            headers['Content-Type'] = 'application/json';
        }

        if (!this.checkOnline()) {
            throw new QeroApiError(0, 'Jsi offline. Pro použití chatu se připoj k internetu.');
        }

        let res: Response;
        try {
            res = await fetch(`${this.restBase}${path}`, {
                method: options.method || 'GET',
                headers,
                body: options.formData ? options.formData : options.body !== undefined ? JSON.stringify(options.body) : undefined,
                cache: 'no-store'
            });
        } catch {
            const offline = !this.checkOnline();
            throw new QeroApiError(
                0,
                offline
                    ? 'Jsi offline. Pro použití chatu se připoj k internetu.'
                    : 'Nepodařilo se připojit k chatu. Zkontroluj připojení k internetu a zkus to znovu.'
            );
        }

        const text = await res.text();
        let parsed: any = null;
        if (text && text.trim().length > 0) {
            try {
                parsed = JSON.parse(text);
            } catch {
                parsed = null;
            }
        }

        if (!res.ok) {
            const msg =
                parsed?.message ||
                (res.status === 401
                    ? 'Relace vypršela nebo je token neplatný.'
                    : res.status === 429
                      ? 'Zpomal! Příliš mnoho požadavků.'
                      : `Chyba serveru (${res.status}).`);

            if (res.status === 401 && useAuth && !options.tokenOverride && !options.skipAuthRefresh) {
                const refreshed = await this.refreshToken(activeToken);
                if (refreshed) {
                    return this.request<T>(path, {
                        ...options,
                        tokenOverride: refreshed,
                        skipAuthRefresh: true
                    });
                }
                throw new QeroApiError(401, msg);
            }
            throw new QeroApiError(res.status, msg);
        }

        return parsed as T;
    }

    private resetSessionViewState() {
        this.clearRefreshTimer();
        this.disconnectWs();
        this.clearTypingState();
        this.user = null;
        this.contacts = [];
        this.chats = [];
        this.incomingRequests = [];
        this.outgoingRequests = [];
        this.sessions = [];
        this.activeChatId = null;
        this.selectedContactId = null;
        this.profileContactId = null;
        this.messageMenu = null;
        this.pendingCrop = null;
        this.messagesByChat = {};
        this.hasMoreByChat = {};
        this.wsError = '';
    }

    private handleUnauthorized(reason?: string) {
        this.resetSessionViewState();
        this.saveToken('');
        if (reason) this.authError = reason;
    }

    private async completeAuthSession(token: string, user: QeroUser): Promise<void> {
        this.captchaRequired = false;
        this.connectionError = false;
        this.saveToken(token);
        this.user = user;
        if (this.canSyncWithStudentAccount() && hasJwtSessionId(token)) {
            void this.pushSessionToStudentAccount(token, user);
        }
        await this.refreshAll();
        this.connectWs();
    }

    async restoreSession(): Promise<boolean> {
        if (!this.token) {
            this.initializing = false;
            return false;
        }
        if (!this.checkOnline()) {
            this.initializing = false;
            return false;
        }
        if (!hasJwtSessionId(this.token)) {
            this.handleUnauthorized('Qero aktualizovalo přihlašování – přihlas se prosím znovu.');
            this.initializing = false;
            return false;
        }

        this.initializing = true;
        this.authError = '';
        this.connectionError = false;
        try {
            const expMs = getJwtExpMs(this.token);
            if (expMs && expMs - Date.now() <= 60_000) {
                const refreshed = await this.refreshToken(this.token);
                if (!refreshed) {
                    if (this.token) {
                        this.connectionError = true;
                        this.authError = this.isOffline
                            ? 'Jsi offline. Pro použití chatu se připoj k internetu.'
                            : 'Chat je dočasně nedostupný. Zkus to prosím za chvíli znovu.';
                    }
                    return false;
                }
            }
            const data = await this.request<{ user: QeroUser }>('/users/me');
            await this.completeAuthSession(this.token, data.user);
            return true;
        } catch (err: any) {
            if (err instanceof QeroApiError && err.status === 401) {
                return false;
            }
            if (err instanceof QeroApiError && err.status === 0) {
                this.connectionError = true;
            }
            this.authError = err?.message || 'Nepodařilo se připojit k chatu.';
            return false;
        } finally {
            this.initializing = false;
        }
    }

    async loginWithPassword(
        email: string,
        password: string,
        captchaToken?: string,
        remember = true
    ): Promise<boolean> {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !password) {
            this.authError = 'Vyplň e-mail a heslo.';
            return false;
        }
        this.authLoading = true;
        this.authError = '';
        try {
            const body: Record<string, unknown> = {
                email: cleanEmail,
                password,
                remember: Boolean(remember)
            };
            if (captchaToken?.trim()) body.captchaToken = captchaToken.trim();
            const data = await this.request<{ token: string; user: QeroUser }>('/auth/login', {
                method: 'POST',
                body,
                auth: false
            });
            await this.completeAuthSession(data.token, data.user);
            this.notify('Přihlášeno do Qero chatu.', 'success');
            return true;
        } catch (err: any) {
            const msg = String(err?.message || 'Přihlášení se nezdařilo.');
            if (err?.status === 400 && /robot|captcha|turnstile/i.test(msg)) {
                this.captchaRequired = true;
            }
            this.authError = msg;
            return false;
        } finally {
            this.authLoading = false;
        }
    }

    async register(payload: QeroRegisterPayload): Promise<boolean> {
        const cleanName = payload.name.trim();
        const cleanEmail = payload.email.trim().toLowerCase();
        if (cleanName.length < 3 || cleanName.length > 20) {
            this.authError = 'Jméno musí mít 3 až 20 znaků.';
            return false;
        }
        if (!cleanEmail) {
            this.authError = 'Vyplň platný e-mail.';
            return false;
        }
        const pwErr = validateQeroPassword(payload.password);
        if (pwErr) {
            this.authError = pwErr;
            return false;
        }
        if (!payload.agreeTerms || !payload.ageConfirmed) {
            this.authError = 'Pro registraci musíš potvrdit podmínky používání i věkovou hranici.';
            return false;
        }

        this.authLoading = true;
        this.authError = '';
        try {
            const body: Record<string, unknown> = {
                name: cleanName,
                email: cleanEmail,
                password: payload.password,
                agreeTerms: true,
                ageConfirmed: true,
                agreeNews: Boolean(payload.agreeNews),
                remember: payload.remember !== false,
                termsVersion: QERO_TERMS_VERSION
            };
            if (payload.captchaToken?.trim()) body.captchaToken = payload.captchaToken.trim();
            const data = await this.request<{ token: string; user: QeroUser }>('/auth/register', {
                method: 'POST',
                body,
                auth: false
            });
            await this.completeAuthSession(data.token, data.user);
            this.notify('Účet v Qero vytvořen!', 'success');
            return true;
        } catch (err: any) {
            const msg = String(err?.message || 'Registrace se nezdařila.');
            if (err?.status === 400 && /robot|captcha|turnstile/i.test(msg)) {
                this.captchaRequired = true;
            }
            this.authError = msg;
            return false;
        } finally {
            this.authLoading = false;
        }
    }

    async loginWithToken(rawToken: string): Promise<boolean> {
        const cleanToken = rawToken.trim().replace(/^Bearer\s+/i, '');
        if (!cleanToken) {
            this.authError = 'Vlož platný JWT token.';
            return false;
        }
        this.authLoading = true;
        this.authError = '';
        try {
            const data = await this.request<{ user: QeroUser }>('/users/me', {
                tokenOverride: cleanToken
            });
            await this.completeAuthSession(cleanToken, data.user);
            this.notify('Qero token ověřen a chat připojen.', 'success');
            return true;
        } catch (err: any) {
            this.authError = err?.message || 'Neplatný JWT token.';
            return false;
        } finally {
            this.authLoading = false;
        }
    }

    async acceptInvite(
        inviteToken: string,
        name: string,
        password: string,
        remember = true
    ): Promise<boolean> {
        const cleanToken = inviteToken.trim();
        const cleanName = name.trim();
        if (!cleanToken || !cleanName || !password) {
            this.authError = 'Vyplň token pozvánky, jméno i heslo.';
            return false;
        }
        if (cleanName.length < 3 || cleanName.length > 20) {
            this.authError = 'Jméno musí mít 3 až 20 znaků.';
            return false;
        }
        const pwErr = validateQeroPassword(password);
        if (pwErr) {
            this.authError = pwErr;
            return false;
        }

        this.authLoading = true;
        this.authError = '';
        try {
            const data = await this.request<{ token: string; user: QeroUser }>('/auth/accept-invite', {
                method: 'POST',
                body: {
                    token: cleanToken,
                    name: cleanName,
                    password,
                    remember: Boolean(remember)
                },
                auth: false
            });
            let resolvedUser = data.user;
            if (!resolvedUser?.friendCode) {
                try {
                    const me = await this.request<{ user: QeroUser }>('/users/me', { tokenOverride: data.token });
                    resolvedUser = me.user;
                } catch {}
            }
            await this.completeAuthSession(data.token, resolvedUser);
            this.notify('Pozvánka přijata, účet připraven!', 'success');
            return true;
        } catch (err: any) {
            this.authError = err?.message || 'Přijetí pozvánky selhalo.';
            return false;
        } finally {
            this.authLoading = false;
        }
    }

    async forgotPassword(email: string, captchaToken?: string): Promise<string> {
        const body: Record<string, string> = { email: email.trim().toLowerCase() };
        if (captchaToken?.trim()) body.captchaToken = captchaToken.trim();
        const data = await this.request<{ message?: string }>('/auth/forgot-password', {
            method: 'POST',
            body,
            auth: false
        });
        return data?.message || 'Pokud účet existuje, e-mail s pokyny byl odeslán.';
    }

    async resetPassword(token: string, newPassword: string): Promise<string> {
        const data = await this.request<{ message?: string }>('/auth/reset-password', {
            method: 'POST',
            body: { token: token.trim(), newPassword },
            auth: false
        });
        return data?.message || 'Reset hesla proběhl úspěšně.';
    }

    async logout(): Promise<void> {
        const tok = this.token;
        const wasLinked = this.accountLinked && this.canSyncWithStudentAccount();
        this.clearRefreshTimer();
        this.resetSessionViewState();
        this.saveToken('');
        this.accountLinked = false;
        this.authError = '';
        this.showProfileModal = false;
        this.showFriendsPanel = false;

        if (wasLinked) {
            this.notify('Qero účet odpojen ze Student+.', 'info');
            void this.deleteLinkedSessionFromStudentAccount(true);
            return;
        }

        this.notify('Odhlášeno z Qero chatu.', 'info');
        if (tok) {
            try {
                await this.request<void>('/auth/logout', {
                    method: 'POST',
                    auth: true,
                    tokenOverride: tok,
                    skipAuthRefresh: true
                });
            } catch {}
        }
    }

    async fetchSessions(): Promise<QeroSession[]> {
        if (!this.token) return [];
        this.sessionsLoading = true;
        try {
            const list = await this.request<QeroSession[]>('/users/me/sessions');
            const arr = Array.isArray(list) ? [...list] : [];
            arr.sort((a, b) => {
                if (a.current !== b.current) return a.current ? -1 : 1;
                return parseQeroTimestampMs(b.lastUsedAt) - parseQeroTimestampMs(a.lastUsedAt);
            });
            this.sessions = arr;
            return arr;
        } catch (err: any) {
            this.notify(err?.message || 'Nepodařilo se načíst přihlášená zařízení.', 'error');
            return this.sessions;
        } finally {
            this.sessionsLoading = false;
        }
    }

    async revokeSession(sessionId: string): Promise<void> {
        try {
            await this.request<void>(`/users/me/sessions/${encodeURIComponent(sessionId)}`, {
                method: 'DELETE'
            });
            this.sessions = this.sessions.filter((s) => s.id !== sessionId);
            this.notify('Zařízení odhlášeno.', 'info');
        } catch (err: any) {
            this.notify(err?.message || 'Nepodařilo se odhlásit zařízení.', 'error');
        }
    }

    async revokeOtherSessions(): Promise<void> {
        try {
            await this.request<void>('/users/me/sessions', {
                method: 'DELETE'
            });
            this.sessions = this.sessions.filter((s) => s.current);
            this.notify('Všechna ostatní zařízení byla odhlášena.', 'info');
        } catch (err: any) {
            this.notify(err?.message || 'Nepodařilo se odhlásit ostatní zařízení.', 'error');
        }
    }

    async refreshAll(): Promise<void> {
        if (!this.token || !this.checkOnline()) return;
        const [friendsRes, chatsRes, reqRes] = await Promise.allSettled([
            this.fetchFriends(),
            this.fetchChats(),
            this.fetchRequests()
        ]);
        if (friendsRes.status === 'rejected' && friendsRes.reason?.status === 401) return;
        if (chatsRes.status === 'rejected' && chatsRes.reason?.status === 401) return;
        if (reqRes.status === 'rejected' && reqRes.reason?.status === 401) return;
        this.syncChatSubscriptions();
    }

    async fetchFriends(): Promise<QeroContact[]> {
        const list = await this.request<QeroContact[]>('/friends');
        this.contacts = Array.isArray(list) ? list : [];
        this.ensureSelectedContact();
        return this.contacts;
    }

    async fetchChats(): Promise<QeroChat[]> {
        const list = await this.request<QeroChat[]>('/chats');
        this.chats = Array.isArray(list) ? list : [];
        if (this.activeChatId && !this.chats.some((c) => c.id === this.activeChatId)) {
            this.activeChatId = null;
        }
        this.ensureSelectedContact();
        this.syncChatSubscriptions();
        return this.chats;
    }

    selectContact(contactId: string) {
        this.selectedContactId = contactId;
        this.showFriendsPanel = false;
    }

    private ensureSelectedContact() {
        if (this.contacts.length === 0) {
            this.selectedContactId = null;
            return;
        }
        if (this.selectedContactId && this.contacts.some((c) => c.id === this.selectedContactId)) {
            return;
        }
        const unreadChat = this.chats.find((c) => (c.unread || 0) > 0);
        if (unreadChat && this.contacts.some((c) => c.id === unreadChat.contactId)) {
            this.selectedContactId = unreadChat.contactId;
            return;
        }
        const firstActive = this.contacts.find((c) => !this.isContactDisabled(c));
        this.selectedContactId = firstActive?.id || this.contacts[0].id;
    }

    async fetchRequests(): Promise<void> {
        const data = await this.request<QeroFriendRequestsResponse>('/friends/requests');
        this.incomingRequests = Array.isArray(data?.incoming) ? data.incoming : [];
        this.outgoingRequests = Array.isArray(data?.outgoing) ? data.outgoing : [];
    }

    async sendFriendRequest(code: string): Promise<void> {
        const req = await this.request<QeroFriendRequest>('/friends/requests', {
            method: 'POST',
            body: { code: code.trim() }
        });
        if (req) {
            this.outgoingRequests = [req, ...this.outgoingRequests.filter((r) => r.id !== req.id)];
        } else {
            await this.fetchRequests();
        }
        this.notify('Žádost o přátelství odeslána.', 'success');
    }

    async respondFriendRequest(requestId: number, accept: boolean): Promise<void> {
        await this.request<void>(`/friends/requests/${requestId}/respond`, {
            method: 'POST',
            body: { accept }
        });
        this.incomingRequests = this.incomingRequests.filter((r) => r.id !== requestId);
        if (accept) {
            await Promise.all([this.fetchFriends(), this.fetchChats()]);
            this.notify('Přítel přidán!', 'success');
        } else {
            this.notify('Žádost odmítnuta.', 'info');
        }
    }

    async cancelFriendRequest(requestId: number): Promise<void> {
        await this.request<void>(`/friends/requests/${requestId}`, { method: 'DELETE' });
        this.incomingRequests = this.incomingRequests.filter((r) => r.id !== requestId);
        this.outgoingRequests = this.outgoingRequests.filter((r) => r.id !== requestId);
    }

    async removeFriend(contactId: string): Promise<void> {
        await this.request<void>(`/friends/${contactId}`, { method: 'DELETE' });
        await this.fetchFriends();
        this.notify('Kontakt odebrán z přátel.', 'info');
    }

    async blockContact(contactId: string): Promise<void> {
        await this.request<{ message?: string }>(`/users/${contactId}/block`, { method: 'POST' });
        await this.fetchFriends();
        this.notify('Uživatel zablokován.', 'info');
    }

    async unblockContact(contactId: string): Promise<void> {
        await this.request<{ message?: string }>(`/users/${contactId}/unblock`, { method: 'POST' });
        await this.fetchFriends();
        this.notify('Uživatel odblokován.', 'success');
    }

    async createChat(contactId: string, name: string, icon: string | null = null): Promise<void> {
        await this.request<void>('/chats', {
            method: 'POST',
            body: {
                contactId,
                name: name.trim().slice(0, 40),
                icon: icon && icon.trim() ? icon.trim() : null
            }
        });
        await this.fetchChats();
        this.notify('Chat vytvořen.', 'success');
    }

    async updateChat(chatId: string, name: string, icon: string | null): Promise<void> {
        await this.request<void>(`/chats/${chatId}`, {
            method: 'PATCH',
            body: {
                name: name.trim().slice(0, 40),
                icon: icon && icon.trim() ? icon.trim() : null
            }
        });
        await this.fetchChats();
        this.notify('Chat upraven.', 'success');
    }

    async deleteChat(chatId: string): Promise<void> {
        await this.request<void>(`/chats/${chatId}`, { method: 'DELETE' });
        if (this.activeChatId === chatId) {
            this.activeChatId = null;
        }
        const nextMsgs = { ...this.messagesByChat };
        delete nextMsgs[chatId];
        this.messagesByChat = nextMsgs;
        await this.fetchChats();
        this.notify('Chat smazán.', 'info');
    }

    async markChatRead(chatId: string): Promise<void> {
        this.chats = this.chats.map((c) => (c.id === chatId ? { ...c, unread: 0 } : c));
        try {
            await this.request<void>(`/chats/${chatId}/read`, { method: 'POST' });
        } catch {}
    }

    async openChat(chatId: string): Promise<void> {
        if (this.activeChatId && this.activeChatId !== chatId) {
            this.stopTypingImmediately(this.activeChatId);
        }
        const targetChat = this.chats.find((c) => c.id === chatId);
        if (targetChat) {
            this.selectedContactId = targetChat.contactId;
        }
        this.showFriendsPanel = false;
        this.activeChatId = chatId;
        this.loadingMessagesByChat = { ...this.loadingMessagesByChat, [chatId]: true };
        try {
            const page = await this.request<QeroMessagesPage>(`/conversations/${chatId}/messages?limit=30`);
            const existing = this.messagesByChat[chatId] || [];
            const incoming = Array.isArray(page?.messages) ? page.messages : [];
            const merged = this.mergeDedupeMessages(existing, incoming);
            this.messagesByChat = { ...this.messagesByChat, [chatId]: merged };
            this.hasMoreByChat = { ...this.hasMoreByChat, [chatId]: Boolean(page?.hasMore) };
            await this.markChatRead(chatId);
        } catch (err: any) {
            this.notify(err?.message || 'Nepodařilo se načíst zprávy.', 'error');
        } finally {
            this.loadingMessagesByChat = { ...this.loadingMessagesByChat, [chatId]: false };
        }
    }

    closeChat() {
        if (this.activeChatId) {
            this.stopTypingImmediately(this.activeChatId);
        }
        this.activeChatId = null;
    }

    async loadOlderMessages(chatId: string): Promise<number> {
        if (this.loadingOlderByChat[chatId] || !this.hasMoreByChat[chatId]) return 0;
        const current = this.messagesByChat[chatId] || [];
        if (current.length === 0) return 0;
        const oldest = current[0];
        this.loadingOlderByChat = { ...this.loadingOlderByChat, [chatId]: true };
        try {
            const page = await this.request<QeroMessagesPage>(
                `/conversations/${chatId}/messages?limit=30&before=${encodeURIComponent(oldest.createdAt)}`
            );
            const older = Array.isArray(page?.messages) ? page.messages : [];
            this.messagesByChat = {
                ...this.messagesByChat,
                [chatId]: this.mergeDedupeMessages(older, current)
            };
            this.hasMoreByChat = { ...this.hasMoreByChat, [chatId]: Boolean(page?.hasMore) };
            return older.length;
        } catch (err: any) {
            this.notify(err?.message || 'Nepodařilo se načíst starší zprávy.', 'error');
            return 0;
        } finally {
            this.loadingOlderByChat = { ...this.loadingOlderByChat, [chatId]: false };
        }
    }

    async ensureMessageLoadedForReply(chatId: string, targetId: string): Promise<boolean> {
        let safety = 5;
        while (safety > 0) {
            const list = this.messagesByChat[chatId] || [];
            if (list.some((m) => m.id === targetId)) return true;
            if (!this.hasMoreByChat[chatId]) return false;
            const added = await this.loadOlderMessages(chatId);
            if (added === 0) return false;
            safety -= 1;
        }
        return Boolean((this.messagesByChat[chatId] || []).some((m) => m.id === targetId));
    }

    async sendMessage(chatId: string, text: string, replyToId?: string | null): Promise<QeroMessage | null> {
        const trimmed = text.trim();
        if (!trimmed || trimmed.length > 1000) return null;
        this.sendingMessage = true;
        this.stopTypingImmediately(chatId);
        try {
            const body: Record<string, string> = { text: trimmed };
            if (replyToId) body.replyToId = replyToId;
            const msg = await this.request<QeroMessage>(`/conversations/${chatId}/messages`, {
                method: 'POST',
                body
            });
            this.upsertMessage(chatId, msg);
            return msg;
        } catch (err: any) {
            this.notify(err?.message || 'Zprávu se nepodařilo odeslat.', 'error');
            return null;
        } finally {
            this.sendingMessage = false;
        }
    }

    async editMessage(chatId: string, messageId: string, newText: string): Promise<boolean> {
        const trimmed = newText.trim();
        if (!trimmed || trimmed.length > 1000) return false;
        const current = (this.messagesByChat[chatId] || []).find((m) => m.id === messageId);
        if (current && current.text === trimmed) return true;

        try {
            const updated = await this.request<QeroMessage>(`/conversations/${chatId}/messages/${messageId}`, {
                method: 'PATCH',
                body: { text: trimmed }
            });
            this.applyMessageEdited(chatId, messageId, updated?.text ?? trimmed);
            return true;
        } catch (err: any) {
            this.notify(err?.message || 'Úprava zprávy se nezdařila.', 'error');
            return false;
        }
    }

    async deleteMessage(chatId: string, messageId: string): Promise<boolean> {
        try {
            await this.request<void>(`/conversations/${chatId}/messages/${messageId}`, {
                method: 'DELETE'
            });
            this.applyMessageDeleted(chatId, messageId);
            return true;
        } catch (err: any) {
            this.notify(err?.message || 'Smazání zprávy se nezdařilo.', 'error');
            return false;
        }
    }

    async uploadImage(file: File, fileType: QeroUploadType): Promise<string> {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('fileType', fileType);
        const res = await this.request<{ url: string }>('/upload', {
            method: 'POST',
            formData: fd
        });
        return res.url;
    }

    async updateProfile(patch: {
        name: string;
        status: QeroStatus;
        statusText: string | null;
        avatarUrl?: string | null;
        bannerUrl?: string | null;
    }): Promise<QeroUser | null> {
        const body = {
            name: patch.name.trim(),
            status: patch.status,
            statusText: patch.statusText,
            avatarUrl: patch.avatarUrl ?? null,
            bannerUrl: patch.bannerUrl ?? null
        };
        const res = await this.request<{ user: QeroUser }>('/users/me', {
            method: 'PATCH',
            body
        });
        this.user = res.user;
        this.notify('Qero profil uložen.', 'success');
        return res.user;
    }

    async deleteAvatar(): Promise<void> {
        const res = await this.request<{ user: QeroUser }>('/users/me/avatar', { method: 'DELETE' });
        this.user = res.user;
        this.notify('Profilový obrázek odstraněn.', 'info');
    }

    async deleteBanner(): Promise<void> {
        const res = await this.request<{ user: QeroUser }>('/users/me/banner', { method: 'DELETE' });
        this.user = res.user;
        this.notify('Banner odstraněn.', 'info');
    }

    async regenerateFriendCode(): Promise<string | null> {
        const res = await this.request<{ friendCode: string }>('/users/me/friend-code', {
            method: 'POST'
        });
        if (this.user && res?.friendCode) {
            this.user = { ...this.user, friendCode: res.friendCode };
        }
        this.notify('Vygenerován nový friend kód.', 'success');
        return res?.friendCode || null;
    }

    async changePassword(oldPassword: string, newPassword: string): Promise<boolean> {
        const res = await this.request<{ message?: string; token: string }>('/users/me/change-password', {
            method: 'POST',
            body: { oldPassword, newPassword }
        });
        if (res?.token) {
            this.saveToken(res.token);
            if (this.canSyncWithStudentAccount() && hasJwtSessionId(res.token)) {
                void this.pushSessionToStudentAccount(res.token, this.user);
            }
            this.reconnectWs();
        }
        this.notify(res?.message || 'Heslo změněno.', 'success');
        return true;
    }

    notifyTyping(chatId: string) {
        if (!this.stompClient?.connected) return;
        const now = Date.now();
        const last = this.lastSentTypingAt.get(chatId) || 0;
        if (!this.activeTypingChats.has(chatId) || now - last >= 2800) {
            this.sendTypingFrame(chatId, true);
            this.lastSentTypingAt.set(chatId, now);
            this.activeTypingChats.add(chatId);
        }

        const prevTimer = this.stopTypingTimers.get(chatId);
        if (prevTimer) clearTimeout(prevTimer);
        this.stopTypingTimers.set(
            chatId,
            setTimeout(() => {
                this.stopTypingImmediately(chatId);
            }, 2000)
        );
    }

    private stopTypingImmediately(chatId: string) {
        const timer = this.stopTypingTimers.get(chatId);
        if (timer) {
            clearTimeout(timer);
            this.stopTypingTimers.delete(chatId);
        }
        if (this.activeTypingChats.has(chatId)) {
            this.activeTypingChats.delete(chatId);
            this.sendTypingFrame(chatId, false);
        }
        this.lastSentTypingAt.delete(chatId);
    }

    private sendTypingFrame(chatId: string, isTyping: boolean) {
        if (!this.stompClient?.connected) return;
        try {
            this.stompClient.publish({
                destination: `/app/chat/${chatId}/typing`,
                body: JSON.stringify(isTyping)
            });
        } catch {}
    }

    connectWs() {
        if (typeof window === 'undefined' || !this.token || !this.checkOnline()) return;
        if (this.stompClient?.active) return;

        this.wsState = 'connecting';
        this.wsError = '';

        const client = new Client({
            brokerURL: this.wsUrl,
            connectHeaders: {
                Authorization: `Bearer ${this.token}`
            },
            beforeConnect: async () => {
                if (!this.token || !this.checkOnline()) {
                    this.disconnectWs();
                    return;
                }
                const expMs = getJwtExpMs(this.token);
                if (expMs && expMs - Date.now() <= 60_000) {
                    await this.refreshToken(this.token);
                }
                if (this.token) {
                    client.connectHeaders = {
                        Authorization: `Bearer ${this.token}`
                    };
                }
            },
            reconnectDelay: 5000,
            heartbeatIncoming: 4000,
            heartbeatOutgoing: 4000
        });

        client.onConnect = () => {
            this.wsState = 'connected';
            this.wsError = '';
            this.subscribePersonalQueues(client);
            this.syncChatSubscriptions();
            void this.refreshAll().then(() => {
                if (this.activeChatId) {
                    void this.openChat(this.activeChatId);
                }
            });
        };

        client.onStompError = (frame) => {
            const msg = frame.headers?.message || 'WebSocket STOMP chyba.';
            this.wsError = msg;
            if (/401|unauth|token/i.test(msg)) {
                void this.refreshToken(this.token).then((next) => {
                    if (next) this.reconnectWs();
                });
            }
        };

        client.onWebSocketError = () => {
            if (this.wsState === 'connected') {
                this.wsState = 'reconnecting';
            }
        };

        client.onWebSocketClose = () => {
            this.personalSubs = [];
            this.chatSubs.clear();
            if (!this.checkOnline()) {
                this.disconnectWs();
                return;
            }
            if (this.token) {
                this.wsState = 'reconnecting';
            } else {
                this.wsState = 'disconnected';
            }
        };

        this.stompClient = client;
        client.activate();
    }

    reconnectWs() {
        this.disconnectWs();
        this.connectWs();
    }

    disconnectWs() {
        for (const sub of this.personalSubs) {
            try { sub.unsubscribe(); } catch {}
        }
        this.personalSubs = [];
        for (const sub of this.chatSubs.values()) {
            try { sub.unsubscribe(); } catch {}
        }
        this.chatSubs.clear();

        if (this.stompClient) {
            const client = this.stompClient;
            this.stompClient = null;
            void client.deactivate();
        }
        this.wsState = 'disconnected';
    }

    private clearTypingState() {
        for (const t of this.typingResetTimers.values()) clearTimeout(t);
        this.typingResetTimers.clear();
        for (const t of this.stopTypingTimers.values()) clearTimeout(t);
        this.stopTypingTimers.clear();
        this.activeTypingChats.clear();
        this.lastSentTypingAt.clear();
        this.typingUsersByChat = {};
    }

    private subscribePersonalQueues(client: Client) {
        for (const sub of this.personalSubs) {
            try { sub.unsubscribe(); } catch {}
        }
        this.personalSubs = [
            client.subscribe('/user/queue/presence', (m) => this.handlePresenceMessage(m)),
            client.subscribe('/user/queue/chats', (m) => this.handleChatsQueueMessage(m)),
            client.subscribe('/user/queue/friend_request', (m) => this.handleFriendRequestMessage(m)),
            client.subscribe('/user/queue/request_responded', (m) => this.handleRequestRespondedMessage(m)),
            client.subscribe('/user/queue/friend_removed', (m) => this.handleFriendRemovedMessage(m)),
            client.subscribe('/user/queue/blocked', () => void this.fetchFriends()),
            client.subscribe('/user/queue/unblocked', () => void this.fetchFriends())
        ];
    }

    private syncChatSubscriptions() {
        const client = this.stompClient;
        if (!client?.connected) return;

        const desiredIds = new Set(this.chats.map((c) => c.id));
        for (const [chatId, sub] of this.chatSubs.entries()) {
            if (!desiredIds.has(chatId)) {
                try { sub.unsubscribe(); } catch {}
                this.chatSubs.delete(chatId);
            }
        }
        for (const chat of this.chats) {
            if (!this.chatSubs.has(chat.id)) {
                const sub = client.subscribe(`/topic/chat/${chat.id}`, (frame) => {
                    this.handleChatTopicMessage(chat.id, frame);
                });
                this.chatSubs.set(chat.id, sub);
            }
        }
    }

    private parseFrame(frame: IMessage): any {
        try {
            return JSON.parse(frame.body);
        } catch {
            return null;
        }
    }

    private handleChatTopicMessage(topicChatId: string, frame: IMessage) {
        const ev = this.parseFrame(frame);
        if (!ev || !ev.type) return;
        const chatId = ev.chatId || topicChatId;

        if (ev.type === 'message' && ev.message) {
            const msg: QeroMessage = ev.message;
            const list = this.messagesByChat[chatId] || [];
            const alreadyExists = list.some((m) => m.id === msg.id);
            if (!alreadyExists && (this.activeChatId === chatId || this.messagesByChat[chatId])) {
                this.upsertMessage(chatId, msg);
            }
            this.setRemoteTyping(chatId, msg.authorId, false);

            if (this.activeChatId === chatId) {
                if (msg.authorId !== this.user?.id) {
                    void this.markChatRead(chatId);
                }
            } else if (!alreadyExists && msg.authorId !== this.user?.id) {
                this.chats = this.chats.map((c) =>
                    c.id === chatId ? { ...c, unread: (Number(c.unread) || 0) + 1 } : c
                );
            }
            return;
        }

        if (ev.type === 'message_edited' && ev.messageId) {
            this.applyMessageEdited(chatId, ev.messageId, ev.text ?? '');
            return;
        }

        if (ev.type === 'message_deleted' && ev.messageId) {
            this.applyMessageDeleted(chatId, ev.messageId);
            return;
        }

        if (ev.type === 'typing' && ev.userId) {
            if (ev.userId === this.user?.id) return;
            this.setRemoteTyping(chatId, ev.userId, Boolean(ev.typing));
        }
    }

    private setRemoteTyping(chatId: string, userId: string, isTyping: boolean) {
        const key = `${chatId}:${userId}`;
        const prevTimer = this.typingResetTimers.get(key);
        if (prevTimer) {
            clearTimeout(prevTimer);
            this.typingResetTimers.delete(key);
        }

        const current = this.typingUsersByChat[chatId] || [];
        if (isTyping) {
            if (!current.includes(userId)) {
                this.typingUsersByChat = {
                    ...this.typingUsersByChat,
                    [chatId]: [...current, userId]
                };
            }
            this.typingResetTimers.set(
                key,
                setTimeout(() => this.setRemoteTyping(chatId, userId, false), 5000)
            );
        } else if (current.includes(userId)) {
            this.typingUsersByChat = {
                ...this.typingUsersByChat,
                [chatId]: current.filter((id) => id !== userId)
            };
        }
    }

    private handlePresenceMessage(frame: IMessage) {
        const ev = this.parseFrame(frame);
        const u: QeroUser | undefined = ev?.user;
        if (!u) return;

        if (this.user && u.id === this.user.id) {
            this.user = { ...this.user, ...u };
            return;
        }
        this.contacts = this.contacts.map((c) =>
            c.userId === u.id
                ? {
                      ...c,
                      name: u.deleted ? 'Smazaný uživatel' : u.name,
                      avatarUrl: u.deleted ? null : u.avatarUrl,
                      bannerUrl: u.deleted ? null : u.bannerUrl,
                      badges: u.badges,
                      status: u.status,
                      statusText: u.statusText,
                      deleted: u.deleted
                  }
                : c
        );
    }

    private handleChatsQueueMessage(frame: IMessage) {
        const ev = this.parseFrame(frame);
        if (!ev?.type) return;

        if (ev.type === 'chat_created' && ev.chat) {
            const nextChat: QeroChat = ev.chat;
            if (!this.chats.some((c) => c.id === nextChat.id)) {
                this.chats = [...this.chats, nextChat];
                this.syncChatSubscriptions();
            }
        } else if (ev.type === 'chat_updated' && ev.chat) {
            const updated: QeroChat = ev.chat;
            this.chats = this.chats.map((c) => (c.id === updated.id ? { ...c, ...updated } : c));
        } else if (ev.type === 'chat_deleted' && ev.chatId) {
            this.chats = this.chats.filter((c) => c.id !== ev.chatId);
            if (this.activeChatId === ev.chatId) {
                this.activeChatId = null;
                this.notify('Tento chat byl smazán.', 'info');
            }
            this.syncChatSubscriptions();
        }
    }

    private handleFriendRequestMessage(frame: IMessage) {
        const ev = this.parseFrame(frame);
        if (ev?.type === 'friend_request' && ev.request) {
            const req: QeroFriendRequest = ev.request;
            this.incomingRequests = [req, ...this.incomingRequests.filter((r) => r.id !== req.id)];
            this.notify(`Nová žádost o přátelství od ${req.name}`, 'info');
        }
    }

    private handleRequestRespondedMessage(frame: IMessage) {
        const ev = this.parseFrame(frame);
        if (!ev?.type) return;
        if (ev.type === 'request_responded') {
            if (ev.requestId !== undefined) {
                this.outgoingRequests = this.outgoingRequests.filter((r) => r.id !== ev.requestId);
            }
            if (ev.accepted) {
                void Promise.all([this.fetchFriends(), this.fetchChats()]);
                this.notify('Žádost o přátelství byla přijata!', 'success');
            }
        } else if (ev.type === 'friend_added') {
            void Promise.all([this.fetchFriends(), this.fetchChats()]);
            if (ev.friendName) this.notify(`${ev.friendName} je nyní tvůj přítel!`, 'success');
        }
    }

    private handleFriendRemovedMessage(frame: IMessage) {
        const ev = this.parseFrame(frame);
        if (ev?.type === 'friend_removed' && ev.userId) {
            this.contacts = this.contacts.map((c) =>
                c.userId === ev.userId ? { ...c, removedMe: true, status: 'OFFLINE', statusText: null } : c
            );
            void this.fetchFriends();
        }
    }

    private mergeDedupeMessages(a: QeroMessage[], b: QeroMessage[]): QeroMessage[] {
        const byId = new Map<string, QeroMessage>();
        for (const m of [...a, ...b]) {
            if (!m?.id) continue;
            byId.set(m.id, m);
        }
        const out = Array.from(byId.values());
        out.sort((x, y) => {
            const tx = parseQeroTimestampMs(x.createdAt);
            const ty = parseQeroTimestampMs(y.createdAt);
            if (tx !== ty) return tx - ty;
            return String(x.createdAt || '').localeCompare(String(y.createdAt || ''));
        });
        return out;
    }

    private upsertMessage(chatId: string, msg: QeroMessage) {
        const list = this.messagesByChat[chatId] || [];
        const next = this.mergeDedupeMessages(list, [msg]);
        this.messagesByChat = { ...this.messagesByChat, [chatId]: next };
    }

    private applyMessageEdited(chatId: string, messageId: string, text: string) {
        const list = this.messagesByChat[chatId];
        if (!list) return;
        const snippet = text.length > 200 ? text.slice(0, 200) : text;
        this.messagesByChat = {
            ...this.messagesByChat,
            [chatId]: list.map((m) => {
                let updated = m;
                if (m.id === messageId) {
                    updated = { ...updated, text, edited: true };
                }
                if (updated.replyTo && updated.replyTo.id === messageId) {
                    updated = {
                        ...updated,
                        replyTo: { ...updated.replyTo, text: snippet, edited: true }
                    };
                }
                return updated;
            })
        };
    }

    private applyMessageDeleted(chatId: string, messageId: string) {
        const list = this.messagesByChat[chatId];
        if (!list) return;
        this.messagesByChat = {
            ...this.messagesByChat,
            [chatId]: list
                .filter((m) => m.id !== messageId)
                .map((m) =>
                    m.replyTo && m.replyTo.id === messageId
                        ? {
                              ...m,
                              replyTo: {
                                  id: m.replyTo.id,
                                  authorId: null,
                                  text: null,
                                  edited: false,
                                  deleted: true
                              }
                          }
                        : m
                )
        };
    }
}

export const qero = new QeroStore();
