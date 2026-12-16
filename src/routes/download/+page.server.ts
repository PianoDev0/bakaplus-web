import type { PageServerLoad } from './$types';

export interface ReleaseInfo {
    version: string;
    tag: string;
    releaseName: string;
    apkUrl: string;
    apkName: string | null;
    apkSize: number | null;
    downloadCount: number | null;
    releaseUrl: string;
    changelog: string;
    publishedAt: string | null;
    prerelease?: boolean;
    repoUrl?: string;
}

const DEFAULT_REPO_URL = 'https://github.com/PianoDev0/BakaPlus';

export const load: PageServerLoad = async ({ fetch }) => {
    const internalBase = (process.env.INTERNAL_API_BASE || 'http://127.0.0.1:8000').replace(/\/+$/, '');

    let latest: ReleaseInfo | null = null;
    let releases: ReleaseInfo[] = [];
    let repoUrl = DEFAULT_REPO_URL;

    const [latestRes, releasesRes] = await Promise.allSettled([
        fetch(`${internalBase}/api/app/latest-version`, {
            signal: AbortSignal.timeout(2500),
            headers: { Accept: 'application/json' }
        }),
        fetch(`${internalBase}/api/app/releases`, {
            signal: AbortSignal.timeout(2500),
            headers: { Accept: 'application/json' }
        })
    ]);

    if (latestRes.status === 'fulfilled' && latestRes.value.ok) {
        try {
            const payload = await latestRes.value.json();
            if (payload?.ok && payload.version) {
                latest = {
                    version: String(payload.version),
                    tag: String(payload.tag || `v${payload.version}`),
                    releaseName: String(payload.releaseName || payload.tag || `v${payload.version}`),
                    apkUrl: String(payload.apkUrl || `${DEFAULT_REPO_URL}/releases/latest`),
                    apkName: payload.apkName ? String(payload.apkName) : null,
                    apkSize: typeof payload.apkSize === 'number' ? payload.apkSize : null,
                    downloadCount: typeof payload.downloadCount === 'number' ? payload.downloadCount : null,
                    releaseUrl: String(payload.releaseUrl || `${DEFAULT_REPO_URL}/releases/latest`),
                    changelog: String(payload.changelog || ''),
                    publishedAt: payload.publishedAt ? String(payload.publishedAt) : null,
                    repoUrl: payload.repoUrl ? String(payload.repoUrl) : DEFAULT_REPO_URL
                };
                if (payload.repoUrl) repoUrl = String(payload.repoUrl);
            }
        } catch {}
    }

    if (releasesRes.status === 'fulfilled' && releasesRes.value.ok) {
        try {
            const payload = await releasesRes.value.json();
            if (payload?.ok && Array.isArray(payload.releases)) {
                releases = payload.releases.filter((r: any) => r && r.version);
                if (payload.repoUrl) repoUrl = String(payload.repoUrl);
            }
        } catch {}
    }

    if (!latest && releases.length > 0) {
        latest = releases[0];
    }
    if (releases.length === 0 && latest) {
        releases = [latest];
    }

    return {
        latest,
        releases,
        repoUrl
    };
};
