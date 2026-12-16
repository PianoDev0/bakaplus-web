
const stripHtmlRegex = /<[^>]*>?/gm;

function normalizeText(str: unknown): string {
	if (!str) return '';
	return String(str)
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
}

function scheduleIdle(cb: (deadline?: { timeRemaining: () => number }) => void) {
	if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
		(window as any).requestIdleCallback(cb, { timeout: 400 });
	} else {
		setTimeout(() => cb({ timeRemaining: () => 4 }), 16);
	}
}

class BackgroundWorkerEngine {
	run<T = any>(type: string, payload: any): Promise<T | null> {
		if (typeof window === 'undefined') return Promise.resolve(null);

		if (type === 'INDEX_MESSAGES') {
			const list: any[] = Array.isArray(payload?.messages) ? payload.messages : [];
			if (list.length === 0) return Promise.resolve({} as unknown as T);

			return new Promise<T | null>((resolve) => {
				const indexed: Record<string, { plainPreview: string; searchKey: string; ts: number }> = {};
				let i = 0;

				const processSlice = (deadline?: { timeRemaining: () => number }) => {
					const start = performance.now();
					while (i < list.length) {
						const m = list[i++];
						if (m && m.id) {
							const plainText = String(m.text || '')
								.replace(stripHtmlRegex, ' ')
								.replace(/\s+/g, ' ')
								.trim();
							const searchKey = normalizeText(
								(m.title || '') + ' ' + (m.sender || '') + ' ' + plainText
							);
							const ts = new Date(m.sentDate || m.date || 0).getTime() || 0;
							indexed[m.id] = {
								plainPreview: plainText.slice(0, 220),
								searchKey,
								ts
							};
						}
						const budget = deadline ? deadline.timeRemaining() : 3 - (performance.now() - start);
						if (budget <= 1 && i < list.length) {
							scheduleIdle(processSlice);
							return;
						}
					}
					resolve(indexed as unknown as T);
				};

				scheduleIdle(processSlice);
			});
		}

		if (type === 'FILTER_LIST') {
			const { items, query, keys, limit = 50 } = payload || {};
			const q = normalizeText(query || '').trim();
			const list: any[] = items || [];
			if (!q) return Promise.resolve(list.slice(0, limit) as unknown as T);

			const matched: any[] = [];
			for (let i = 0; i < list.length; i++) {
				const item = list[i];
				for (let k = 0; k < keys.length; k++) {
					const val = item[keys[k]];
					if (val && normalizeText(val).includes(q)) {
						matched.push(item);
						break;
					}
				}
				if (matched.length >= limit) break;
			}
			return Promise.resolve(matched as unknown as T);
		}

		return Promise.resolve(null);
	}
}

export const workerEngine = new BackgroundWorkerEngine();
