export interface TextSegment {
    bold: boolean;
    text: string;
}

export interface ChangelogEntry {
    kind: 'heading' | 'bullet' | 'text';
    text: string;
    segments: TextSegment[];
}

const stripHtmlRegex = /<[^>]*>?/gm;

export function removeDiacritics(str: string): string {
    if (!str) return '';
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeSearch(str: unknown): string {
    if (!str) return '';
    return removeDiacritics(String(str)).toLowerCase();
}

export function stripHtml(html: string): string {
    if (!html) return '';
    return html
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(stripHtmlRegex, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function htmlToPlainText(html: string): string {
    if (!html) return '';
    return html
        .replace(/<br\s*[\/]?>/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<\/div>/gi, '\n')
        .replace(/<\/li>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<tr[^>]*>/gi, '\n')
        .replace(/<\/td>/gi, '\t')
        .replace(stripHtmlRegex, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function isDarkColorRgb(r: number, g: number, b: number): boolean {
    return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
}

function linkifyKomensHtml(html: string): string {
    const parts = html.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>)/gi);
    return parts
        .map((part) => {
            if (!part || part.startsWith('<')) return part;
            return part.replace(/https?:\/\/[^\s<>"')]+/gi, (match) => {
                const url = match.replace(/[.,!?;:]+$/, '');
                const trail = match.slice(url.length);
                const safeHref = url.replace(/"/g, '&quot;');
                return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="underline text-blue-400 break-all">${url}</a>${trail}`;
            });
        })
        .join('');
}

export function cleanKomensHtml(rawHtml: string, isLightMode: boolean): string {
    if (!rawHtml) return '';
    const cleaned = isLightMode
        ? rawHtml
        : rawHtml
              .replace(/color\s*:\s*rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)/gi, (full, r, g, b) =>
                  isDarkColorRgb(Number(r), Number(g), Number(b)) ? 'color: inherit' : full
              )
              .replace(/color\s*:\s*#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi, (full, hex) => {
                  const h = hex.length === 3
                      ? hex.split('').map((c: string) => c + c).join('')
                      : hex.slice(0, 6);
                  const r = parseInt(h.slice(0, 2), 16);
                  const g = parseInt(h.slice(2, 4), 16);
                  const b = parseInt(h.slice(4, 6), 16);
                  return isDarkColorRgb(r, g, b) ? 'color: inherit' : full;
              })
              .replace(/color\s*:\s*(?:black|windowtext)\b/gi, 'color: inherit')
              .replace(/color\s*=\s*["'](?:#(?:000000|000|111111|111|222222|222|333333|333)|black|windowtext)["']/gi, 'color="inherit"')
              .replace(/background(?:-color)?\s*:\s*(?:#(?:ffffff|fff|f8f9fa|f3f4f6|ffffff[0-9a-f]{2})|white|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)|rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*1\s*\))/gi, 'background: transparent')
              .replace(/bgcolor\s*=\s*["'](?:#(?:ffffff|fff)|white)["']/gi, 'bgcolor="transparent"');
    return linkifyKomensHtml(cleaned);
}

export function dedupeSchools(raw: any): any[] {
    const unique = new Map();
    for (const s of Array.isArray(raw) ? raw : []) {
        if (!s?.Url) continue;
        const clean = String(s.Url).replace(/\/+$/, '').toLowerCase();
        if (!unique.has(clean)) unique.set(clean, { ...s, Url: clean });
    }
    return Array.from(unique.values());
}

export function filterSchools(schools: any[], query: string, selectedBaseUrl: string, limit = 12): any[] {
    if (!query || query.length <= 2 || selectedBaseUrl) return [];
    const keywords = normalizeSearch(query).split(/\s+/).filter(Boolean);
    if (keywords.length === 0) return [];
    return schools
        .filter((s: any) => {
            const base = normalizeSearch(`${s.Name || ''} ${s.City || ''}`);
            return keywords.every((kw) => base.includes(kw));
        })
        .slice(0, limit);
}

function splitBoldSegments(text: string): TextSegment[] {
    const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
    return parts.map((part) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return { bold: true, text: part.slice(2, -2) };
        }
        return { bold: false, text: part };
    });
}

export function parseChangelog(raw: string): ChangelogEntry[] {
    if (!raw) return [];
    return raw
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line): ChangelogEntry => {
            const mdHeadingMatch = line.match(/^#{1,4}\s+(.+)$/);
            if (mdHeadingMatch) {
                const clean = mdHeadingMatch[1].replace(/\*\*/g, '').replace(/:$/, '').trim();
                return { kind: 'heading', text: clean, segments: [{ bold: true, text: clean }] };
            }
            const boldHeadingMatch = line.match(/^\*\*(.+?)\*\*:?$/);
            if (boldHeadingMatch) {
                const clean = boldHeadingMatch[1].replace(/:$/, '').trim();
                return { kind: 'heading', text: clean, segments: [{ bold: true, text: clean }] };
            }
            const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
            if (bulletMatch) {
                const rawBullet = bulletMatch[1].trim();
                return {
                    kind: 'bullet',
                    text: rawBullet.replace(/\*\*(.+?)\*\*/g, '$1').trim(),
                    segments: splitBoldSegments(rawBullet)
                };
            }
            return {
                kind: 'text',
                text: line.replace(/\*\*(.+?)\*\*/g, '$1').trim(),
                segments: splitBoldSegments(line)
            };
        });
}
