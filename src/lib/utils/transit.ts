import type { TransitConfig } from '$lib/store.svelte';

export function shortStop(name: string): string {
    return String(name || '').replace(/,aut\.nádr\.?/i, ' aut. nádr.').trim();
}

export function formatTransitTime(iso: string): string {
    if (!iso) return '--:--';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
}

export function getCountdownInfo(iso: string, nowMs: number): { text: string; departed: boolean } {
    if (!iso) return { text: '', departed: false };
    const ts = new Date(iso).getTime();
    if (isNaN(ts)) return { text: '', departed: false };
    const diffMin = Math.floor(ts / 60000) - Math.floor(nowMs / 60000);
    if (diffMin < 0) {
        const ago = Math.abs(diffMin);
        return { text: ago < 60 ? `odjel před ${ago} min` : 'odjel', departed: true };
    }
    if (diffMin === 0) return { text: 'nyní', departed: false };
    if (diffMin < 60) return { text: `za ${diffMin} min`, departed: false };
    const totalHours = Math.floor(diffMin / 60);
    if (totalHours >= 24) {
        const d = Math.floor(totalHours / 24);
        const h = totalHours % 24;
        return { text: h > 0 ? `za ${d}d ${h}h` : `za ${d}d`, departed: false };
    }
    const m = diffMin % 60;
    return { text: m > 0 ? `za ${totalHours}h ${m}m` : `za ${totalHours}h`, departed: false };
}

export function legDurationMin(startIso: string, endIso: string): number {
    const s = new Date(startIso).getTime();
    const e = new Date(endIso).getTime();
    if (isNaN(s) || isNaN(e) || e <= s) return 1;
    return Math.max(1, Math.round((e - s) / 60000));
}

export function buildTransitTriggerKey(cfg: TransitConfig, transitMode: string, targetIso: string): string {
    if (!cfg.fromStop?.id || !cfg.toStop?.id) return '';
    return `${cfg.fromStop.id}|${cfg.toStop.id}|${cfg.useTimetableEnd}|${cfg.lunchMinutes}|${cfg.morningEnabled}|${cfg.morningBufferMinutes}|${cfg.morningFallbackTime}|${cfg.defaultMode}|${cfg.eveningSwitchMinutes}|${cfg.maxTransfers}|${cfg.maxResults}|${cfg.transportModes}|${cfg.skipLunchOnAfternoon}|${cfg.afternoonBufferMinutes}|${(cfg.noLunchDays || []).join(',')}|${transitMode}|${targetIso.slice(0, 16)}`;
}
