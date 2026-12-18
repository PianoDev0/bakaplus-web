<script lang="ts">
    import { app } from '$lib/store.svelte';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
</script>

{#if app.selectedHourIndex !== null}
    {@const hour = app.currentDayHours[app.selectedHourIndex]}
    {@const isCanceled = app.isHourCanceled(hour)}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.selectedHourIndex = null} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.selectedHourIndex = null} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-4 rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>
            <div class="flex justify-between items-start">
                <div class="flex-1 pr-4">
                    <h2 class="text-xl sm:text-2xl font-black tracking-tight leading-none text-left break-words">{app.getModalTitle(hour)}</h2>
                    <div class="flex items-center gap-3 mt-2 flex-wrap">
                        {#if hour.room && hour.room !== '?' && !isCanceled}
                            <p class="text-blue-500 text-[12px] sm:text-[13px] font-bold text-left">Učebna {hour.room}</p>
                        {/if}
                        {#if hour.group}
                            <span class="px-2 py-0.5 rounded-md text-[11px] font-bold {app.lightMode ? 'bg-black/5 text-zinc-600' : 'bg-white/10 text-white/75'}">{hour.group}</span>
                        {/if}
                        {#if hour.beginTime && hour.endTime}
                            <p class="{app.lightMode ? 'text-zinc-500' : 'text-white/40'} text-[12px] sm:text-[13px] font-bold text-left flex items-center gap-1.5">
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                                {hour.beginTime} – {hour.endTime}
                            </p>
                        {/if}
                    </div>
                </div>
                <button aria-label="Zavřít" onclick={() => app.selectedHourIndex = null} class="w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10 hover:text-zinc-900' : 'bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'} rounded-lg flex items-center justify-center shrink-0 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
            </div>

            <div class="space-y-2.5">
                {#if hour.teacherName && hour.teacherName !== 'Neznámý učitel' && hour.teacher !== '?' && !isCanceled}
                    <div class="rounded-xl {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-black/25 ring-white/[0.07]'} p-4 ring-1 ring-inset flex items-center justify-between text-left">
                        <div>
                            <span class="text-[11px] font-bold {app.lightMode ? 'text-zinc-400' : 'text-white/40'} mb-0.5 block">Učitel</span>
                            <p class="text-[14px] sm:text-[15px] font-bold">{hour.teacherName}</p>
                        </div>
                        <div class="px-2.5 py-1.5 {app.lightMode ? 'bg-black/5 text-zinc-600' : 'bg-white/5 text-white/50'} rounded-lg text-[12px] font-bold">{hour.teacher}</div>
                    </div>
                {/if}

                {#if hour.theme && hour.theme !== '?'}
                    <div class="rounded-xl {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-black/25 ring-white/[0.07]'} p-4 ring-1 ring-inset text-left">
                        <span class="text-[11px] font-bold {app.lightMode ? 'text-zinc-400' : 'text-white/40'} mb-0.5 block">Téma</span>
                        <p class="text-[13px] sm:text-[14px] font-medium {app.lightMode ? 'text-zinc-700' : 'text-white/80'} leading-relaxed">{hour.theme}</p>
                    </div>
                {/if}

                {#if hour.notice && hour.notice.trim() && hour.notice.trim() !== (hour.theme || '').trim()}
                    <div class="rounded-xl bg-sky-500/10 p-4 ring-1 ring-inset ring-sky-500/20 text-left">
                        <span class="text-[11px] font-bold {app.lightMode ? 'text-sky-600' : 'text-sky-400'} mb-0.5 block">Poznámka k hodině</span>
                        <p class="text-[13px] sm:text-[14px] font-medium {app.lightMode ? 'text-sky-950' : 'text-sky-100'} leading-relaxed whitespace-pre-line">{hour.notice}</p>
                    </div>
                {/if}

                {#if hour.task}
                    <div class="rounded-xl bg-blue-500/10 p-4 ring-1 ring-inset ring-blue-500/20 text-left">
                        <span class="text-[11px] font-bold text-blue-500 mb-0.5 block">Úkol</span>
                        <p class="text-[13px] sm:text-[14px] font-medium {app.lightMode ? 'text-blue-950' : 'text-blue-200'}">{@html hour.task.text}</p>
                    </div>
                {/if}

                {#if hour.change}
                    <div class="rounded-xl p-4 ring-1 ring-inset text-left {isCanceled ? 'bg-green-500/10 ring-green-500/20' : 'bg-red-500/10 ring-red-500/20'}">
                        <span class="text-[11px] font-bold mb-0.5 block {isCanceled ? 'text-green-500' : 'text-red-500'}">Změna</span>
                        <p class="text-[13px] sm:text-[14px] font-bold {isCanceled ? (app.lightMode ? 'text-green-700' : 'text-green-400') : (app.lightMode ? 'text-red-700' : 'text-red-400')}">{hour.change.Description || hour.change.TypeName || 'Změna v rozvrhu'}</p>
                    </div>
                {/if}

                {#if hour.absence}
                    {@const absMeta = app.getAbsenceBadgeMeta(hour.absence)}
                    {@const canExcuseHour = app.canExcuse && (hour.absence.isUnsolved || hour.absence.isMissed) && Boolean(hour.dayDate)}
                    {@const hNum = parseInt(hour.absence.hourCaption || hour.caption || hour.hour, 10)}
                    <div class="rounded-xl p-4 ring-1 ring-inset text-left flex items-center justify-between gap-3 {absMeta.cardClass}">
                        <div class="min-w-0">
                            <span class="text-[11px] font-bold mb-0.5 block {absMeta.titleClass}">Absence</span>
                            <p class="text-[13px] sm:text-[14px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white/90'}">
                                {absMeta.label}{hour.absence.reason || hour.absence.notice ? ` · ${hour.absence.reason || hour.absence.notice}` : ''}
                            </p>
                        </div>
                        {#if canExcuseHour}
                            <button
                                type="button"
                                onclick={() => {
                                    const dDate = hour.dayDate;
                                    app.selectedHourIndex = null;
                                    app.openExcuseForDate(dDate, isNaN(hNum) ? undefined : hNum, isNaN(hNum) ? undefined : hNum);
                                }}
                                class="shrink-0 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-xs transition-transform"
                            >
                                Omluvit hodinu
                            </button>
                        {/if}
                    </div>
                {/if}
            </div>

            <div class="flex justify-between items-center mt-1 pt-4 border-t {app.lightMode ? 'border-black/5' : 'border-white/5'}">
                <button disabled={app.selectedHourIndex === 0} onclick={(e) => { e.stopPropagation(); haptic('tick'); app.selectedHourIndex!--; }} class="w-9 h-9 {app.lightMode ? 'bg-black/5 hover:bg-black/10' : 'bg-white/5 hover:bg-white/10'} rounded-lg flex items-center justify-center disabled:opacity-20 transition-transform active:scale-95">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <span class="text-[12px] font-bold {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Předmět {app.selectedHourIndex + 1} z {app.currentDayHours.length}</span>
                <button disabled={app.selectedHourIndex === app.currentDayHours.length - 1} onclick={(e) => { e.stopPropagation(); haptic('tick'); app.selectedHourIndex!++; }} class="w-9 h-9 {app.lightMode ? 'bg-black/5 hover:bg-black/10' : 'bg-white/5 hover:bg-white/10'} rounded-lg flex items-center justify-center disabled:opacity-20 transition-transform active:scale-95">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
            </div>
        </div>
    </div>
{/if}
