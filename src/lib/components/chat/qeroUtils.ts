import type { QeroStatus } from '$lib/qero/types';

export function parseQeroDate(raw: string | null | undefined): Date | null {
    if (!raw) return null;
    const trimmed = String(raw).trim();
    if (!trimmed) return null;
    const normalized = trimmed
        .replace(/^(\d{4}-\d{2}-\d{2})\s+/, '$1T')
        .replace(/\.(\d{3})\d+/, '.$1');
    const d = new Date(normalized);
    if (!isNaN(d.getTime())) return d;
    const fallback = new Date(trimmed);
    return isNaN(fallback.getTime()) ? null : fallback;
}

export function parseQeroTimestampMs(raw: string | null | undefined): number {
    const d = parseQeroDate(raw);
    return d ? d.getTime() : 0;
}

export function initials(name: string | null | undefined): string {
    const clean = String(name || '').trim();
    if (!clean) return '?';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

export function statusColorClass(status: QeroStatus | undefined | null): string {
    switch (status) {
        case 'ONLINE':
            return 'bg-emerald-500';
        case 'AWAY':
            return 'bg-amber-400';
        case 'BUSY':
            return 'bg-rose-500';
        default:
            return 'bg-zinc-500';
    }
}

export function statusLabel(status: QeroStatus | undefined | null): string {
    switch (status) {
        case 'ONLINE':
            return 'Online';
        case 'AWAY':
            return 'Nepřítomný';
        case 'BUSY':
            return 'Nerušit';
        default:
            return 'Offline';
    }
}

export function formatQeroTime(raw: string | null | undefined): string {
    const d = parseQeroDate(raw);
    if (!d) return '';
    return d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
}

export function formatQeroDayKey(raw: string | null | undefined): string {
    const d = parseQeroDate(raw);
    if (!d) return '';
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function formatQeroDayLabel(raw: string | null | undefined): string {
    const d = parseQeroDate(raw);
    if (!d) return '';
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yestKey = `${yest.getFullYear()}-${yest.getMonth() + 1}-${yest.getDate()}`;
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (key === todayKey) return 'Dnes';
    if (key === yestKey) return 'Včera';
    return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
}

export function isHttpUrl(val: string | null | undefined): boolean {
    if (!val) return false;
    return /^https?:\/\//i.test(val.trim());
}

export function parseQeroUserAgent(ua: string | null | undefined): {
    label: string;
    deviceType: 'mobile' | 'desktop';
} {
    const raw = String(ua || '').trim();
    if (!raw) return { label: 'Neznámé zařízení', deviceType: 'desktop' };

    let client = 'Prohlížeč';
    if (/BakaPlus|StudentPlus|Student\+|;\s*wv\)/i.test(raw)) {
        client = 'Android aplikace';
    } else if (/EdgA?\/|EdgiOS\//i.test(raw)) {
        client = 'Edge';
    } else if (/OPR\/|Opera/i.test(raw)) {
        client = 'Opera';
    } else if (/Firefox\/|FxiOS\//i.test(raw)) {
        client = 'Firefox';
    } else if (/Chrome\/|CriOS\//i.test(raw)) {
        client = 'Chrome';
    } else if (/Safari\//i.test(raw)) {
        client = 'Safari';
    }

    let os = '';
    let deviceType: 'mobile' | 'desktop' = 'desktop';
    if (/Android/i.test(raw)) {
        os = 'Android';
        deviceType = 'mobile';
    } else if (/iPhone|iPad|iPod/i.test(raw)) {
        os = 'iOS';
        deviceType = 'mobile';
    } else if (/Windows/i.test(raw)) {
        os = 'Windows';
    } else if (/Mac OS X|Macintosh/i.test(raw)) {
        os = 'macOS';
    } else if (/Linux/i.test(raw)) {
        os = 'Linux';
    }

    if (client === 'Android aplikace' && !os) {
        os = 'Android';
        deviceType = 'mobile';
    }

    return {
        label: os ? `${client} · ${os}` : client,
        deviceType
    };
}

export function formatQeroSessionDate(raw: string | null | undefined): string {
    const d = parseQeroDate(raw);
    if (!d) return '—';
    const time = d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yestKey = `${yest.getFullYear()}-${yest.getMonth() + 1}-${yest.getDate()}`;
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (key === todayKey) return `Dnes ${time}`;
    if (key === yestKey) return `Včera ${time}`;
    return `${d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })} ${time}`;
}
