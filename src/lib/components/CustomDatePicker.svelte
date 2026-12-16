<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { haptic, waapiFade, waapiFadeOut, waapiSheetIn, waapiSheetOut } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';

    let {
        value = $bindable(''),
        min = '',
        max = '',
        disabled = false,
        onchange = undefined
    }: {
        value?: string;
        min?: string;
        max?: string;
        disabled?: boolean;
        onchange?: (val: string) => void;
    } = $props();

    let isOpen = $state(false);
    let viewYear = $state(new Date().getFullYear());
    let viewMonth = $state(new Date().getMonth());

    const monthNames = [
        'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
        'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'
    ];

    const weekDays = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
    const dayNames = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];

    function toYmd(d: Date): string {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    const todayStr = toYmd(new Date());

    const tomorrowStr = $derived.by(() => {
        const tm = new Date();
        tm.setDate(tm.getDate() + 1);
        return toYmd(tm);
    });

    const nextMondayStr = $derived.by(() => {
        const nm = new Date();
        const day = nm.getDay();
        const diff = (8 - day) % 7 || 7;
        nm.setDate(nm.getDate() + diff);
        return toYmd(nm);
    });

    const displayInfo = $derived.by(() => {
        if (!value) return { formatted: 'Vyberte datum', sublabel: '' };
        try {
            const parts = value.split('-');
            if (parts.length !== 3) return { formatted: value, sublabel: '' };
            const y = Number(parts[0]);
            const m = Number(parts[1]) - 1;
            const d = Number(parts[2]);
            const dateObj = new Date(y, m, d);
            const formatted = `${d}. ${m + 1}. ${y}`;
            let sublabel = dayNames[dateObj.getDay()];
            if (value === todayStr) sublabel = 'Dnes (' + sublabel + ')';
            else if (value === tomorrowStr) sublabel = 'Zítra (' + sublabel + ')';
            return { formatted, sublabel };
        } catch {
            return { formatted: value, sublabel: '' };
        }
    });

    function openModal() {
        if (disabled) return;
        haptic('light');
        if (value) {
            const parts = value.split('-');
            if (parts.length === 3) {
                viewYear = Number(parts[0]);
                viewMonth = Number(parts[1]) - 1;
            }
        } else {
            const now = new Date();
            viewYear = now.getFullYear();
            viewMonth = now.getMonth();
        }
        isOpen = true;
    }

    function closeModal() {
        haptic('light');
        isOpen = false;
    }

    function prevMonth() {
        haptic('selection');
        if (viewMonth === 0) {
            viewMonth = 11;
            viewYear--;
        } else {
            viewMonth--;
        }
    }

    function nextMonth() {
        haptic('selection');
        if (viewMonth === 11) {
            viewMonth = 0;
            viewYear++;
        } else {
            viewMonth++;
        }
    }

    function selectDate(dateStr: string) {
        if ((min && dateStr < min) || (max && dateStr > max)) return;
        haptic('light');
        value = dateStr;
        if (onchange) onchange(dateStr);
        isOpen = false;
    }

    const calendarCells = $derived.by(() => {
        const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
        const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7;
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

        const cells = [];

        for (let i = startDayOfWeek - 1; i >= 0; i--) {
            const dayNum = daysInPrevMonth - i;
            const prevMonthDate = new Date(viewYear, viewMonth - 1, dayNum);
            const dateStr = toYmd(prevMonthDate);
            cells.push({
                dayNum,
                dateStr,
                isCurrentMonth: false,
                isToday: dateStr === todayStr,
                isSelected: dateStr === value,
                isDisabled: (min && dateStr < min) || (max && dateStr > max),
                isWeekend: prevMonthDate.getDay() === 0 || prevMonthDate.getDay() === 6
            });
        }

        for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
            const d = new Date(viewYear, viewMonth, dayNum);
            const dateStr = toYmd(d);
            cells.push({
                dayNum,
                dateStr,
                isCurrentMonth: true,
                isToday: dateStr === todayStr,
                isSelected: dateStr === value,
                isDisabled: (min && dateStr < min) || (max && dateStr > max),
                isWeekend: d.getDay() === 0 || d.getDay() === 6
            });
        }

        const totalSlots = Math.ceil(cells.length / 7) * 7;
        const remaining = totalSlots - cells.length;
        for (let dayNum = 1; dayNum <= remaining; dayNum++) {
            const nextMonthDate = new Date(viewYear, viewMonth + 1, dayNum);
            const dateStr = toYmd(nextMonthDate);
            cells.push({
                dayNum,
                dateStr,
                isCurrentMonth: false,
                isToday: dateStr === todayStr,
                isSelected: dateStr === value,
                isDisabled: (min && dateStr < min) || (max && dateStr > max),
                isWeekend: nextMonthDate.getDay() === 0 || nextMonthDate.getDay() === 6
            });
        }

        return cells;
    });
</script>

