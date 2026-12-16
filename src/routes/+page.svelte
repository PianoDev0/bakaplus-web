<script lang="ts">
    import { onMount } from 'svelte';
    import { app, API_BASE } from '$lib/store.svelte';
    import { slide, fade } from 'svelte/transition';
    import { goto } from '$app/navigation';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import {
        MODAL_BACKDROP_CLASS,
        modalSheetClass,
        modalHandleClass,
        modalCloseBtnClass
    } from '$lib/modalStyles';

    let initialLightMode = false;
    let initialAmoledMode = true;
    let hasStoredToken = false;

    if (typeof window !== 'undefined') {
        try {
            const savedLight = localStorage.getItem('lightMode');
            initialLightMode = savedLight !== null
                ? savedLight === 'true'
                : window.matchMedia('(prefers-color-scheme: light)').matches;
            const savedAmoled = localStorage.getItem('amoledMode');
            const isAmoled = savedAmoled !== null ? savedAmoled === 'true' : true;
            initialAmoledMode = isAmoled;
            document.documentElement.classList.toggle('light-mode', initialLightMode);
            document.documentElement.classList.toggle('amoled-mode', !initialLightMode && isAmoled);
            document.documentElement.classList.toggle('ips-mode', !initialLightMode && !isAmoled);
            document.documentElement.style.backgroundColor = initialLightMode ? '#f4f4f5' : (isAmoled ? '#000000' : '#141414');
            document.body.classList.toggle('light-mode', initialLightMode);
            document.body.classList.toggle('amoled-mode', !initialLightMode && isAmoled);
            document.body.classList.toggle('ips-mode', !initialLightMode && !isAmoled);
            hasStoredToken = Boolean(localStorage.getItem('studentPlusToken') || sessionStorage.getItem('studentPlusGuestToken'));
        } catch (e) {}
    }

    let mode = $state<'login' | 'register' | 'forgot' | 'onetime'>('login');
    let guestProvider = $state<'bakalari' | 'edupage'>('bakalari');
    let guestBaseUrl = $state('');
    let guestSchoolSearch = $state('');
    let guestEdupageSubdomain = $state('');
    let showGuestEdupageSubdomain = $state(false);
    let guestEduChoices = $state<Array<{ name: string; portalUrl?: string; className?: string; typ?: string; edupage: string; userid: string }>>([]);
    let guestSchools = $state<Array<{ Name: string; City?: string; Url: string }>>([]);
    let guestSchoolsLoading = $state(false);
    let identifier = $state('');
    let displayName = $state('');
    let username = $state('');
    let email = $state('');
    let password = $state('');
    let confirmPassword = $state('');
    let forgotStep = $state<'request' | 'confirm'>('request');
    let forgotCode = $state('');
    let forgotInfo = $state('');
    let forgotDevCode = $state('');
    let showPassword = $state(false);
    let isLoading = $state(false);
    let isCheckingSession = $state(hasStoredToken);
    let error = $state('');
    let lightMode = $state(initialLightMode);
    let amoledMode = $state(initialAmoledMode);
    let showPrivacyInfo = $state(false);
    let addCentralMode = $state(false);
    let nextPath = $state('');
    let switchingId = $state<string | null>(null);
    let isNativeApp = $state(false);

    let migrationMode = $state(false);
    let legacyCandidates = $state<Array<{
        id: string;
        baseUrl: string;
        username: string;
        name: string;
        provider: string;
        appToken?: string;
        canAutoMigrate: boolean;
        needsSchoolPassword: boolean;
        hasStrava: boolean;
    }>>([]);
    let selectedLegacyIndex = $state(0);
    let migrationAuthMode = $state<'register' | 'login'>('register');
    let schoolPassword = $state('');
    let migrationEduChoices = $state<Array<{ name: string; portalUrl?: string; className?: string; typ?: string; subdomain: string; userid: string }>>([]);
    let migrationSelectedSubdomain = $state('');
    let migrationSelectedUserId = $state('');

    const selectedLegacy = $derived(legacyCandidates[selectedLegacyIndex] || null);

    function removeDiacriticsRoot(str: string): string {
        return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    const filteredGuestSchools = $derived.by(() => {
        if (guestSchoolSearch.length <= 2 || guestBaseUrl) return [];
        const norm = removeDiacriticsRoot(guestSchoolSearch.toLowerCase());
        const keywords = norm.split(/\s+/).filter(Boolean);
        if (keywords.length === 0) return [];
        return guestSchools.filter((s) => {
            const base = removeDiacriticsRoot(`${s.Name || ''} ${s.City || ''}`.toLowerCase());
            return keywords.every((kw) => base.includes(kw));
        }).slice(0, 12);
    });

    async function ensureGuestSchoolsLoaded() {
        if (guestSchools.length > 0 || guestSchoolsLoading) return;
        guestSchoolsLoading = true;
        try {
            const r = await fetch(`${API_BASE}/api/schools`);
            if (!r.ok) return;
            const data = await r.json();
            const unique = new Map();
            for (const s of (Array.isArray(data) ? data : [])) {
                if (!s.Url) continue;
                const clean = String(s.Url).replace(/\/+$/, '').toLowerCase();
                if (!unique.has(clean)) unique.set(clean, { ...s, Url: clean });
            }
            guestSchools = Array.from(unique.values());
        } catch {} finally {
            guestSchoolsLoading = false;
        }
    }

    function suggestUsername(raw: string): string {
        const cleaned = String(raw || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9._-]+/g, '')
            .replace(/^[._-]+|[._-]+$/g, '');
        if (cleaned.length >= 3) return cleaned.slice(0, 32);
        return cleaned ? `${cleaned}123`.slice(0, 32) : '';
    }

    function selectLegacyCandidate(idx: number) {
        selectedLegacyIndex = idx;
        error = '';
        schoolPassword = '';
        migrationEduChoices = [];
        migrationSelectedSubdomain = '';
        migrationSelectedUserId = '';
        const item = legacyCandidates[idx];
        if (item && migrationAuthMode === 'register') {
            if (!displayName) displayName = item.name || item.username || '';
            if (!username) username = suggestUsername(item.username || item.name || '');
        }
    }

    function collectLocalLegacyAccounts(): Array<{ id?: string; baseUrl?: string; username?: string; name?: string; provider?: string; appToken?: string }> {
        if (typeof window === 'undefined') return [];
        const collected: any[] = [];
        const seen = new Set<string>();
        const pushUnique = (entry: any) => {
            if (!entry || typeof entry !== 'object') return;
            const idStr = String(entry.id || '').trim();
            if (idStr.includes('::')) return;
            const u = String(entry.username || '').trim().toLowerCase();
            const b = String(entry.baseUrl || '').trim().toLowerCase();
            const key = (idStr || `${b}_${u}`).toLowerCase();
            if (!key || (!u && !idStr) || seen.has(key)) return;
            seen.add(key);
            collected.push(entry);
        };

        try {
            const pending = JSON.parse(localStorage.getItem('legacyPendingAccounts') || '[]');
            if (Array.isArray(pending)) pending.forEach(pushUnique);
        } catch {}
        try {
            const accs = JSON.parse(localStorage.getItem('bakaAccounts') || '[]');
            if (Array.isArray(accs)) {
                accs.filter((a: any) => a && !String(a.id || '').includes('::')).forEach(pushUnique);
            }
        } catch {}

        const legacyAppTok = localStorage.getItem('appToken') || '';
        const legacyBase = localStorage.getItem('baseUrl') || '';
        const legacyUser = localStorage.getItem('savedUsername') || '';
        const legacyName = localStorage.getItem('savedName') || '';
        if (legacyUser && (legacyBase || legacyAppTok)) {
            pushUnique({
                id: legacyBase ? `${legacyBase.replace(/\/+$/, '').toLowerCase()}_${legacyUser.toLowerCase()}` : '',
                baseUrl: legacyBase,
                username: legacyUser,
                name: legacyName || legacyUser,
                provider: legacyBase.includes('edupage.org') ? 'edupage' : 'bakalari',
                appToken: legacyAppTok
            });
        }
        return collected;
    }

    function dismissLegacyMigration() {
        migrationMode = false;
        error = '';
        legacyCandidates = [];
        if (typeof window === 'undefined') return;
        try {
            localStorage.setItem('legacyMigrationDismissed', '1');
            sessionStorage.setItem('legacyMigrationDismissed', '1');
            localStorage.removeItem('legacyPendingAccounts');
            localStorage.removeItem('appToken');
            localStorage.removeItem('baseUrl');
            localStorage.removeItem('savedUsername');
            localStorage.removeItem('savedName');
            const rawAccs = localStorage.getItem('bakaAccounts');
            if (rawAccs) {
                const parsed = JSON.parse(rawAccs);
                if (Array.isArray(parsed)) {
                    const kept = parsed.filter((a: any) => a && String(a.id || '').includes('::'));
                    if (kept.length > 0) {
                        localStorage.setItem('bakaAccounts', JSON.stringify(kept));
                    } else {
                        localStorage.removeItem('bakaAccounts');
                    }
                } else {
                    localStorage.removeItem('bakaAccounts');
                }
            }
        } catch {}
    }

    function resolvePostAuthTarget(): string {
        return nextPath || '/dashboard';
    }

    onMount(async () => {
        isNativeApp =
            Boolean((window as any).AndroidApp) ||
            /(?:BakaPlus|StudentPlus)\/[0-9]+/i.test(navigator.userAgent || '');
        (window as any).registerFcmToken = (fcmToken: string) => {
            if (fcmToken) localStorage.setItem('fcmToken', fcmToken);
        };
        app.loadCentralAccounts();
        const params = new URLSearchParams(window.location.search);
        addCentralMode = params.get('addcentral') === 'true';
        const rawMode = params.get('mode') || '';
        if (rawMode === 'register' || rawMode === 'onetime') {
            mode = rawMode;
            if (rawMode === 'onetime') void ensureGuestSchoolsLoaded();
        }
        const rawNext = params.get('next') || '';
        nextPath = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

        const wasLoggedOut = sessionStorage.getItem('studentPlusLoggedOut') === '1';
        const existingToken = !addCentralMode && !wasLoggedOut
            ? (app.getSessionToken() || sessionStorage.getItem('studentPlusGuestToken') || localStorage.getItem('studentPlusToken'))
            : null;
        if (existingToken) {
            if (sessionStorage.getItem('studentPlusSessionActive') === '1') {
                goto(resolvePostAuthTarget(), { replaceState: true });
                return;
            }
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
            try {
                const res = await fetch(`${API_BASE}/api/auth/me`, {
                    headers: { 'Authorization': `Bearer ${existingToken}` },
                    cache: 'no-store',
                    ...(ctrl ? { signal: ctrl.signal } : {})
                });
                if (timer) clearTimeout(timer);
                if (res.status === 401) {
                    sessionStorage.setItem('studentPlusLoggedOut', '1');
                    sessionStorage.removeItem('studentPlusGuestToken');
                    sessionStorage.removeItem('studentPlusSessionActive');
                    if (localStorage.getItem('studentPlusToken') === existingToken) {
                        localStorage.removeItem('studentPlusToken');
                    }
                    try {
                        const raw = JSON.parse(localStorage.getItem('studentPlusAccounts') || '[]');
                        if (Array.isArray(raw)) {
                            const kept = raw.filter((a: any) => a && a.token !== existingToken);
                            localStorage.setItem('studentPlusAccounts', JSON.stringify(kept));
                            const curPrimary = localStorage.getItem('primaryCentralUserId') || '';
                            if (curPrimary && !kept.some((a: any) => a.userId === curPrimary)) {
                                localStorage.removeItem('primaryCentralUserId');
                            }
                        }
                    } catch {}
                    app.sessionToken = '';
                    app.loadCentralAccounts();
                    error = 'Platnost přihlášení vypršela, přihlas se prosím znovu.';
                } else {
                    if (res.ok) {
                        sessionStorage.setItem('studentPlusSessionActive', '1');
                    }
                    goto(resolvePostAuthTarget(), { replaceState: true });
                    return;
                }
            } catch {
                if (timer) clearTimeout(timer);
                goto(resolvePostAuthTarget(), { replaceState: true });
                return;
            }
        }

        if (typeof window !== 'undefined' && (window as any).AndroidApp?.onAppReady) {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    (window as any).AndroidApp?.onAppReady?.();
                });
            });
        }

        const localLegacy = collectLocalLegacyAccounts();
        const legacyDismissed =
            localStorage.getItem('legacyMigrationDismissed') === '1' ||
            sessionStorage.getItem('legacyMigrationDismissed') === '1';
        const shouldCheckLegacy =
            !addCentralMode &&
            !legacyDismissed &&
            app.centralAccounts.length === 0 &&
            !existingToken &&
            localLegacy.length > 0;
        if (shouldCheckLegacy) {
            try {
                const res = await fetch(`${API_BASE}/api/auth/legacy/check`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ accounts: localLegacy })
                });
                if (res.ok) {
                    const data = await res.json();
                    const serverAccounts = Array.isArray(data.accounts) ? data.accounts : [];
                    if (serverAccounts.length > 0) {
                        legacyCandidates = serverAccounts.map((srv: any) => {
                            const localMatch = localLegacy.find((l: any) =>
                                (l.id && srv.id && String(l.id).toLowerCase() === String(srv.id).toLowerCase()) ||
                                (l.username && srv.username && String(l.username).toLowerCase() === String(srv.username).toLowerCase())
                            );
                            return {
                                ...srv,
                                appToken: localMatch?.appToken || localStorage.getItem('appToken') || ''
                            };
                        });
                        migrationMode = true;
                        selectLegacyCandidate(0);
                    }
                }
            } catch {}
        }

        isCheckingSession = false;
    });

    async function handleLegacyMigrate() {
        if (isLoading || !selectedLegacy) return;
        error = '';

        if (selectedLegacy.needsSchoolPassword && !schoolPassword) {
            error = `Zadej prosím školní heslo pro @${selectedLegacy.username}.`;
            return;
        }

        if (migrationAuthMode === 'login') {
            if (!identifier.trim() || !password) {
                error = 'Vyplň e-mail / uživatelské jméno a heslo účtu Student+.';
                return;
            }
        } else {
            if (!username.trim() || !email.trim() || !password) {
                error = 'Vyplň uživatelské jméno, e-mail a heslo pro nový účet Student+.';
                return;
            }
            if (password.length < 6) {
                error = 'Heslo musí mít alespoň 6 znaků.';
                return;
            }
            if (password !== confirmPassword) {
                error = 'Hesla se neshodují.';
                return;
            }
        }

        isLoading = true;
        try {
            const res = await fetch(`${API_BASE}/api/auth/legacy/migrate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    authMode: migrationAuthMode,
                    legacyAccountId: selectedLegacy.id,
                    legacyAppToken: selectedLegacy.appToken || '',
                    baseUrl: selectedLegacy.baseUrl,
                    schoolUsername: selectedLegacy.username,
                    schoolPassword: schoolPassword || undefined,
                    provider: selectedLegacy.provider,
                    selectedSubdomain: migrationSelectedSubdomain || undefined,
                    selectedUserId: migrationSelectedUserId || undefined,
                    ...(migrationAuthMode === 'login'
                        ? { identifier: identifier.trim(), password }
                        : {
                              displayName: displayName.trim() || selectedLegacy.name || username.trim(),
                              username: username.trim(),
                              email: email.trim(),
                              password
                          })
                })
            });
            const data = await res.json().catch(() => ({}));

            if (data.needAccountPick && Array.isArray(data.choices) && data.choices.length > 0) {
                migrationEduChoices = data.choices;
                error = 'Vyber prosím ze seznamu profil žáka / účtu EduPage a pokračuj znovu.';
                isLoading = false;
                return;
            }

            if (!res.ok) {
                error = data.error || 'Přenos účtu se nezdařil.';
                isLoading = false;
                return;
            }

            const remaining = legacyCandidates.filter((_, idx) => idx !== selectedLegacyIndex);
            if (typeof window !== 'undefined') {
                if (remaining.length > 0) {
                    localStorage.setItem('legacyPendingAccounts', JSON.stringify(remaining));
                } else {
                    dismissLegacyMigration();
                }
            }

            app.applyCentralPayload(data, data.sessionToken);
            app.addToast(
                data.migratedStrava
                    ? 'Školní účet i Strava.cz úspěšně převedeny do Student+!'
                    : 'Školní účet úspěšně převeden do Student+!',
                'success'
            );
            goto(resolvePostAuthTarget(), { replaceState: true });
        } catch {
            error = 'Server neodpovídá, zkontrolujte připojení.';
            isLoading = false;
        }
    }

    async function handleQuickPickCentral(cAcc: any) {
        if (!cAcc?.token || switchingId) return;
        switchingId = cAcc.userId;
        error = '';
        try {
            const res = await fetch(`${API_BASE}/api/auth/me`, {
                headers: { 'Authorization': `Bearer ${cAcc.token}` },
                cache: 'no-store'
            });
            if (!res.ok) {
                app.removeCentralAccount(cAcc.userId);
                error = `Platnost relace pro @${cAcc.username} vypršela, přihlaste se prosím heslem.`;
                identifier = cAcc.username || cAcc.email || '';
                switchingId = null;
                return;
            }
            const payload = await res.json();
            dismissLegacyMigration();
            app.applyCentralPayload(payload, cAcc.token);
            goto(resolvePostAuthTarget(), { replaceState: true });
        } catch {
            error = 'Server neodpovídá, zkontrolujte připojení.';
            switchingId = null;
        }
    }

    function switchMode(next: 'login' | 'register' | 'forgot' | 'onetime') {
        if (mode === next) return;
        mode = next;
        error = '';
        if (next === 'onetime') {
            guestEduChoices = [];
            showGuestEdupageSubdomain = false;
            guestEdupageSubdomain = '';
            void ensureGuestSchoolsLoaded();
        }
        if (next === 'forgot') {
            forgotStep = 'request';
            forgotCode = '';
            forgotInfo = '';
            forgotDevCode = '';
            password = '';
            confirmPassword = '';
        }
    }

    async function handleForgotSubmit() {
        if (isLoading) return;
        error = '';

        if (forgotStep === 'request') {
            if (!identifier.trim()) {
                error = 'Zadej svůj e-mail nebo uživatelské jméno.';
                return;
            }
            isLoading = true;
            try {
                const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: identifier.trim() })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    error = data.error || 'Nepodařilo se odeslat pokyny pro obnovení hesla.';
                    return;
                }
                forgotInfo = data.message || 'Pokud účet existuje, poslali jsme na e-mail pokyny pro obnovení hesla.';
                forgotDevCode = data.devCode ? String(data.devCode) : '';
                forgotStep = 'confirm';
            } catch {
                error = 'Server neodpovídá, zkontrolujte připojení.';
            } finally {
                isLoading = false;
            }
            return;
        }

        const code = forgotCode.trim();
        if (!/^\d{6}$/.test(code)) {
            error = 'Zadej 6místný kód z e-mailu.';
            return;
        }
        if (password.length < 6) {
            error = 'Nové heslo musí mít alespoň 6 znaků.';
            return;
        }
        if (password !== confirmPassword) {
            error = 'Hesla se neshodují.';
            return;
        }

        isLoading = true;
        try {
            const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier: identifier.trim(),
                    code,
                    newPassword: password
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                error = data.error || 'Obnovení hesla se nezdařilo.';
                return;
            }
            app.addToast('Heslo bylo úspěšně změněno. Přihlas se novým heslem.', 'success');
            password = '';
            confirmPassword = '';
            forgotCode = '';
            forgotInfo = '';
            forgotDevCode = '';
            mode = 'login';
        } catch {
            error = 'Server neodpovídá, zkontrolujte připojení.';
        } finally {
            isLoading = false;
        }
    }

    async function handleOnetimeSubmit(overrideOpts?: { selectedSubdomain?: string; selectedUserId?: string }) {
        if (isLoading) return;
        error = '';
        const cleanUser = identifier.trim();
        const typedUrl = /^https?:\/\//i.test(guestSchoolSearch.trim()) ? guestSchoolSearch.trim().replace(/\/+$/, '') : '';
        const finalBase = guestBaseUrl || typedUrl;

        if (guestProvider === 'bakalari' && !finalBase) {
            error = 'Vyber školu ze seznamu nebo zadej URL Bakalářů.';
            return;
        }
        if (!cleanUser || !password) {
            error = 'Vyplň přihlašovací jméno i heslo.';
            return;
        }

        isLoading = true;
        try {
            const res = await fetch(`${API_BASE}/api/auth/onetime`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    provider: guestProvider,
                    baseUrl: guestProvider === 'bakalari'
                        ? finalBase
                        : (showGuestEdupageSubdomain && guestEdupageSubdomain.trim()
                            ? `https://${guestEdupageSubdomain.trim().replace(/^https?:\/\//i, '').replace(/\.edupage\.org.*$/i, '')}.edupage.org`
                            : ''),
                    username: cleanUser,
                    password,
                    selectedSubdomain: overrideOpts?.selectedSubdomain,
                    selectedUserId: overrideOpts?.selectedUserId
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.needAccountPick && Array.isArray(data.choices)) {
                guestEduChoices = data.choices;
                return;
            }
            if (!res.ok) {
                if (guestProvider === 'edupage' && data?.code === 'NEED_EDUPAGE_SUBDOMAIN') {
                    showGuestEdupageSubdomain = true;
                }
                error = data.error || data.message || 'Jednorázové přihlášení se nezdařilo.';
                return;
            }
            guestEduChoices = [];
            showGuestEdupageSubdomain = false;
            app.applyCentralPayload(data, data.sessionToken);
            goto(resolvePostAuthTarget(), { replaceState: true });
        } catch {
            error = 'Server neodpovídá, zkontrolujte připojení.';
        } finally {
            isLoading = false;
        }
    }

    async function handleSubmit() {
        if (mode === 'forgot') {
            await handleForgotSubmit();
            return;
        }
        if (mode === 'onetime') {
            await handleOnetimeSubmit();
            return;
        }
        if (isLoading) return;
        error = '';

        if (mode === 'login') {
            if (!identifier.trim() || !password) {
                error = 'Vyplň e-mail / uživatelské jméno a heslo.';
                return;
            }
            isLoading = true;
            try {
                const res = await fetch(`${API_BASE}/api/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        identifier: identifier.trim(),
                        password
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    error = data.error || 'Neplatné přihlašovací údaje.';
                    isLoading = false;
                    return;
                }
                dismissLegacyMigration();
                app.applyCentralPayload(data, data.sessionToken);
                goto(resolvePostAuthTarget(), { replaceState: true });
            } catch {
                error = 'Server neodpovídá, zkontrolujte připojení.';
                isLoading = false;
            }
        } else {
            if (!username.trim() || !email.trim() || !password) {
                error = 'Vyplň uživatelské jméno, e-mail a heslo.';
                return;
            }
            if (password.length < 6) {
                error = 'Heslo musí mít alespoň 6 znaků.';
                return;
            }
            if (password !== confirmPassword) {
                error = 'Hesla se neshodují.';
                return;
            }
            isLoading = true;
            try {
                const res = await fetch(`${API_BASE}/api/auth/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        displayName: displayName.trim() || username.trim(),
                        username: username.trim(),
                        email: email.trim(),
                        password
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    error = data.error || 'Registrace se nezdařila.';
                    isLoading = false;
                    return;
                }
                dismissLegacyMigration();
                app.applyCentralPayload(data, data.sessionToken);
                if (!nextPath) {
                    app.addToast('Vítej v Student+! Připoj si první služby.', 'success');
                }
                goto(resolvePostAuthTarget(), { replaceState: true });
            } catch {
                error = 'Server neodpovídá, zkontrolujte připojení.';
                isLoading = false;
            }
        }
    }
