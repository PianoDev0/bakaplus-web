<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/state';
    import { app, API_BASE } from '$lib/store.svelte';
    import { haptic, waapiFade, waapiFadeOut } from '$lib/animationEngine';
    import {
        isNativeStudentPlusApp,
        detectAndroidBrowserSync,
        detectAndroidBrowserAsync
    } from '$lib/platform';

    const DISMISS_KEY = 'studentplus_android_banner_dismissed_at';
    const DISMISS_TTL_MS = 24 * 60 * 60 * 1000;
    const GITHUB_REPO = 'PianoDev0/BakaPlus';
    const DEFAULT_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
    const CACHE_KEY = 'bakaplus_latest_version';
    const CACHE_URL_KEY = 'bakaplus_apk_url';

    let visible = $state(false);
    let downloadUrl = $state(DEFAULT_RELEASE_URL);
    let versionTag = $state('');
    let domLightMode = $state(false);

    const isLight = $derived(app.lightMode || domLightMode);
    const isDashboardRoute = $derived(page.url.pathname.startsWith('/dashboard'));
    const isHiddenRoute = $derived(
        page.url.pathname.startsWith('/download') || page.url.pathname.startsWith('/demo')
    );

    function dismiss() {
        haptic('light');
        visible = false;
        try {
            localStorage.setItem(DISMISS_KEY, String(Date.now()));
        } catch {}
    }

    onMount(() => {
        if (isNativeStudentPlusApp()) return;

        let cancelled = false;
        let observer: MutationObserver | null = null;
        let shown = false;

        const initBanner = () => {
            if (cancelled || shown || isNativeStudentPlusApp()) return;

            try {
                const dismissedAt = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10);
                if (dismissedAt && Date.now() - dismissedAt < DISMISS_TTL_MS) {
                    return;
                }
            } catch {}

            shown = true;
            domLightMode = document.documentElement.classList.contains('light-mode');
            visible = true;

            observer = new MutationObserver(() => {
                domLightMode = document.documentElement.classList.contains('light-mode');
            });
            observer.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class']
            });

            let cachedVersion = '';
            let cachedUrl = '';
            try {
                cachedVersion = localStorage.getItem(CACHE_KEY) || '';
                cachedUrl = localStorage.getItem(CACHE_URL_KEY) || '';
            } catch {}

            if (cachedVersion) versionTag = cachedVersion;
            if (cachedUrl) downloadUrl = cachedUrl;

            void fetch(`${API_BASE}/api/app/latest-version`, { cache: 'no-store' })
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (cancelled || !data?.ok || !data.version) return;
                    const ver = String(data.version).trim().replace(/^v/i, '');
                    const url = String(data.apkUrl || data.releaseUrl || DEFAULT_RELEASE_URL);
                    versionTag = ver;
                    downloadUrl = url;
                    try {
                        localStorage.setItem(CACHE_KEY, ver);
                        localStorage.setItem(CACHE_URL_KEY, url);
                    } catch {}
                })
                .catch(() => {});
        };

        if (detectAndroidBrowserSync()) {
            initBanner();
        } else {
            void detectAndroidBrowserAsync().then((isAndroid) => {
                if (isAndroid) initBanner();
            });
        }

        return () => {
            cancelled = true;
            observer?.disconnect();
        };
    });
</script>

{#if visible && !isHiddenRoute}
    <div
        data-no-swipe
        role="region"
        aria-label="Stáhnout Android aplikaci Student+"
        style="top: {isDashboardRoute
            ? 'calc(max(0.5rem, calc(env(safe-area-inset-top) + 0.25rem)) + 58px)'
            : 'calc(env(safe-area-inset-top) + 0.65rem)'};"
        class="fixed left-3 right-3 z-[6200] max-w-md mx-auto pointer-events-auto"
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            class="rounded-2xl p-3 border border-[var(--app-border)] bg-[var(--app-bar-bg)] text-[var(--app-text)] shadow-xl flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3 {isLight
                ? 'shadow-slate-900/10'
                : 'shadow-black/50'}"
        >
            <div class="flex items-start gap-2.5 min-w-0 sm:flex-1 sm:items-center">
                <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25 flex items-center justify-center shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                        <path d="M12 18h.01" />
                    </svg>
                </div>

                <div class="flex-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <p class="text-[13px] font-black leading-snug">
                            Stáhni si aplikaci Student+
                        </p>
                        {#if versionTag}
                            <span class="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-indigo-500/15 text-indigo-400 shrink-0">
                                v{versionTag}
                            </span>
                        {/if}
                    </div>
                    <p class="text-[11.5px] font-semibold leading-snug mt-0.5 text-[var(--app-text-muted)]">
                        Notifikace, widget rozvrhu a plynulejší chod
                    </p>
                </div>

                <button
                    type="button"
                    aria-label="Zavřít upozornění"
                    onclick={dismiss}
                    class="sm:hidden w-8 h-8 rounded-lg text-base font-bold flex items-center justify-center shrink-0 -mr-0.5 -mt-0.5 active:scale-95 transition-transform {isLight
                        ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        : 'bg-white/10 text-white/70 hover:bg-white/15'}"
                >
                    ×
                </button>
            </div>

            <div class="flex items-center gap-1.5 sm:shrink-0">
                <a
                    href="/download"
                    data-direct-link
                    data-native-click
                    onclick={() => haptic('tick')}
                    class="w-full sm:w-auto min-h-[38px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-black inline-flex items-center justify-center active:scale-95 transition-transform shadow-sm shadow-indigo-600/25"
                >
                    Stáhnout
                </a>
                <button
                    type="button"
                    aria-label="Zavřít upozornění"
                    onclick={dismiss}
                    class="hidden sm:flex w-9 h-9 rounded-xl text-base font-bold items-center justify-center active:scale-95 transition-transform {isLight
                        ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        : 'bg-white/10 text-white/70 hover:bg-white/15'}"
                >
                    ×
                </button>
            </div>
        </div>
    </div>
{/if}
