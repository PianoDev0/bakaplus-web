export const MODAL_BACKDROP_CLASS =
    'fixed inset-0 flex items-end sm:items-center justify-center bg-black/75 pointer-events-auto sm:p-4';

export function modalSheetClass(lightMode: boolean, amoledMode: boolean): string {
    if (lightMode) {
        return 'bg-[#f4f4f5] text-zinc-900 ring-1 ring-inset ring-black/10 shadow-[0_-16px_48px_rgba(15,23,42,0.18)]';
    }
    if (amoledMode) {
        return 'bg-[#0d0d11] text-white ring-1 ring-inset ring-white/12 shadow-[0_-24px_60px_rgba(0,0,0,0.92)]';
    }
    return 'bg-[#16161c] text-white ring-1 ring-inset ring-white/14 shadow-[0_-24px_60px_rgba(0,0,0,0.75)]';
}

export function modalHandleClass(lightMode: boolean): string {
    return `w-11 h-1.5 rounded-full mx-auto shrink-0 cursor-grab sm:hidden ${lightMode ? 'bg-black/15' : 'bg-white/20'}`;
}

export function modalCloseBtnClass(lightMode: boolean): string {
    return `w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors active:scale-95 ${
        lightMode
            ? 'bg-black/5 text-zinc-500 hover:bg-black/10 hover:text-zinc-900'
            : 'bg-white/[0.08] text-white/55 hover:bg-white/15 hover:text-white'
    }`;
}
