<script lang="ts">
    import { onMount, untrack } from 'svelte';
    import { slide } from 'svelte/transition';
    import { API_BASE } from '$lib/store.svelte';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass, modalCloseBtnClass } from '$lib/modalStyles';
    import {
        isNativeStudentPlusApp,
        detectAndroidBrowserSync,
        detectAndroidBrowserAsync
    } from '$lib/platform';
    import type { ReleaseInfo } from './+page.server';

    interface TextSegment {
        bold: boolean;
        text: string;
    }

    interface ChangelogLine {
        kind: 'heading' | 'bullet' | 'text';
        segments: TextSegment[];
    }

    type FeatureTab = 'highlights' | 'school' | 'speed';

    let { data }: { data: { latest: ReleaseInfo | null; releases: ReleaseInfo[]; repoUrl: string } } = $props();

    const DEFAULT_REPO_URL = untrack(() => data.repoUrl) || 'https://github.com/PianoDev0/BakaPlus';
    const DEFAULT_RELEASE_URL = `${DEFAULT_REPO_URL}/releases/latest`;

    let latest = $state<ReleaseInfo | null>(untrack(() => data.latest));
    let releases = $state<ReleaseInfo[]>(untrack(() => (Array.isArray(data.releases) ? data.releases : [])));
    let repoUrl = $state<string>(DEFAULT_REPO_URL);

    let isLight = $state(false);
    let isAmoled = $state(true);
    let isLoggedIn = $state(false);
    let platform = $state<'android' | 'ios' | 'desktop'>('android');
    let activeFeatureTab = $state<FeatureTab>('highlights');
    let downloadStarted = $state(false);
    let showTroubleshoot = $state(false);
    let showFamilyLinkModal = $state(false);
    let showOlderReleases = $state(false);
    let deferredInstallPrompt = $state<any>(null);
    let pwaInstalled = $state(false);
    let linkCopied = $state(false);
    let linkCopyTimer: ReturnType<typeof setTimeout> | null = null;

    const downloadUrl = $derived(latest?.apkUrl || DEFAULT_RELEASE_URL);
    const isApkDirect = $derived(downloadUrl.toLowerCase().endsWith('.apk'));
    const latestChangelogLines = $derived(parseChangelog(latest?.changelog || ''));
    const olderReleases = $derived(
        latest ? releases.filter((r) => r.tag !== latest?.tag && r.version !== latest?.version) : releases.slice(1)
    );

    const metaTitle = $derived(
        latest?.version
            ? `Student+ v${latest.version} pro Android`
            : 'Student+ pro Android'
    );
    const metaDescription = $derived(
        latest?.version
            ? `Stáhni si Student+ v${latest.version} pro Android. Až 5× rychlejší než oficiální aplikace, zdarma a bez reklam.`
            : 'Stáhni si Student+ pro Android. Až 5× rychlejší než oficiální aplikace, zdarma a bez reklam.'
    );

    const featureGroups: Record<FeatureTab, Array<{ title: string; desc: string; icon: string }>> = {
        highlights: [
            {
                title: 'Chytré notifikace',
                desc: 'Okamžitá upozornění na nové známky, zprávy i nadcházející hodiny — samostatně pro každý účet i s nočním klidem.',
                icon: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'
            },
            {
                title: 'Čistý AMOLED režim',
                desc: 'Pravá černá (#000000), která na OLED displejích vynikne a šetří baterii — k dispozici i IPS a světlý režim.',
                icon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'
            },
            {
                title: 'Vestavěný Chat',
                desc: 'Piš si se spolužáky a přáteli přímo v Student+ bez přepínání jinam — pod stejným centrálním účtem.',
                icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'
            },
            {
                title: 'Offline režim',
                desc: 'Rozvrh, známky i domácí úkoly máš uložené přímo v telefonu — fungují okamžitě i bez signálu ve škole nebo v autobuse.',
                icon: '<line x1="2" x2="22" y1="2" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><line x1="12" x2="12.01" y1="20" y2="20"/>'
            }
        ],
        school: [
            {
                title: 'Přehledný rozvrh & widget',
                desc: 'Aktuální i stálý rozvrh, suplování, offline mezipaměť a přehledný widget přímo na domovskou obrazovku.',
                icon: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 2v4"/><path d="M16 2v4"/>'
            },
            {
                title: 'Známky a simulátor',
                desc: 'Automatický výpočet vážených průměrů a přidávání zkušebních známek nanečisto.',
                icon: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>'
            },
            {
                title: 'Jídelna, spoje i Komens',
                desc: 'Objednávání obědů (Strava.cz i EduPage), spoje (CZ i SK), zprávy, domácí úkoly a omluvenky.',
                icon: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><circle cx="16" cy="18" r="2"/>'
            }
        ],
        speed: [
            {
                title: 'Až 5× rychlejší',
                desc: 'Okamžité spuštění a plynulé přepínání mezi dny i známkami bez zdlouhavého načítání.',
                icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'
            },
            {
                title: 'Zdarma a bez reklam',
                desc: 'Žádné reklamy, placené funkce ani skryté předplatné. Vytvořeno pro studenty a rodiče.',
                icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>'
            },
            {
                title: 'Data v bezpečí',
                desc: 'Veřejný zdrojový kód aplikace. Školní hesla se nikam neukládají — používají se jen tokeny.',
                icon: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
            }
        ]
    };

    function splitBoldSegments(text: string): TextSegment[] {
        const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        return parts.map((part) => {
            if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                return { bold: true, text: part.slice(2, -2) };
            }
            return { bold: false, text: part };
        });
    }

    function parseChangelog(raw: string): ChangelogLine[] {
        if (!raw) return [];
        return raw
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line): ChangelogLine => {
                const mdHeadingMatch = line.match(/^#{1,4}\s+(.+)$/);
                if (mdHeadingMatch) {
                    const clean = mdHeadingMatch[1].replace(/\*\*/g, '').replace(/:$/, '').trim();
                    return { kind: 'heading', segments: [{ bold: true, text: clean }] };
                }
                const boldHeadingMatch = line.match(/^\*\*(.+?)\*\*:?$/);
                if (boldHeadingMatch) {
                    return {
                        kind: 'heading',
                        segments: [{ bold: true, text: boldHeadingMatch[1].replace(/:$/, '').trim() }]
                    };
                }
                const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
                if (bulletMatch) {
                    return {
                        kind: 'bullet',
                        segments: splitBoldSegments(bulletMatch[1].trim())
                    };
                }
                return {
                    kind: 'text',
                    segments: splitBoldSegments(line)
                };
            });
    }

    function formatBytes(bytes: number | null | undefined): string {
        if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
        const mb = bytes / (1024 * 1024);
        if (mb >= 1) {
            return `${mb.toLocaleString('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
        }
        const kb = Math.max(1, Math.round(bytes / 1024));
        return `${kb} KB`;
    }

    function formatDate(iso: string | null | undefined): string {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
    }

    function applyTheme(light: boolean) {
        isLight = light;
        try {
            localStorage.setItem('lightMode', light ? 'true' : 'false');
            const savedAmoled = localStorage.getItem('amoledMode');
            isAmoled = savedAmoled !== null ? savedAmoled === 'true' : true;
            const root = document.documentElement;
            const bg = light ? '#f4f4f5' : isAmoled ? '#000000' : '#141414';
            root.classList.toggle('light-mode', light);
            root.classList.toggle('amoled-mode', !light && isAmoled);
            root.classList.toggle('ips-mode', !light && !isAmoled);
            root.style.backgroundColor = bg;
            document.body.classList.toggle('light-mode', light);
            document.body.classList.toggle('amoled-mode', !light && isAmoled);
            document.body.classList.toggle('ips-mode', !light && !isAmoled);
            document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
        } catch {}
    }

    async function installPwa() {
        if (!deferredInstallPrompt) return;
        haptic('tick');
        try {
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            if (choice?.outcome === 'accepted') {
                deferredInstallPrompt = null;
                pwaInstalled = true;
            }
        } catch {}
    }

    function toggleTheme() {
        haptic('tick');
        applyTheme(!isLight);
    }

    async function copyPageUrl() {
        if (typeof window === 'undefined') return;
        haptic('tick');
        try {
            await navigator.clipboard.writeText(window.location.href);
            linkCopied = true;
            if (linkCopyTimer) clearTimeout(linkCopyTimer);
            linkCopyTimer = setTimeout(() => {
                linkCopied = false;
            }, 2000);
        } catch {}
    }

    function detectPlatformSync(): 'android' | 'ios' | 'desktop' {
        if (isNativeStudentPlusApp() || detectAndroidBrowserSync()) return 'android';
        const ua = navigator.userAgent || '';
        const navPlatform = (navigator.platform || '').toLowerCase();
        if (/iPhone|iPad|iPod/i.test(ua) || (navPlatform === 'macintel' && (navigator.maxTouchPoints || 0) > 1)) {
            return 'ios';
        }
        return 'desktop';
    }

    onMount(async () => {
        applyTheme(document.documentElement.classList.contains('light-mode'));
        try {
            isLoggedIn = Boolean(localStorage.getItem('studentPlusToken'));
        } catch {}

        platform = detectPlatformSync();
        if (platform === 'desktop') {
            void detectAndroidBrowserAsync().then((isAndroid) => {
                if (isAndroid) platform = 'android';
            });
        }

        if (!latest || releases.length === 0) {
            try {
                const [lRes, rRes] = await Promise.allSettled([
                    fetch(`${API_BASE}/api/app/latest-version`, { cache: 'no-store' }),
                    fetch(`${API_BASE}/api/app/releases`, { cache: 'no-store' })
                ]);
                if (!latest && lRes.status === 'fulfilled' && lRes.value.ok) {
                    const p = await lRes.value.json().catch(() => null);
                    if (p?.ok && p.version) {
                        latest = p;
                        if (p.repoUrl) repoUrl = String(p.repoUrl);
                    }
                }
                if (releases.length === 0 && rRes.status === 'fulfilled' && rRes.value.ok) {
                    const p = await rRes.value.json().catch(() => null);
                    if (p?.ok && Array.isArray(p.releases)) {
                        releases = p.releases;
                        if (p.repoUrl) repoUrl = String(p.repoUrl);
                        if (!latest && releases.length > 0) latest = releases[0];
                    }
                }
            } catch {}
        }
    });
</script>

<svelte:window
    onkeydown={(e) => { if (e.key === 'Escape' && showFamilyLinkModal) showFamilyLinkModal = false; }}
    onbeforeinstallprompt={(e) => {
        if (isNativeStudentPlusApp()) return;
        e.preventDefault();
        deferredInstallPrompt = e;
    }}
    onappinstalled={() => {
        deferredInstallPrompt = null;
        pwaInstalled = true;
    }}
/>

<svelte:head>
    <title>{metaTitle}</title>
    <meta name="description" content={metaDescription} />
    <meta property="og:title" content={metaTitle} />
    <meta property="og:description" content={metaDescription} />
</svelte:head>

<div class="min-h-[100dvh] bg-[var(--app-bg)] text-[var(--app-text)] font-sans flex flex-col">
    <nav class="sticky top-0 z-40 w-full border-b border-[var(--app-border)] bg-[var(--app-bar-bg)]/90 backdrop-blur-md">
        <div class="max-w-6xl mx-auto px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4">
            <a href="/" class="inline-flex items-center gap-1.5 shrink-0" aria-label="Student+">
                <span class="text-xl font-black tracking-tight {isLight ? 'text-slate-900' : 'text-white'}">Student</span>
                <span class="px-2 py-0.5 rounded-md text-[11px] font-black leading-none bg-red-500 text-white">PLUS</span>
            </a>

            <div class="hidden md:flex items-center gap-6 text-[13.5px] font-bold text-[var(--app-text-muted)]">
                <a href="#funkce" class="hover:text-[var(--app-text)] transition-colors">Funkce</a>
                <a href="#navod" class="hover:text-[var(--app-text)] transition-colors">Instalace</a>
                <a href="#novinky" class="hover:text-[var(--app-text)] transition-colors">Novinky</a>
                <a href={repoUrl} target="_blank" rel="noopener noreferrer" data-direct-link class="hover:text-[var(--app-text)] transition-colors">GitHub</a>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                <button
                    type="button"
                    aria-label={isLight ? 'Přepnout na tmavý režim' : 'Přepnout na světlý režim'}
                    title={isLight ? 'Tmavý režim' : 'Světlý režim'}
                    onclick={toggleTheme}
                    class="w-9 h-9 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] flex items-center justify-center transition-colors"
                >
                    {#if isLight}
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                    {:else}
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                    {/if}
                </button>
            </div>
        </div>
    </nav>

    <section class="w-full border-b border-[var(--app-border)] py-14 sm:py-20 lg:py-24">
        <div class="max-w-3xl mx-auto px-5 sm:px-8 text-center space-y-6">
            <h1 class="text-4xl sm:text-5xl lg:text-[54px] font-black tracking-tight leading-[1.08] {isLight ? 'text-slate-900' : 'text-white'}">
                <span class="block">Bakaláři a EduPage</span>
                <span class="block bg-gradient-to-r {isLight ? 'from-sky-600 to-blue-500' : 'from-sky-400 to-cyan-300'} bg-clip-text text-transparent">
                    rychle a bez reklam.
                </span>
            </h1>

            <p class="text-base sm:text-lg lg:text-[19px] font-medium text-[var(--app-text-muted)] leading-relaxed max-w-2xl mx-auto">
                Rozvrh, známky, jídelna, spoje, chytré notifikace, offline režim i Chat v čistém AMOLED režimu. Až 5× rychlejší než oficiální aplikace, kompletně zdarma a open-source.
            </p>

            <div class="flex flex-col sm:flex-row justify-center items-stretch sm:items-center gap-3.5 pt-2">
                {#if platform === 'android'}
                    <a
                        href={downloadUrl}
                        target={isApkDirect ? undefined : '_blank'}
                        rel={isApkDirect ? undefined : 'noopener noreferrer'}
                        download={isApkDirect ? (latest?.apkName || '') : undefined}
                        data-direct-link
                        data-native-click
                        onclick={() => {
                            haptic('tick');
                            downloadStarted = true;
                        }}
                        class="inline-flex items-center justify-center sm:justify-start gap-3 px-6 py-3.5 rounded-2xl backdrop-blur-md ring-1 ring-inset active:scale-[0.98] transition-all {isLight
                            ? 'bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 ring-sky-500/35 shadow-[0_8px_24px_rgba(14,165,233,0.14)]'
                            : 'bg-sky-500/16 hover:bg-sky-500/25 text-sky-300 ring-sky-400/35 shadow-[0_10px_28px_rgba(14,165,233,0.16)]'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" x2="12" y1="15" y2="3" />
                        </svg>
                        <span class="flex flex-col items-start text-left leading-tight">
                            <span class="text-[15.5px] font-black {isLight ? 'text-sky-900' : 'text-white'}">Stáhnout Student+</span>
                            <span class="text-[12px] font-semibold mt-0.5 {isLight ? 'text-sky-700/85' : 'text-sky-300/85'}">
                                {#if latest?.version}
                                    Pro Android · v{latest.version}{latest.apkSize ? ` (${formatBytes(latest.apkSize)})` : ''}
                                {:else}
                                    Pro Android (APK)
                                {/if}
                            </span>
                        </span>
                    </a>
                {:else}
                    <a
                        href={isLoggedIn ? '/dashboard' : '/'}
                        onclick={() => haptic('tick')}
                        class="inline-flex items-center justify-center sm:justify-start gap-3 px-6 py-3.5 rounded-2xl backdrop-blur-md ring-1 ring-inset active:scale-[0.98] transition-all {isLight
                            ? 'bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 ring-sky-500/35 shadow-[0_8px_24px_rgba(14,165,233,0.14)]'
                            : 'bg-sky-500/16 hover:bg-sky-500/25 text-sky-300 ring-sky-400/35 shadow-[0_10px_28px_rgba(14,165,233,0.16)]'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
                            <circle cx="12" cy="12" r="10" />
                            <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
                            <path d="M2 12h20" />
                        </svg>
                        <span class="flex flex-col items-start text-left leading-tight">
                            <span class="text-[15.5px] font-black {isLight ? 'text-sky-900' : 'text-white'}">Otevřít webovou verzi</span>
                            <span class="text-[12px] font-semibold mt-0.5 {isLight ? 'text-sky-700/85' : 'text-sky-300/85'}">
                                {platform === 'ios' ? 'Pro iPhone / iPad · přímo v prohlížeči' : 'Pro počítač · přímo v prohlížeči'}
                            </span>
                        </span>
                    </a>
                {/if}

                <a
                    href="/demo"
                    onclick={() => haptic('tick')}
                    class="btn btn-secondary !h-auto !py-3.5 !px-6 !rounded-2xl inline-flex items-center justify-center sm:justify-start gap-3"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-80">
                        <polygon points="6 3 20 12 6 21 6 3" />
                    </svg>
                    <span class="flex flex-col items-start text-left leading-tight">
                        <span class="text-[15.5px] font-black">Vyzkoušet demo</span>
                        <span class="text-[12px] font-semibold text-[var(--app-text-subtle)] mt-0.5">Ukázka bez přihlášení</span>
                    </span>
                </a>
            </div>

            {#if platform !== 'android'}
                <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] font-semibold text-[var(--app-text-subtle)] pt-1">
                    <a
                        href={downloadUrl}
                        target={isApkDirect ? undefined : '_blank'}
                        rel={isApkDirect ? undefined : 'noopener noreferrer'}
                        download={isApkDirect ? (latest?.apkName || '') : undefined}
                        data-direct-link
                        data-native-click
                        onclick={() => {
                            haptic('tick');
                            downloadStarted = true;
                        }}
                        class="inline-flex items-center gap-1.5 hover:text-[var(--app-text)] transition-colors"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" x2="12" y1="15" y2="3" />
                        </svg>
                        <span>Stáhnout APK pro Android{latest?.version ? ` (v${latest.version})` : ''}</span>
                    </a>
                    {#if platform === 'desktop'}
                        <span>·</span>
                        <button
                            type="button"
                            onclick={copyPageUrl}
                            class="text-sky-400 hover:text-sky-300 transition-colors"
                        >
                            {linkCopied ? 'Odkaz zkopírován' : 'Kopírovat odkaz pro mobil'}
                        </button>
                    {/if}
                </div>
            {/if}

            {#if platform === 'ios'}
                <p class="text-[12.5px] text-[var(--app-text-subtle)]">
                    Na iPhonu nebo iPadu si web můžeš přes <strong>Sdílet → Přidat na plochu</strong> uložit jako webovou aplikaci.
                </p>
            {/if}

            {#if downloadStarted}
                <p transition:slide={{ duration: 150 }} class="text-[13px] font-bold text-emerald-400">
                    Stahování začalo — po dokončení klepni na soubor v horní liště nebo v Souborech → Stažené. <a href="#navod" class="underline ml-1">Jak nainstalovat ↓</a>
                </p>
            {/if}
        </div>
    </section>

    <section id="funkce" class="w-full border-b border-[var(--app-border)] bg-[var(--app-surface-sub)] py-14 sm:py-20 scroll-mt-16">
        <div class="max-w-5xl mx-auto px-5 sm:px-8 space-y-8">
            <div class="text-center space-y-2">
                <h2 class="text-2xl sm:text-3xl font-black tracking-tight {isLight ? 'text-slate-900' : 'text-white'}">
                    Co Student+ umí
                </h2>
                <p class="text-[14px] sm:text-[15px] font-medium text-[var(--app-text-muted)]">
                    Vše důležité pro školu pod jedním účtem — pro Bakaláře i EduPage
                </p>
            </div>

            <div class="flex justify-center">
                <div class="inline-flex flex-wrap justify-center gap-1.5 p-1.5 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); activeFeatureTab = 'highlights'; }}
                        class="px-4 py-2 rounded-xl text-[13px] font-bold transition-colors {activeFeatureTab === 'highlights'
                            ? (isLight ? 'bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/30' : 'bg-sky-500/18 text-sky-300 ring-1 ring-inset ring-sky-400/35')
                            : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'}"
                    >
                        Hlavní lákadla
                    </button>
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); activeFeatureTab = 'school'; }}
                        class="px-4 py-2 rounded-xl text-[13px] font-bold transition-colors {activeFeatureTab === 'school'
                            ? (isLight ? 'bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/30' : 'bg-sky-500/18 text-sky-300 ring-1 ring-inset ring-sky-400/35')
                            : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'}"
                    >
                        Škola &amp; Život
                    </button>
                    <button
                        type="button"
                        onclick={() => { haptic('tick'); activeFeatureTab = 'speed'; }}
                        class="px-4 py-2 rounded-xl text-[13px] font-bold transition-colors {activeFeatureTab === 'speed'
                            ? (isLight ? 'bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/30' : 'bg-sky-500/18 text-sky-300 ring-1 ring-inset ring-sky-400/35')
                            : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'}"
                    >
                        Rychlost &amp; Bezpečí
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 {featureGroups[activeFeatureTab].length === 4 ? 'sm:grid-cols-2' : 'md:grid-cols-3'} gap-4">
                {#each featureGroups[activeFeatureTab] as feat (feat.title)}
                    <div class="surface-card rounded-2xl p-6 space-y-3.5">
                        <div class="w-13 h-13 rounded-2xl flex items-center justify-center ring-1 ring-inset {isLight ? 'bg-sky-500/10 text-sky-600 ring-sky-500/20' : 'bg-sky-500/12 text-sky-400 ring-sky-400/25'}">
                            <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                                {@html feat.icon}
                            </svg>
                        </div>
                        <h3 class="text-[16px] font-black {isLight ? 'text-slate-900' : 'text-white'}">
                            {feat.title}
                        </h3>
                        <p class="text-[13px] font-medium leading-relaxed text-[var(--app-text-muted)]">
                            {feat.desc}
                        </p>
                    </div>
                {/each}
            </div>
        </div>
    </section>

    <section id="navod" class="w-full border-b border-[var(--app-border)] py-14 sm:py-20 scroll-mt-16">
        <div class="max-w-5xl mx-auto px-5 sm:px-8 space-y-8">
            <div class="text-center space-y-2">
                <h2 class="text-2xl sm:text-3xl font-black tracking-tight {isLight ? 'text-slate-900' : 'text-white'}">
                    Jak aplikaci nainstalovat
                </h2>
                <p class="text-[14px] sm:text-[15px] font-medium text-[var(--app-text-muted)]">
                    Student+ není v obchodě Google Play — instalace z APK zabere jen chvilku
                </p>
            </div>

            <ol class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <li class="surface-card rounded-2xl p-5 sm:p-6 flex items-start gap-4">
                    <div class="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset {isLight ? 'bg-sky-500/10 text-sky-600 ring-sky-500/20' : 'bg-sky-500/12 text-sky-400 ring-sky-400/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" x2="12" y1="15" y2="3" />
                        </svg>
                    </div>
                    <div class="space-y-1 min-w-0">
                        <span class="block text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-subtle)]">Krok 1</span>
                        <h3 class="text-[15px] font-black {isLight ? 'text-slate-900' : 'text-white'}">Stáhni soubor APK</h3>
                        <p class="text-[13px] leading-relaxed text-[var(--app-text-muted)]">
                            Klepni nahoře na <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Stáhnout Student+</strong>. Pokud prohlížeč zobrazí <em>„Soubor může být škodlivý“</em>, potvrď <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Přesto stáhnout</strong>.
                        </p>
                    </div>
                </li>

                <li class="surface-card rounded-2xl p-5 sm:p-6 flex items-start gap-4">
                    <div class="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset {isLight ? 'bg-sky-500/10 text-sky-600 ring-sky-500/20' : 'bg-sky-500/12 text-sky-400 ring-sky-400/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
                        </svg>
                    </div>
                    <div class="space-y-1 min-w-0">
                        <span class="block text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-subtle)]">Krok 2</span>
                        <h3 class="text-[15px] font-black {isLight ? 'text-slate-900' : 'text-white'}">Otevři stažený soubor</h3>
                        <p class="text-[13px] leading-relaxed text-[var(--app-text-muted)]">
                            Po stažení klepni na <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Otevřít</strong> v horní liště (nebo najdi soubor v aplikaci <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Soubory → Stažené</strong>).
                        </p>
                    </div>
                </li>

                <li class="surface-card rounded-2xl p-5 sm:p-6 flex items-start gap-4">
                    <div class="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset {isLight ? 'bg-sky-500/10 text-sky-600 ring-sky-500/20' : 'bg-sky-500/12 text-sky-400 ring-sky-400/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="21" x2="14" y1="4" y2="4" />
                            <line x1="10" x2="3" y1="4" y2="4" />
                            <line x1="21" x2="12" y1="12" y2="12" />
                            <line x1="8" x2="3" y1="12" y2="12" />
                            <line x1="21" x2="16" y1="20" y2="20" />
                            <line x1="12" x2="3" y1="20" y2="20" />
                            <line x1="14" x2="14" y1="2" y2="6" />
                            <line x1="8" x2="8" y1="10" y2="14" />
                            <line x1="16" x2="16" y1="18" y2="22" />
                        </svg>
                    </div>
                    <div class="space-y-1 min-w-0">
                        <span class="block text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-subtle)]">Krok 3 · jen poprvé</span>
                        <h3 class="text-[15px] font-black {isLight ? 'text-slate-900' : 'text-white'}">
                            Povol instalaci z prohlížeče
                        </h3>
                        <p class="text-[13px] leading-relaxed text-[var(--app-text-muted)]">
                            Pokud telefon požádá o oprávnění, klepni na <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Nastavení</strong>, zapni <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Povolit z tohoto zdroje</strong> a vrať se zpět.
                        </p>
                    </div>
                </li>

                <li class="surface-card rounded-2xl p-5 sm:p-6 flex items-start gap-4">
                    <div class="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset {isLight ? 'bg-sky-500/10 text-sky-600 ring-sky-500/20' : 'bg-sky-500/12 text-sky-400 ring-sky-400/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                            <path d="m9 12 2 2 4-4" />
                        </svg>
                    </div>
                    <div class="space-y-1 min-w-0">
                        <span class="block text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-subtle)]">Krok 4</span>
                        <h3 class="text-[15px] font-black {isLight ? 'text-slate-900' : 'text-white'}">Potvrď instalaci (Google Play Protect)</h3>
                        <p class="text-[13px] leading-relaxed text-[var(--app-text-muted)]">
                            Klepni na <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Instalovat</strong>. Pokud vyskočí okno <strong class="{isLight ? 'text-slate-900' : 'text-white'}">„Doporučujeme kontrolu aplikace“</strong> (<em>„Play Protect tuto aplikaci nezná“</em>), klepni klidně na <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Zkontrolovat aplikaci</strong> (kontrola projde za pár sekund), nebo rozbal <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Další podrobnosti → Instalovat bez kontroly</strong> (u starších Androidů <em>Přesto nainstalovat</em>). Další aktualizace už si aplikace stáhne sama.
                        </p>
                    </div>
                </li>
            </ol>

            <div class="max-w-3xl mx-auto surface-card rounded-2xl p-5 flex items-start gap-4">
                <div class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ring-1 ring-inset {isLight ? 'bg-sky-500/10 text-sky-600 ring-sky-500/20' : 'bg-sky-500/12 text-sky-400 ring-sky-400/25'}">
                    <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M12 16v-4" />
                        <path d="M12 8h.01" />
                    </svg>
                </div>
                <div class="space-y-3 min-w-0 flex-1">
                    <p class="text-[13px] leading-relaxed text-[var(--app-text-muted)]">
                        <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Varování při instalaci jsou neškodná:</strong> Student+ není nahraný v Google Play, takže Android u každé aplikace z internetu zobrazí obecné upozornění (<em>„Soubor může být škodlivý“</em> nebo <em>„Doporučujeme kontrolu aplikace“</em>). APK pochází přímo z oficiálních vydání a zdrojový kód je veřejně dostupný na <a href={repoUrl} target="_blank" rel="noopener noreferrer" data-direct-link class="underline hover:text-[var(--app-text)]">GitHubu</a>.
                    </p>

                    <div>
                        <button
                            type="button"
                            aria-expanded={showTroubleshoot}
                            onclick={() => { haptic('tick'); showTroubleshoot = !showTroubleshoot; }}
                            class="text-[13px] font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">
                                <circle cx="12" cy="12" r="10" />
                                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                                <path d="M12 17h.01" />
                            </svg>
                            <span>Nejde nainstalovat? Časté řešení a rodičovská kontrola</span>
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" class="transition-transform duration-150 {showTroubleshoot ? 'rotate-180' : ''}">
                                <polyline points="6 9 12 15 18 9" />
                            </svg>
                        </button>

                        {#if showTroubleshoot}
                            <ul transition:slide={{ duration: 150 }} class="mt-2.5 space-y-1.5 text-[13px] leading-relaxed text-[var(--app-text-muted)] list-disc pl-5">
                                <li><strong class="{isLight ? 'text-slate-900' : 'text-white'}">Samsung:</strong> v <em>Nastavení → Zabezpečení a soukromí</em> dočasně vypni <em>Automatické blokování (Auto Blocker)</em>.</li>
                                <li><strong class="{isLight ? 'text-slate-900' : 'text-white'}">Odkaz z Messengeru / Instagramu / Discordu:</strong> klepni na tři tečky v rohu a zvol <em>Otevřít v prohlížeči</em> (Chrome).</li>
                                <li><strong class="{isLight ? 'text-slate-900' : 'text-white'}">„Aplikace nebyla nainstalována“:</strong> zkontroluj volné místo v telefonu nebo odinstaluj velmi starou testovací verzi.</li>
                                <li>
                                    <strong class="{isLight ? 'text-slate-900' : 'text-white'}">Rodičovská kontrola (Family Link):</strong>
                                    instalace mimo Google Play bývá zablokovaná —
                                    <button
                                        type="button"
                                        onclick={() => { haptic('tick'); showFamilyLinkModal = true; }}
                                        class="font-bold text-sky-400 hover:text-sky-300 underline underline-offset-2 transition-colors"
                                    >
                                        otevřít návod pro rodiče
                                    </button>.
                                </li>
                            </ul>
                        {/if}
                    </div>
                </div>
            </div>
        </div>
    </section>

    {#if latest}
        <section id="novinky" class="w-full border-b border-[var(--app-border)] bg-[var(--app-surface-sub)] py-14 sm:py-16 scroll-mt-16">
            <div class="max-w-3xl mx-auto px-5 sm:px-8 space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="text-xl sm:text-2xl font-black tracking-tight {isLight ? 'text-slate-900' : 'text-white'}">
                            Co je nového ve verzi v{latest.version}
                        </h2>
                        {#if latest.publishedAt}
                            <p class="text-[12.5px] font-semibold text-[var(--app-text-subtle)] mt-0.5">
                                Vydáno {formatDate(latest.publishedAt)}
                            </p>
                        {/if}
                    </div>
                    <a
                        href={latest.releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-direct-link
                        class="btn btn-secondary btn-xs"
                    >
                        GitHub Release ↗
                    </a>
                </div>

                {#if latestChangelogLines.length > 0}
                    <div class="surface-card rounded-2xl p-5 sm:p-6 space-y-2 text-[13.5px] leading-relaxed text-[var(--app-text-muted)]">
                        {#each latestChangelogLines as entry}
                            {#if entry.kind === 'heading'}
                                <p class="font-bold text-[12.5px] {isLight ? 'text-slate-900' : 'text-white'} pt-1.5 first:pt-0">
                                    {#each entry.segments as seg}{seg.text}{/each}
                                </p>
                            {:else if entry.kind === 'bullet'}
                                <div class="flex items-start gap-2">
                                    <span class="mt-2 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0"></span>
                                    <span>
                                        {#each entry.segments as seg}{#if seg.bold}<strong class="font-bold {isLight ? 'text-slate-900' : 'text-white'}">{seg.text}</strong>{:else}{seg.text}{/if}{/each}
                                    </span>
                                </div>
                            {:else}
                                <p>
                                    {#each entry.segments as seg}{#if seg.bold}<strong class="font-bold {isLight ? 'text-slate-900' : 'text-white'}">{seg.text}</strong>{:else}{seg.text}{/if}{/each}
                                </p>
                            {/if}
                        {/each}
                    </div>
                {/if}

                {#if olderReleases.length > 0}
                    <div>
                        <button
                            type="button"
                            aria-expanded={showOlderReleases}
                            onclick={() => { haptic('tick'); showOlderReleases = !showOlderReleases; }}
                            class="text-[13px] font-bold text-[var(--app-text-muted)] hover:text-[var(--app-text)] inline-flex items-center gap-1 transition-colors"
                        >
                            <span>Starší verze ({olderReleases.length})</span>
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" class="transition-transform duration-150 {showOlderReleases ? 'rotate-180' : ''}">
                                <polyline points="6 9 12 15 18 9" />
                            </svg>
                        </button>

                        {#if showOlderReleases}
                            <div transition:slide={{ duration: 150 }} class="mt-3 surface-card rounded-2xl divide-y divide-[var(--app-border)] px-4">
                                {#each olderReleases as rel (rel.tag)}
                                    {@const relIsApk = rel.apkUrl.toLowerCase().endsWith('.apk')}
                                    <div class="py-3 flex items-center justify-between gap-3 text-[13px]">
                                        <span class="text-[var(--app-text-muted)] truncate">
                                            <strong class="{isLight ? 'text-slate-900' : 'text-white'}">v{rel.version}</strong>{#if rel.apkSize} · {formatBytes(rel.apkSize)}{/if}{#if rel.publishedAt} · {formatDate(rel.publishedAt)}{/if}
                                        </span>
                                        <a
                                            href={rel.apkUrl}
                                            target={relIsApk ? undefined : '_blank'}
                                            rel={relIsApk ? undefined : 'noopener noreferrer'}
                                            download={relIsApk ? (rel.apkName || '') : undefined}
                                            data-direct-link
                                            data-native-click
                                            onclick={() => haptic('tick')}
                                            class="font-bold text-sky-400 hover:text-sky-300 shrink-0"
                                        >
                                            Stáhnout
                                        </a>
                                    </div>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {/if}
            </div>
        </section>
    {/if}

    <footer class="w-full mt-auto">
        <div class="max-w-6xl mx-auto px-5 sm:px-8 py-8 pb-[calc(var(--sab)+2rem)] flex flex-wrap items-center justify-between gap-3 text-[12.5px] font-semibold text-[var(--app-text-subtle)]">
            <span>Student+ · Open-source aplikace pro Bakaláře a EduPage</span>
            <div class="flex items-center gap-3">
                <a href="/demo" class="hover:text-[var(--app-text)] transition-colors">Demo</a>
                <span>·</span>
                <a href={isLoggedIn ? '/dashboard' : '/'} class="hover:text-[var(--app-text)] transition-colors">Webová verze</a>
                <span>·</span>
                <a href={repoUrl} target="_blank" rel="noopener noreferrer" data-direct-link class="hover:text-[var(--app-text)] transition-colors">GitHub</a>
            </div>
        </div>
    </footer>
</div>

{#if showFamilyLinkModal}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9400]"
        onclick={() => { haptic('tick'); showFamilyLinkModal = false; }}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={() => { haptic('tick'); showFamilyLinkModal = false; }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="family-link-modal-title"
            tabindex="-1"
            class="relative w-full max-w-md sm:max-w-lg max-h-[90dvh] overflow-y-auto no-scrollbar {modalSheetClass(isLight, isAmoled)} p-5 sm:p-6 pb-[calc(var(--sab)+1.25rem)] sm:pb-6 flex flex-col gap-4 rounded-t-[28px] sm:rounded-[28px] transform-gpu"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(isLight)} -mt-1"></div>

            <div class="flex items-start justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 icon-squircle flex items-center justify-center shrink-0 ring-1 ring-inset {isLight ? 'bg-blue-500/12 text-blue-600 ring-blue-500/25' : 'bg-blue-500/16 text-blue-400 ring-blue-400/25'}">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>
                    </div>
                    <div class="min-w-0">
                        <h2 id="family-link-modal-title" class="text-[17px] sm:text-[18px] font-black tracking-tight leading-tight">
                            Rodičovská kontrola
                        </h2>
                        <p class="text-[11.5px] font-medium mt-0.5 {isLight ? 'text-zinc-500' : 'text-white/50'}">
                            Návod pro rodiče · Google Family Link
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Zavřít"
                    onclick={() => { haptic('tick'); showFamilyLinkModal = false; }}
                    class={modalCloseBtnClass(isLight)}
                >
                    ✕
                </button>
            </div>

            <p class="text-[12.5px] leading-relaxed {isLight ? 'text-zinc-600' : 'text-white/65'}">
                Pokud má telefon zapnutou rodičovskou kontrolu, Android zablokuje instalaci aplikací mimo Google Play (zobrazí se <em>„Tato akce není povolena“</em> nebo je zašedlá volba <em>Povolit z tohoto zdroje</em>).
            </p>

            <div class="space-y-2.5 text-[12.5px] leading-relaxed">
                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {isLight ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-blue-500/15 {isLight ? 'text-blue-600' : 'text-blue-400'} font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">1</span>
                    <div>
                        <p class="font-bold {isLight ? 'text-zinc-900' : 'text-white'}">Otevřete Family Link na telefonu rodiče</p>
                        <p class="mt-0.5">Spusťte aplikaci <em>Family Link</em> (nebo web <em>familylink.google.com</em>) a vyberte profil dítěte.</p>
                    </div>
                </div>

                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {isLight ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-blue-500/15 {isLight ? 'text-blue-600' : 'text-blue-400'} font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">2</span>
                    <div>
                        <p class="font-bold {isLight ? 'text-zinc-900' : 'text-white'}">Přejděte do nastavení zařízení</p>
                        <p class="mt-0.5">Klepněte na <em>Ovládací prvky → Zařízení</em> a vyberte telefon dítěte.</p>
                    </div>
                </div>

                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {isLight ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-blue-500/15 {isLight ? 'text-blue-600' : 'text-blue-400'} font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">3</span>
                    <div>
                        <p class="font-bold {isLight ? 'text-zinc-900' : 'text-white'}">Povolte instalaci z neznámých zdrojů</p>
                        <p class="mt-0.5">Zapněte přepínač <em>Aplikace z neznámých zdrojů</em> (<em>Apps from unknown sources</em>).</p>
                    </div>
                </div>

                <div class="p-3.5 rounded-2xl ring-1 ring-inset flex gap-3 {isLight ? 'bg-white/90 text-zinc-600 ring-black/[0.07]' : 'bg-white/[0.04] text-white/70 ring-white/[0.08]'}">
                    <span class="w-6 h-6 rounded-lg bg-blue-500/15 {isLight ? 'text-blue-600' : 'text-blue-400'} font-black text-[12px] flex items-center justify-center shrink-0 mt-0.5">4</span>
                    <div>
                        <p class="font-bold {isLight ? 'text-zinc-900' : 'text-white'}">Dokončete instalaci Student+</p>
                        <p class="mt-0.5">Na telefonu dítěte otevřete stažený soubor APK a klepněte na <em>Instalovat</em>. Přepínač můžete poté klidně zase vypnout (aplikace zůstane fungovat; jen pro případnou ruční aktualizaci by se na chvíli povolil znovu).</p>
                    </div>
                </div>
            </div>

            <div class="p-3.5 rounded-2xl ring-1 ring-inset space-y-2.5 text-[12px] leading-relaxed {isLight ? 'bg-amber-50/90 text-amber-900 ring-amber-500/25' : 'bg-amber-500/10 text-amber-200/90 ring-amber-500/25'}">
                <div class="flex items-start gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="shrink-0 mt-0.5 {isLight ? 'text-amber-600' : 'text-amber-400'}"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>
                    <p>
                        <strong class="{isLight ? 'text-amber-950' : 'text-amber-200'}">Nechcete instalaci APK povolovat?</strong>
                        Nouzově lze použít <a href="/" class="underline font-bold">webovou verzi (PWA)</a>, ale počítejte s omezeními: <strong>nechodí notifikace</strong> na nové známky a zprávy, chybí <strong>widget rozvrhu na plochu</strong> a offline režim je omezený. Pro plný zážitek jednoznačně doporučujeme klasickou aplikaci (APK).
                    </p>
                </div>
                {#if deferredInstallPrompt && !pwaInstalled}
                    <button
                        type="button"
                        onclick={installPwa}
                        class="btn btn-secondary btn-sm w-full"
                    >
                        Přesto nainstalovat jen jako PWA
                    </button>
                {/if}
            </div>

            <button
                type="button"
                onclick={() => { haptic('tick'); showFamilyLinkModal = false; }}
                class="btn btn-primary btn-lg w-full"
            >
                Rozumím
            </button>
        </div>
    </div>
{/if}
