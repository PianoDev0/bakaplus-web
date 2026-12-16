export type InlineNode =
    | { type: 'text'; value: string }
    | { type: 'bold'; children: InlineNode[] }
    | { type: 'italic'; children: InlineNode[] }
    | { type: 'underline'; children: InlineNode[] }
    | { type: 'strike'; children: InlineNode[] }
    | { type: 'spoiler'; children: InlineNode[] }
    | { type: 'code'; value: string }
    | { type: 'link'; url: string };

export type BlockNode =
    | { type: 'paragraph'; children: InlineNode[] }
    | { type: 'quote'; children: InlineNode[] }
    | { type: 'codeblock'; lang: string; value: string };

const ESCAPABLE_RE = /^[\\*_~`|>#\[\]()+\-!]/;
const URL_RE = /^https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*/i;
const WORD_CHAR_RE = /[0-9A-Za-zÀ-ž]/;

function isWordChar(ch: string | undefined): boolean {
    return Boolean(ch && WORD_CHAR_RE.test(ch));
}

function isWhitespace(ch: string | undefined): boolean {
    return !ch || /\s/.test(ch);
}

function pushText(out: InlineNode[], chunk: string) {
    if (!chunk) return;
    const prev = out[out.length - 1];
    if (prev && prev.type === 'text') {
        prev.value += chunk;
    } else {
        out.push({ type: 'text', value: chunk });
    }
}

function findClosingDelimiter(src: string, start: number, delim: string): number {
    let i = start;
    while (i <= src.length - delim.length) {
        if (src[i] === '\\' && i + 1 < src.length && ESCAPABLE_RE.test(src[i + 1])) {
            i += 2;
            continue;
        }
        if (src[i] === '`') {
            const closeCode = src.indexOf('`', i + 1);
            if (closeCode !== -1) {
                i = closeCode + 1;
                continue;
            }
        }
        if (src.startsWith(delim, i)) {
            const before = i > 0 ? src[i - 1] : '';
            const after = i + delim.length < src.length ? src[i + delim.length] : '';
            const validClose = !isWhitespace(before);
            const underscoreWordBreak = delim === '_' && isWordChar(after);
            if (validClose && !underscoreWordBreak && i > start) {
                return i;
            }
        }
        i += 1;
    }
    return -1;
}

const DELIMITERS: Array<{
    delim: string;
    type: 'bold_italic' | 'bold' | 'italic' | 'underline' | 'strike' | 'spoiler';
}> = [
    { delim: '***', type: 'bold_italic' },
    { delim: '**', type: 'bold' },
    { delim: '__', type: 'underline' },
    { delim: '~~', type: 'strike' },
    { delim: '||', type: 'spoiler' },
    { delim: '*', type: 'italic' },
    { delim: '_', type: 'italic' }
];

export function parseInline(src: string): InlineNode[] {
    const out: InlineNode[] = [];
    let i = 0;

    while (i < src.length) {
        const ch = src[i];

        if (ch === '\\' && i + 1 < src.length && ESCAPABLE_RE.test(src[i + 1])) {
            pushText(out, src[i + 1]);
            i += 2;
            continue;
        }

        if (ch === '`') {
            const closeIdx = src.indexOf('`', i + 1);
            if (closeIdx > i + 1 && !src.slice(i + 1, closeIdx).includes('\n')) {
                out.push({ type: 'code', value: src.slice(i + 1, closeIdx) });
                i = closeIdx + 1;
                continue;
            }
            pushText(out, '`');
            i += 1;
            continue;
        }

        if ((ch === 'h' || ch === 'H') && (src.startsWith('http://', i) || src.startsWith('https://', i) || /^https?:\/\//i.test(src.slice(i, i + 8)))) {
            const urlMatch = URL_RE.exec(src.slice(i));
            if (urlMatch) {
                let rawUrl = urlMatch[0];
                rawUrl = rawUrl.replace(/[.,!?;:]+$/, '');
                out.push({ type: 'link', url: rawUrl });
                i += rawUrl.length;
                continue;
            }
        }

        let matchedDelim = false;
        for (const rule of DELIMITERS) {
            const { delim, type } = rule;
            if (!src.startsWith(delim, i)) continue;

            const afterOpen = i + delim.length < src.length ? src[i + delim.length] : '';
            if (isWhitespace(afterOpen)) continue;
            if (delim === '_' && isWordChar(i > 0 ? src[i - 1] : '')) continue;

            const closeIdx = findClosingDelimiter(src, i + delim.length, delim);
            if (closeIdx === -1) continue;

            const inner = src.slice(i + delim.length, closeIdx);
            const children = parseInline(inner);
            if (type === 'bold_italic') {
                out.push({ type: 'bold', children: [{ type: 'italic', children }] });
            } else {
                out.push({ type, children });
            }
            i = closeIdx + delim.length;
            matchedDelim = true;
            break;
        }
        if (matchedDelim) continue;

        pushText(out, ch);
        i += 1;
    }

    return out;
}

export function parseQeroMarkdown(raw: string, compact = false): BlockNode[] {
    const src = String(raw || '').replace(/\r\n?/g, '\n');
    if (compact) {
        return [{ type: 'paragraph', children: parseInline(src) }];
    }

    const blocks: BlockNode[] = [];
    const lines = src.split('\n');
    let paraLines: string[] = [];

    const flushPara = () => {
        if (paraLines.length === 0) return;
        blocks.push({ type: 'paragraph', children: parseInline(paraLines.join('\n')) });
        paraLines = [];
    };

    let idx = 0;
    while (idx < lines.length) {
        const line = lines[idx];

        const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(line.trimEnd());
        if (fenceMatch) {
            let endIdx = idx + 1;
            while (endIdx < lines.length && lines[endIdx].trimEnd() !== '```') {
                endIdx += 1;
            }
            if (endIdx < lines.length) {
                flushPara();
                blocks.push({
                    type: 'codeblock',
                    lang: fenceMatch[1] || '',
                    value: lines.slice(idx + 1, endIdx).join('\n')
                });
                idx = endIdx + 1;
                continue;
            }
        }

        if (/^>\s?/.test(line)) {
            flushPara();
            const quoteLines: string[] = [line.replace(/^>\s?/, '')];
            while (idx + 1 < lines.length && /^>\s?/.test(lines[idx + 1])) {
                idx += 1;
                quoteLines.push(lines[idx].replace(/^>\s?/, ''));
            }
            blocks.push({ type: 'quote', children: parseInline(quoteLines.join('\n')) });
            idx += 1;
            continue;
        }

        paraLines.push(line);
        idx += 1;
    }

    flushPara();
    return blocks;
}