<button
    type="button"
    {disabled}
    onclick={openModal}
    class="w-full flex items-center justify-between p-3 sm:p-3.5 rounded-xl {app.lightMode ? 'bg-white ring-slate-200/90 text-slate-900 shadow-xs hover:bg-slate-50' : 'bg-black/30 ring-white/10 text-white hover:bg-white/5'} ring-1 ring-inset outline-none text-left transition-[transform,background-color] active:scale-[0.99] disabled:opacity-40"
>
    <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-8 h-8 rounded-lg {app.lightMode ? 'bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-500/20' : 'bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/30'} flex items-center justify-center shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                <line x1="16" x2="16" y1="2" y2="6" />
                <line x1="8" x2="8" y1="2" y2="6" />
                <line x1="3" x2="21" y1="10" y2="10" />
            </svg>
        </div>
        <div class="min-w-0">
            <p class="text-xs sm:text-[13px] font-bold truncate leading-tight">{displayInfo.formatted}</p>
            <p class="text-[10px] font-medium {app.lightMode ? 'text-slate-500' : 'text-white/40'} capitalize leading-tight mt-0.5 truncate">{displayInfo.sublabel}</p>
        </div>
    </div>
    <span class="text-[11px] {app.lightMode ? 'text-black/40' : 'text-white/40'} font-bold px-1">▾</span>
</button>

{#if isOpen}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9000]"
        onclick={closeModal}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={closeModal}
            role="presentation"
            class="w-full max-w-md md:max-w-lg {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-3 rounded-t-[28px] sm:rounded-[28px] transform-gpu"
            onclick={(e) => e.stopPropagation()}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>

            <div class="flex items-center justify-between mt-1">
                <button
                    type="button"
                    aria-label="Předchozí měsíc"
                    onclick={prevMonth}
                    class="w-9 h-9 rounded-xl flex items-center justify-center {app.lightMode ? 'bg-black/5 hover:bg-black/10 text-zinc-700' : 'bg-white/5 hover:bg-white/10 text-white/80'} transition-transform active:scale-95"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <div class="text-center">
                    <h3 class="text-sm sm:text-base font-black tracking-tight">{monthNames[viewMonth]} {viewYear}</h3>
                </div>
                <button
                    type="button"
                    aria-label="Následující měsíc"
                    onclick={nextMonth}
                    class="w-9 h-9 rounded-xl flex items-center justify-center {app.lightMode ? 'bg-black/5 hover:bg-black/10 text-zinc-700' : 'bg-white/5 hover:bg-white/10 text-white/80'} transition-transform active:scale-95"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
            </div>

            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                <button
                    type="button"
                    onclick={() => selectDate(todayStr)}
                    class="btn btn-xs {value === todayStr ? 'btn-primary' : 'btn-secondary'}"
                >
                    Dnes
                </button>
                <button
                    type="button"
                    onclick={() => selectDate(tomorrowStr)}
                    class="btn btn-xs {value === tomorrowStr ? 'btn-primary' : 'btn-secondary'}"
                >
                    Zítra
                </button>
                <button
                    type="button"
                    onclick={() => selectDate(nextMondayStr)}
                    class="btn btn-xs {value === nextMondayStr ? 'btn-primary' : 'btn-secondary'}"
                >
                    Příští pondělí
                </button>
            </div>

            <div class="grid grid-cols-7 gap-1 text-center pt-1">
                {#each weekDays as wd}
                    <span class="text-[11px] font-bold {app.lightMode ? 'text-zinc-400' : 'text-white/40'} py-1">{wd}</span>
                {/each}

                {#each calendarCells as cell}
                    <button
                        type="button"
                        disabled={cell.isDisabled}
                        onclick={() => selectDate(cell.dateStr)}
                        class="aspect-square rounded-xl text-xs flex items-center justify-center transition-[transform,background-color,color] select-none
                            {cell.isSelected ? 'bg-indigo-600 text-white font-black shadow-md shadow-indigo-600/30 scale-105' : ''}
                            {!cell.isSelected && cell.isToday ? (app.lightMode ? 'ring-1 ring-indigo-500 font-bold text-indigo-600 bg-indigo-50/50' : 'ring-1 ring-indigo-500 font-bold text-indigo-400 bg-indigo-500/10') : ''}
                            {!cell.isSelected && !cell.isToday && cell.isCurrentMonth ? (app.lightMode ? 'text-zinc-900 hover:bg-black/5 active:scale-90 font-medium' : 'text-white hover:bg-white/10 active:scale-90 font-medium') : ''}
                            {!cell.isSelected && !cell.isCurrentMonth ? (app.lightMode ? 'text-zinc-300' : 'text-white/20') : ''}
                            {cell.isDisabled ? 'opacity-25 cursor-not-allowed hover:bg-transparent active:scale-100' : ''}"
                    >
                        {cell.dayNum}
                    </button>
                {/each}
            </div>

            <button
                type="button"
                onclick={closeModal}
                class="btn btn-secondary w-full mt-1"
            >
                Zavřít
            </button>
        </div>
    </div>
{/if}