</script>

{#if !isCheckingSession}
<div class="flex flex-col items-center justify-center min-h-[100dvh] bg-[var(--app-bg)] text-[var(--app-text)] p-5 sm:p-6 font-sans relative overflow-hidden">
    <div class="w-full max-w-sm space-y-5 relative z-10">
        <header class="text-center mb-5 flex flex-col items-center">
            <h1 class="flex items-center gap-2">
                <span class="text-3xl sm:text-4xl font-black tracking-tight {lightMode ? 'text-zinc-900' : 'text-white'}">Student</span>
                <span class="flex items-center justify-center px-3 py-1 rounded-lg text-sm sm:text-base font-black leading-none bg-red-500 text-white shadow-md shadow-red-500/25">
                    PLUS
                </span>
            </h1>
            <div class="mt-2.5 flex flex-col items-center gap-1">
                <span class="text-[11px] font-bold px-2.5 py-1 rounded-full {lightMode ? 'bg-indigo-500/10 text-indigo-600 ring-indigo-500/20' : 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/25'} ring-1 ring-inset">
                    Centrální účet Student+
                </span>
                {#if mode === 'login' || mode === 'register'}
                    <p class="text-[11.5px] font-medium leading-snug max-w-[300px] mt-1 {lightMode ? 'text-zinc-500' : 'text-white/50'}">
                        {#if mode === 'login'}
                            Přihlašuješ se účtem <strong class="{lightMode ? 'text-zinc-800' : 'text-white/85'}">Student+</strong>, ne přímo heslem ze školy.
                        {:else}
                            Nejprve si vytvoř vlastní účet <strong class="{lightMode ? 'text-zinc-800' : 'text-white/85'}">Student+</strong> – Bakaláře nebo EduPage k němu připojíš hned poté.
                        {/if}
                    </p>
                {/if}
            </div>
        </header>

        {#if addCentralMode}
            <button
                type="button"
                onclick={() => goto('/dashboard', { replaceState: true })}
                class="w-full py-2.5 px-3.5 rounded-xl text-[12.5px] font-bold flex items-center justify-center gap-2 {lightMode ? 'bg-black/[0.05] text-zinc-700 hover:bg-black/10 ring-black/10' : 'bg-white/[0.06] text-white/80 hover:bg-white/10 ring-white/10'} ring-1 ring-inset active:scale-[0.98] transition-[transform,background-color]"
            >
                ← Zpět do přehledu
            </button>
        {:else if app.centralAccounts.length > 0}
            <div class="space-y-2">
                <p class="text-[11px] font-black uppercase tracking-wider px-1 {lightMode ? 'text-zinc-500' : 'text-white/45'}">
                    Uložené účty Student+
                </p>
                <div class="space-y-1.5">
                    {#each app.centralAccounts as cAcc (cAcc.userId)}
                        <button
                            type="button"
                            disabled={Boolean(switchingId)}
                            onclick={() => handleQuickPickCentral(cAcc)}
                            class="w-full p-3 rounded-xl text-left flex items-center justify-between gap-3 ring-1 ring-inset transition-[transform,background-color] active:scale-[0.98] {lightMode ? 'bg-white hover:bg-zinc-50 ring-black/10 text-zinc-900' : 'bg-[#121215] hover:bg-white/[0.06] ring-white/10 text-white'}"
                        >
                            <div class="flex items-center gap-3 min-w-0">
                                <div class="w-9 h-9 rounded-lg flex items-center justify-center font-black text-sm shrink-0 bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25">
                                    {(cAcc.displayName || cAcc.username || '?').charAt(0).toUpperCase()}
                                </div>
                                <div class="min-w-0">
                                    <div class="text-[13.5px] font-black truncate">{cAcc.displayName || cAcc.username}</div>
                                    <div class="text-[11px] font-semibold {lightMode ? 'text-zinc-500' : 'text-white/45'} truncate">
                                        @{cAcc.username}{cAcc.linkedSchool ? ` · ${cAcc.linkedSchool.provider === 'edupage' ? 'EduPage' : 'Bakaláři'}` : ''}
                                    </div>
                                </div>
                            </div>
                            <span class="text-[11px] font-black px-2.5 py-1 rounded-lg bg-indigo-600 text-white shrink-0">
                                {switchingId === cAcc.userId ? 'Načítám...' : 'Otevřít'}
                            </span>
                        </button>
                    {/each}
                </div>
            </div>
        {/if}

        {#if migrationMode && selectedLegacy}
            <div in:fade={{ duration: 150 }} class="space-y-3.5">
                <div class="p-4 rounded-2xl ring-1 ring-inset {lightMode ? 'bg-white ring-black/10 text-zinc-900 shadow-xs' : 'bg-[#121215] ring-white/10 text-white'} space-y-3">
                    <div>
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black bg-emerald-500/15 text-emerald-500 ring-1 ring-inset ring-emerald-500/25 mb-1.5">
                            Přechod na nový systém
                        </span>
                        <h2 class="text-[16px] font-black tracking-tight">Přejít na účet Student+</h2>
                        <p class="text-[11.5px] font-medium {lightMode ? 'text-zinc-500' : 'text-white/50'} mt-0.5 leading-snug">
                            Našli jsme tvůj stávající školní účet. Převeď si rozvrh, nastavení{selectedLegacy.hasStrava ? ' i Strava.cz' : ''} pod účet Student+.
                        </p>
                    </div>

                    <div class="space-y-1.5">
                        {#each legacyCandidates as cand, idx (cand.id || cand.username)}
                            <button
                                type="button"
                                onclick={() => selectLegacyCandidate(idx)}
                                class="w-full p-2.5 rounded-xl text-left flex items-center justify-between gap-2 ring-1 ring-inset transition-colors {idx === selectedLegacyIndex
                                    ? lightMode
                                        ? 'bg-indigo-50 ring-indigo-500/40 text-zinc-900'
                                        : 'bg-indigo-500/15 ring-indigo-500/50 text-white'
                                    : lightMode
                                      ? 'bg-zinc-50 ring-black/5 text-zinc-700'
                                      : 'bg-white/[0.03] ring-white/10 text-white/75'}"
                            >
                                <div class="min-w-0">
                                    <div class="text-[12.5px] font-black truncate">{cand.name || cand.username}</div>
                                    <div class="text-[10.5px] font-semibold {lightMode ? 'text-zinc-500' : 'text-white/45'} truncate">
                                        @{cand.username}
                                    </div>
                                </div>
                                <div class="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                                    <span class="px-1.5 py-0.5 rounded text-[9.5px] font-black {cand.provider === 'edupage' ? 'bg-green-500/15 text-green-500' : 'bg-blue-500/15 text-blue-500'}">
                                        {cand.provider === 'edupage' ? 'EduPage' : 'Bakaláři'}
                                    </span>
                                    {#if cand.hasStrava}
                                        <span class="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-orange-500/15 text-orange-400">Strava.cz</span>
                                    {/if}
                                    {#if cand.canAutoMigrate}
                                        <span class="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-emerald-500/15 text-emerald-400">Bez školního hesla</span>
                                    {/if}
                                </div>
                            </button>
                        {/each}
                    </div>

                    <div class="flex {lightMode ? 'bg-black/[0.05] ring-black/[0.07]' : 'bg-black/35 ring-white/10'} ring-1 ring-inset p-1 rounded-xl relative">
                        <button
                            type="button"
                            onclick={() => { migrationAuthMode = 'register'; error = ''; }}
                            class="flex-1 py-2 text-[12px] font-bold rounded-lg transition-colors z-10 {migrationAuthMode === 'register' ? 'text-white' : (lightMode ? 'text-zinc-500' : 'text-white/50')}"
                        >
                            Nový Student+
                        </button>
                        <button
                            type="button"
                            onclick={() => { migrationAuthMode = 'login'; error = ''; }}
                            class="flex-1 py-2 text-[12px] font-bold rounded-lg transition-colors z-10 {migrationAuthMode === 'login' ? 'text-white' : (lightMode ? 'text-zinc-500' : 'text-white/50')}"
                        >
                            Stávající Student+
                        </button>
                        <div
                            class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg transition-transform duration-200 ease-out left-1 bg-indigo-600"
                            style="transform: translateX({migrationAuthMode === 'login' ? '100%' : '0%'});"
                        ></div>
                    </div>

                    <form onsubmit={(e) => { e.preventDefault(); handleLegacyMigrate(); }} class="space-y-2.5">
                        {#if migrationAuthMode === 'login'}
                            <input
                                bind:value={identifier}
                                autocapitalize="none"
                                autocorrect="off"
                                spellcheck="false"
                                placeholder="E-mail nebo uživatelské jméno Student+"
                                class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                            />
                        {:else}
                            <input
                                bind:value={displayName}
                                placeholder="Jméno (např. Pepa Novák)"
                                class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                            />
                            <input
                                bind:value={username}
                                autocapitalize="none"
                                autocorrect="off"
                                spellcheck="false"
                                placeholder="Uživatelské jméno Student+"
                                class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                            />
                            <input
                                type="email"
                                bind:value={email}
                                autocapitalize="none"
                                autocorrect="off"
                                spellcheck="false"
                                placeholder="E-mail"
                                class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                            />
                        {/if}

                        <input
                            bind:value={password}
                            type={showPassword ? 'text' : 'password'}
                            placeholder={migrationAuthMode === 'login' ? 'Heslo účtu Student+' : 'Heslo k účtu Student+ (min. 6 znaků)'}
                            class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                        />

                        {#if migrationAuthMode === 'register'}
                            <input
                                bind:value={confirmPassword}
                                type={showPassword ? 'text' : 'password'}
                                placeholder="Potvrzení hesla Student+"
                                class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                            />
                        {/if}

                        {#if selectedLegacy.needsSchoolPassword}
                            <div class="pt-1 space-y-2">
                                <p class="text-[11px] font-bold {lightMode ? 'text-zinc-600' : 'text-white/60'} px-0.5">
                                    Ověření školního účtu (@{selectedLegacy.username}):
                                </p>
                                <input
                                    bind:value={schoolPassword}
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Školní heslo ({selectedLegacy.provider === 'edupage' ? 'EduPage' : 'Bakaláři'})"
                                    class="w-full {lightMode ? 'bg-zinc-50 ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-3.5 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                                />
                            </div>
                        {/if}

                        {#if migrationEduChoices.length > 0}
                            <div class="space-y-1.5 pt-1">
                                <p class="text-[11px] font-bold text-indigo-400 px-0.5">Vyber profil EduPage:</p>
                                {#each migrationEduChoices as c (`${c.subdomain}_${c.userid}`)}
                                    <button
                                        type="button"
                                        onclick={() => {
                                            migrationSelectedSubdomain = c.subdomain;
                                            migrationSelectedUserId = c.userid;
                                        }}
                                        class="w-full p-2.5 rounded-xl text-left flex items-center justify-between gap-2 ring-1 ring-inset {migrationSelectedUserId === c.userid
                                            ? 'bg-emerald-500/15 ring-emerald-500/40'
                                            : lightMode
                                              ? 'bg-zinc-50 ring-black/10'
                                              : 'bg-black/25 ring-white/10'}"
                                    >
                                        <div class="min-w-0">
                                            <div class="text-[12px] font-black truncate">{c.name}</div>
                                            <div class="text-[10.5px] opacity-60 truncate">{c.portalUrl || c.subdomain}{c.className ? ` · ${c.className}` : ''}</div>
                                        </div>
                                        <span class="text-[10.5px] font-black text-emerald-500 shrink-0">
                                            {migrationSelectedUserId === c.userid ? 'Vybráno' : 'Vybrat'}
                                        </span>
                                    </button>
                                {/each}
                            </div>
                        {/if}

                        {#if error}
                            <div class="{lightMode ? 'text-red-700 bg-red-500/10 ring-red-500/25' : 'text-red-400 bg-red-500/10 ring-red-500/20'} ring-1 ring-inset p-3 rounded-xl text-[12px] text-center font-bold">
                                {error}
                            </div>
                        {/if}

                        <button
                            type="submit"
                            disabled={isLoading}
                            class="w-full py-3.5 text-white font-bold rounded-xl transition-[transform,background-color] active:scale-[0.98] disabled:opacity-45 bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/20 text-[13.5px]"
                        >
                            {isLoading ? 'Převádím účet...' : 'Přenést účet do Student+'}
                        </button>
                    </form>
                </div>

                <button
                    type="button"
                    onclick={dismissLegacyMigration}
                    class="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-[13px] font-bold ring-1 ring-inset {lightMode ? 'bg-black/[0.03] ring-black/10 text-zinc-600 hover:text-zinc-900' : 'bg-white/[0.04] ring-white/10 text-white/65 hover:text-white'} transition-colors text-center"
                >
                    Přeskočit a přihlásit se ručně
                </button>
            </div>
        {:else}
        {#if mode === 'login' || mode === 'register'}
        <div class="flex {lightMode ? 'bg-black/[0.05] ring-black/[0.07]' : 'bg-[#121215] ring-white/10'} ring-1 ring-inset p-1 rounded-xl relative">
            <button
                type="button"
                onclick={() => switchMode('login')}
                class="flex-1 py-2.5 text-[13px] font-bold rounded-lg transition-colors duration-200 z-10 {mode === 'login' ? 'text-white' : (lightMode ? 'text-zinc-500 hover:text-zinc-800' : 'text-white/45 hover:text-white/75')}"
            >
                Přihlášení
            </button>
            <button
                type="button"
                onclick={() => switchMode('register')}
                class="flex-1 py-2.5 text-[13px] font-bold rounded-lg transition-colors duration-200 z-10 {mode === 'register' ? 'text-white' : (lightMode ? 'text-zinc-500 hover:text-zinc-800' : 'text-white/45 hover:text-white/75')}"
            >
                Registrace
            </button>
            <div
                class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg transition-transform duration-200 ease-out shadow-sm left-1 bg-indigo-600 shadow-indigo-600/25"
                style="transform: translateX({mode === 'register' ? '100%' : '0%'});"
            ></div>
        </div>
        {:else}
        <div class="flex items-center justify-between gap-2 p-3 rounded-xl ring-1 ring-inset {lightMode ? 'bg-white ring-black/10' : 'bg-[#121215] ring-white/10'}">
            <span class="text-[13px] font-black {lightMode ? 'text-zinc-900' : 'text-white'}">{mode === 'onetime' ? 'Jednorázové přihlášení' : 'Obnovení hesla'}</span>
            <button
                type="button"
                onclick={() => switchMode('login')}
                class="text-[12px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors"
            >
                ← Zpět na přihlášení
            </button>
        </div>
        {/if}

        <form onsubmit={(e) => { e.preventDefault(); handleSubmit(); }} class="space-y-3">
            {#if mode === 'login'}
                <div in:fade={{ duration: 140 }} class="space-y-3">
                    <div class="p-3 rounded-xl text-[11.5px] leading-snug ring-1 ring-inset flex items-start gap-2.5 {lightMode ? 'bg-indigo-50/90 text-indigo-950 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-100 ring-indigo-500/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 mt-0.5 {lightMode ? 'text-indigo-600' : 'text-indigo-400'}">
                            <circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>
                        </svg>
                        <div>
                            <p class="font-bold">Nejde o přihlášení do Bakalářů / EduPage</p>
                            <p class="mt-0.5 {lightMode ? 'text-indigo-900/75' : 'text-indigo-200/75'}">
                                Jsi tu poprvé? Nejprve se <button type="button" onclick={() => switchMode('register')} class="underline font-bold {lightMode ? 'text-indigo-700' : 'text-indigo-300'}">zaregistruj</button> a školu pak připojíš jedním klikem uvnitř, nebo zvol <em>Jednorázové přihlášení</em> níže.
                            </p>
                        </div>
                    </div>
                    <div class="relative group">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        </div>
                        <input
                            bind:value={identifier}
                            autocapitalize="none"
                            autocorrect="off"
                            spellcheck="false"
                            placeholder="E-mail nebo jméno účtu Student+"
                            class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                        />
                    </div>
                </div>
            {:else if mode === 'forgot'}
                <div in:fade={{ duration: 140 }} class="space-y-3">
                    {#if forgotStep === 'request'}
                        <div class="relative group">
                            <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                            </div>
                            <input
                                bind:value={identifier}
                                autocapitalize="none"
                                autocorrect="off"
                                spellcheck="false"
                                placeholder="E-mail nebo uživatelské jméno"
                                class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                            />
                        </div>
                    {:else}
                        {#if forgotInfo}
                            <div class="p-3 rounded-xl text-[12px] font-semibold ring-1 ring-inset {lightMode ? 'bg-indigo-50 text-indigo-800 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-200 ring-indigo-500/25'}">
                                {forgotInfo}
                                {#if forgotDevCode}
                                    <div class="mt-1.5 font-mono font-black text-indigo-400">Dev kód: {forgotDevCode}</div>
                                {/if}
                            </div>
                        {/if}
                        <div class="relative group">
                            <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                                <span class="font-black text-[13px]">#</span>
                            </div>
                            <input
                                bind:value={forgotCode}
                                inputmode="numeric"
                                maxlength="6"
                                placeholder="6místný kód z e-mailu"
                                class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold tracking-widest transition-colors text-[13.5px] focus:ring-indigo-500/50"
                            />
                        </div>
                    {/if}
                </div>
            {:else if mode === 'onetime'}
                <div in:fade={{ duration: 140 }} class="space-y-3">
                    <div class="p-3 rounded-xl text-[11.5px] font-semibold leading-snug ring-1 ring-inset {lightMode ? 'bg-amber-50 text-amber-800 ring-amber-500/25' : 'bg-amber-500/10 text-amber-200 ring-amber-500/25'}">
                        Jednorázová relace se smaže po zavření aplikace/záložky. Bez Strava.cz, spojů, notifikací, synchronizace a chatu.
                    </div>

                    <div class="flex {lightMode ? 'bg-black/[0.05] ring-black/[0.07]' : 'bg-black/30 ring-white/10'} ring-1 ring-inset p-1 rounded-xl">
                        <button
                            type="button"
                            onclick={() => { guestProvider = 'bakalari'; error = ''; guestEduChoices = []; }}
                            class="flex-1 py-2 text-[12.5px] font-bold rounded-lg transition-colors {guestProvider === 'bakalari' ? 'bg-blue-600 text-white shadow-sm' : (lightMode ? 'text-zinc-500' : 'text-white/50')}"
                        >
                            Bakaláři
                        </button>
                        <button
                            type="button"
                            onclick={() => { guestProvider = 'edupage'; error = ''; guestEduChoices = []; showGuestEdupageSubdomain = false; guestEdupageSubdomain = ''; }}
                            class="flex-1 py-2 text-[12.5px] font-bold rounded-lg transition-colors {guestProvider === 'edupage' ? 'bg-green-600 text-white shadow-sm' : (lightMode ? 'text-zinc-500' : 'text-white/50')}"
                        >
                            EduPage
                        </button>
                    </div>

                    {#if guestProvider === 'bakalari'}
                        <div class="relative">
                            {#if guestBaseUrl}
                                <button type="button" onclick={() => { guestBaseUrl = ''; guestSchoolSearch = ''; }} class="w-full bg-blue-500/10 ring-1 ring-inset ring-blue-500/30 rounded-xl px-4 py-3 flex items-center justify-between text-left">
                                    <div class="min-w-0 pr-2">
                                        <div class="text-[10.5px] font-bold text-blue-500">Vybraná škola</div>
                                        <div class="font-black text-[13px] truncate {lightMode ? 'text-zinc-900' : 'text-white'}">{guestSchoolSearch || guestBaseUrl}</div>
                                    </div>
                                    <span class="text-[11px] font-bold text-blue-400 shrink-0">Změnit</span>
                                </button>
                            {:else}
                                <input
                                    bind:value={guestSchoolSearch}
                                    placeholder={guestSchoolsLoading ? 'Načítám seznam škol...' : 'Název/město školy nebo https://...'}
                                    class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3.5 outline-none font-semibold text-[13px] focus:ring-blue-500/50"
                                />
                                {#if filteredGuestSchools.length > 0}
                                    <div class="mt-2 rounded-xl overflow-hidden shadow-xl max-h-44 overflow-y-auto no-scrollbar {lightMode ? 'bg-white ring-1 ring-black/10' : 'bg-[#1a1a1f] ring-1 ring-white/10'}">
                                        {#each filteredGuestSchools as school}
                                            <button
                                                type="button"
                                                onclick={() => { guestBaseUrl = school.Url; guestSchoolSearch = school.Name; }}
                                                class="w-full text-left px-3.5 py-2.5 border-b {lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} last:border-0"
                                            >
                                                <div class="font-bold text-[12.5px] truncate">{school.Name}</div>
                                                {#if school.City}
                                                    <div class="text-[11px] opacity-50 truncate">{school.City}</div>
                                                {/if}
                                            </button>
                                        {/each}
                                    </div>
                                {/if}
                            {/if}
                        </div>
                    {:else if showGuestEdupageSubdomain}
                        <div transition:slide={{ duration: 150 }} class="space-y-1.5">
                            <p class="text-[11px] font-bold {lightMode ? 'text-emerald-700' : 'text-emerald-400'} px-0.5">
                                Vyžadována subdoména školy (např. nazevskoly.edupage.org):
                            </p>
                            <input
                                bind:value={guestEdupageSubdomain}
                                autocapitalize="none"
                                autocorrect="off"
                                spellcheck="false"
                                placeholder="Subdoména školy (např. nazevskoly)"
                                class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3.5 outline-none font-semibold text-[13px] focus:ring-green-500/50"
                            />
                        </div>
                    {/if}

                    <div class="relative group">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        </div>
                        <input
                            bind:value={identifier}
                            autocapitalize="none"
                            autocorrect="off"
                            spellcheck="false"
                            placeholder={guestProvider === 'edupage' ? 'Přihlašovací jméno / e-mail' : 'Uživatelské jméno'}
                            class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                        />
                    </div>

                    {#if guestEduChoices.length > 0}
                        <div class="space-y-1.5 p-3 rounded-xl ring-1 ring-inset {lightMode ? 'bg-emerald-50 ring-emerald-500/25' : 'bg-emerald-500/5 ring-emerald-500/25'}">
                            <p class="text-[11.5px] font-bold {lightMode ? 'text-emerald-800' : 'text-emerald-300'}">Vyber profil EduPage:</p>
                            {#each guestEduChoices as c}
                                <button
                                    type="button"
                                    disabled={isLoading}
                                    onclick={() => handleOnetimeSubmit({ selectedSubdomain: c.edupage, selectedUserId: c.userid })}
                                    class="w-full p-2.5 rounded-lg text-left flex items-center justify-between gap-2 {lightMode ? 'bg-white hover:bg-emerald-100/60 ring-black/10' : 'bg-black/30 hover:bg-white/10 ring-white/10'} ring-1 ring-inset active:scale-[0.98] transition-[transform,background-color]"
                                >
                                    <div class="min-w-0">
                                        <div class="text-[12.5px] font-black truncate">{c.name}</div>
                                        <div class="text-[10.5px] opacity-60 truncate">{c.portalUrl}{c.className ? ` · ${c.className}` : ''} · {c.typ}</div>
                                    </div>
                                    <span class="text-[11px] font-black text-emerald-500 shrink-0">Vybrat</span>
                                </button>
                            {/each}
                        </div>
                    {/if}
                </div>
            {:else}
                <div in:fade={{ duration: 140 }} class="space-y-3">
                    <div class="relative group">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        </div>
                        <input
                            bind:value={displayName}
                            placeholder="Jméno (např. Pepa Novák)"
                            class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                        />
                    </div>

                    <div class="relative group">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                            <span class="font-black text-[15px]">@</span>
                        </div>
                        <input
                            bind:value={username}
                            autocapitalize="none"
                            autocorrect="off"
                            spellcheck="false"
                            placeholder="Přezdívka / uživatelské jméno v Student+ (min. 3 znaky)"
                            class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                        />
                    </div>

                    <div class="relative group">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                        </div>
                        <input
                            type="email"
                            bind:value={email}
                            autocapitalize="none"
                            autocorrect="off"
                            spellcheck="false"
                            placeholder="E-mail"
                            class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                        />
                    </div>
                </div>
            {/if}

            {#if mode !== 'forgot' || forgotStep === 'confirm'}
            <div class="relative group">
                <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                <input
                    bind:value={password}
                    type={showPassword ? 'text' : 'password'}
                    placeholder={mode === 'login' ? 'Heslo k účtu Student+' : (mode === 'onetime' ? 'Heslo ke školnímu účtu' : (mode === 'forgot' ? 'Nové heslo (min. 6 znaků)' : 'Nové heslo pro Student+ (min. 6 znaků)'))}
                    class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-12 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                />
                {#if password}
                    <button
                        type="button"
                        aria-label={showPassword ? 'Skrýt heslo' : 'Zobrazit heslo'}
                        onclick={() => showPassword = !showPassword}
                        class="absolute inset-y-0 right-0 pr-3.5 flex items-center {lightMode ? 'text-zinc-400 hover:text-zinc-700' : 'text-white/30 hover:text-white/70'} transition-colors"
                    >
                        {#if showPassword}
                            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                        {:else}
                            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                        {/if}
                    </button>
                {/if}
            </div>
            {/if}

            {#if mode === 'login'}
                <div class="flex justify-end px-1">
                    <button
                        type="button"
                        onclick={() => switchMode('forgot')}
                        class="text-[12px] font-bold {lightMode ? 'text-indigo-600 hover:text-indigo-500' : 'text-indigo-400 hover:text-indigo-300'} transition-colors"
                    >
                        Zapomenuté heslo?
                    </button>
                </div>
            {/if}

            {#if mode === 'register' || (mode === 'forgot' && forgotStep === 'confirm')}
                <div in:slide={{ duration: 150 }} class="relative group">
                    <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none {lightMode ? 'text-zinc-400' : 'text-white/30'} group-focus-within:text-indigo-500 transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    </div>
                    <input
                        bind:value={confirmPassword}
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Potvrzení hesla"
                        class="w-full {lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-[#121215] ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl pl-11 pr-4 py-3.5 outline-none font-semibold transition-colors text-[13.5px] focus:ring-indigo-500/50"
                    />
                </div>
            {/if}

            {#if error}
                <div transition:fade={{ duration: 150 }} class="{lightMode ? 'text-red-700 bg-red-500/10 ring-red-500/25' : 'text-red-400 bg-red-500/10 ring-red-500/20'} ring-1 ring-inset p-3 rounded-xl text-[12px] text-center font-bold space-y-1">
                    <div>{error}</div>
                    {#if mode === 'login'}
                        <div class="text-[11px] font-semibold {lightMode ? 'text-red-700/80' : 'text-red-300/80'}">
                            Tip: Zadej heslo ke svému centrálnímu účtu Student+, nikoli heslo ze školy (Bakaláři / EduPage).
                        </div>
                    {/if}
                </div>
            {/if}

            <button
                type="submit"
                disabled={isLoading}
                class="w-full py-4 text-white font-bold rounded-xl mt-2 transition-[transform,background-color] active:scale-[0.98] disabled:opacity-45 disabled:scale-100 shadow-lg text-[14px] flex items-center justify-center gap-2.5 bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/20"
            >
                {#if isLoading}
                    <svg class="animate-spin text-white w-4 h-4 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3.5"></circle><path class="opacity-85" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    <span>{mode === 'login' ? 'Přihlašuji...' : (mode === 'onetime' ? 'Přihlašuji hosta...' : (mode === 'forgot' ? 'Odesílám...' : 'Vytvářím účet...'))}</span>
                {:else}
                    <span>{mode === 'login' ? 'Přihlásit se do Student+' : (mode === 'onetime' ? 'Pokračovat jednorázově' : (mode === 'forgot' ? (forgotStep === 'request' ? 'Odeslat pokyny na e-mail' : 'Nastavit nové heslo') : 'Vytvořit účet Student+'))}</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                {/if}
            </button>
        </form>
        {#if mode === 'login' || mode === 'register'}
            <button
                type="button"
                onclick={() => switchMode('onetime')}
                class="w-full py-3 px-4 mt-3 rounded-xl font-bold text-[13px] transition-[transform,background-color] active:scale-[0.98] ring-1 ring-inset flex items-center justify-center gap-2 {lightMode
                    ? 'bg-zinc-200/80 hover:bg-zinc-200 text-zinc-700 ring-black/10'
                    : 'bg-white/[0.07] hover:bg-white/[0.11] text-white/75 ring-white/10'}"
            >
                <span>Jednorázové přihlášení (bez účtu)</span>
            </button>
        {/if}
        {/if}

        {#if !isNativeApp}
            <div class="mt-5">
                <a
                    href="/download"
                    data-direct-link
                    class="w-full py-2.5 px-3.5 rounded-xl flex items-center justify-between gap-2 text-[12px] font-bold ring-1 ring-inset transition-colors {lightMode
                        ? 'bg-white/80 hover:bg-white text-zinc-700 ring-black/[0.08]'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-white/75 ring-white/10'}"
                >
                    <span class="flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-400 shrink-0">
                            <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                            <path d="M12 18h.01" />
                        </svg>
                        <span>Stáhnout Android aplikaci</span>
                    </span>
                    <span class="px-2 py-0.5 rounded-md text-[10.5px] font-black {lightMode ? 'bg-indigo-50 text-indigo-700' : 'bg-indigo-500/15 text-indigo-300'}">
                        APK &amp; návod →
                    </span>
                </a>
            </div>
        {/if}

        <div class="mt-6 pt-4 border-t {lightMode ? 'border-black/[0.06]' : 'border-white/[0.07]'}">
            <button
                type="button"
                onclick={() => { haptic('tick'); showPrivacyInfo = true; }}
                class="w-full flex items-center justify-between gap-2 text-left py-2 px-2.5 rounded-xl transition-colors {lightMode ? 'text-zinc-600 hover:text-zinc-900 hover:bg-black/[0.04]' : 'text-white/55 hover:text-white/85 hover:bg-white/[0.04]'}"
            >
                <span class="flex items-center gap-2 text-[12px] font-semibold">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="text-emerald-500 shrink-0"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
                    <span>Centrální účet &amp; zabezpečení · Jak to funguje?</span>
                </span>
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-60"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
        </div>
    </div>
</div>

{#if showPrivacyInfo}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9400]"
        onclick={() => { haptic('tick'); showPrivacyInfo = false; }}
        onkeydown={(e) => { if (e.key === 'Escape') showPrivacyInfo = false; }}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={() => { haptic('tick'); showPrivacyInfo = false; }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="central-info-modal-title"
            tabindex="-1"
            class="relative w-full max-w-md sm:max-w-lg {modalSheetClass(lightMode, amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.25rem)] sm:pb-6 flex flex-col gap-4 rounded-t-[28px] sm:rounded-[28px] transform-gpu"
            onclick={(e) => e.stopPropagation()}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(lightMode)} -mt-1"></div>

            <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset {lightMode ? 'bg-emerald-500/12 text-emerald-600 ring-emerald-500/25' : 'bg-emerald-500/15 text-emerald-400 ring-emerald-400/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
                    </div>
                    <div class="min-w-0">
                        <h2 id="central-info-modal-title" class="text-[17px] sm:text-[18px] font-black tracking-tight leading-tight">
                            Jak funguje účet Student+
                        </h2>
                        <p class="text-[11.5px] font-medium mt-0.5 {lightMode ? 'text-zinc-500' : 'text-white/50'}">
                            Přehledné a bezpečné propojení se školou
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Zavřít"
                    onclick={() => { haptic('tick'); showPrivacyInfo = false; }}
                    class={modalCloseBtnClass(lightMode)}
                >
                    ✕
                </button>
            </div>

            <div class="space-y-2.5 text-[12.5px] leading-relaxed">
                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {lightMode ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-400 font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">1</span>
                    <div>
                        <p class="font-bold {lightMode ? 'text-zinc-900' : 'text-white'}">Jeden centrální účet pro vše</p>
                        <p class="mt-0.5">Pod jedním přihlášením do Student+ si spravuješ propojené školy (Bakaláři / EduPage), jídelnu Strava.cz i předvolby napříč zařízeními.</p>
                    </div>
                </div>

                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {lightMode ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-500 font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">2</span>
                    <div>
                        <p class="font-bold {lightMode ? 'text-zinc-900' : 'text-white'}">Hesla ke škole neukládáme</p>
                        <p class="mt-0.5">Údaje ke škole či Strava.cz se použijí jen jednou při ověření k získání šifrovaného tokenu a okamžitě se zahodí.</p>
                    </div>
                </div>

                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {lightMode ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-400 font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">3</span>
                    <div>
                        <p class="font-bold {lightMode ? 'text-zinc-900' : 'text-white'}">Plná kontrola nad daty</p>
                        <p class="mt-0.5">V nastavení můžeš kdykoliv jedním kliknutím odpojit školu i jídelnu nebo trvale smazat celý účet včetně všech uložených dat.</p>
                    </div>
                </div>
            </div>

            <button
                type="button"
                onclick={() => { haptic('tick'); showPrivacyInfo = false; }}
                class="btn btn-primary btn-lg w-full"
            >
                Rozumím
            </button>
        </div>
    </div>
{/if}
{:else}
<div class="min-h-[100dvh] bg-[var(--app-bg)]"></div>
{/if}
