export interface SubjectMeta {
    bg: string;
    text: string;
    ring: string;
    dot: string;
    iconPath: string;
}

const ICONS = {
    calculator:
        'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5.97 4.06L14.09 6l1.41 1.41L16.91 6l1.06 1.06-1.41 1.41 1.41 1.41-1.06 1.06-1.41-1.4-1.41 1.41-1.06-1.06 1.41-1.41-1.41-1.42zm-6.78.66h5v1.5h-5v-1.5zM11.5 16h-2v2H8v-2H6v-1.5h2v-2h1.5v2h2V16zm6.5 1.25h-5v-1.5h5v1.5zm0-2.5h-5v-1.5h5v1.5z',
    history:
        'M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    globe:
        'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
    leaf:
        'M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z',
    code:
        'M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z',
    activity:
        'M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7',
    map:
        'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z',
    book:
        'M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z'
};

export function getSubjectMeta(subjectName: string, lightMode: boolean): SubjectMeta {
    const n = (subjectName || '').toLowerCase();
    if (n.includes('mat') || n.includes('fyz')) {
        return { bg: 'bg-blue-500/16', text: lightMode ? 'text-blue-600' : 'text-blue-400', ring: 'ring-blue-500/20', dot: 'bg-blue-400', iconPath: ICONS.calculator };
    }
    if (n.includes('čes') || n.includes('lit') || n.includes('jazyk')) {
        return { bg: 'bg-rose-500/16', text: lightMode ? 'text-rose-600' : 'text-rose-400', ring: 'ring-rose-500/20', dot: 'bg-rose-400', iconPath: ICONS.book };
    }
    if (n.includes('děj') || n.includes('his')) {
        return { bg: 'bg-amber-500/16', text: lightMode ? 'text-amber-600' : 'text-amber-400', ring: 'ring-amber-500/20', dot: 'bg-amber-400', iconPath: ICONS.history };
    }
    if (n.includes('ang') || n.includes('něm') || n.includes('rus') || n.includes('fra') || n.includes('špa')) {
        return { bg: 'bg-emerald-500/16', text: lightMode ? 'text-emerald-600' : 'text-emerald-400', ring: 'ring-emerald-500/20', dot: 'bg-emerald-400', iconPath: ICONS.globe };
    }
    if (n.includes('bio') || n.includes('přír') || n.includes('pří') || n.includes('che')) {
        return { bg: 'bg-teal-500/16', text: lightMode ? 'text-teal-600' : 'text-teal-400', ring: 'ring-teal-500/20', dot: 'bg-teal-400', iconPath: ICONS.leaf };
    }
    if (n.includes('inf') || n.includes('výp') || n.includes('it')) {
        return { bg: 'bg-violet-500/16', text: lightMode ? 'text-violet-600' : 'text-violet-400', ring: 'ring-violet-500/20', dot: 'bg-violet-400', iconPath: ICONS.code };
    }
    if (n.includes('tě') || n.includes('tv') || n.includes('spor')) {
        return { bg: 'bg-orange-500/16', text: lightMode ? 'text-orange-600' : 'text-orange-400', ring: 'ring-orange-500/20', dot: 'bg-orange-400', iconPath: ICONS.activity };
    }
    if (n.includes('zem')) {
        return { bg: 'bg-sky-500/16', text: lightMode ? 'text-sky-600' : 'text-sky-400', ring: 'ring-sky-500/20', dot: 'bg-sky-400', iconPath: ICONS.map };
    }
    return { bg: 'bg-blue-500/16', text: lightMode ? 'text-blue-600' : 'text-blue-400', ring: 'ring-blue-500/20', dot: 'bg-blue-400', iconPath: ICONS.book };
}
