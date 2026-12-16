<script lang="ts">
    import { app, API_BASE } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import TransitCard from '$lib/components/TransitCard.svelte';
    import TutorialModal from '$lib/components/TutorialModal.svelte';
    import QeroProfileModal from '$lib/components/chat/QeroProfileModal.svelte';
    import QeroContactModal from '$lib/components/chat/QeroContactModal.svelte';
    import QeroChannelModal from '$lib/components/chat/QeroChannelModal.svelte';
    import QeroMessageMenuModal from '$lib/components/chat/QeroMessageMenuModal.svelte';
    import QeroImageCropperModal from '$lib/components/chat/QeroImageCropperModal.svelte';
    import QeroImagePreviewModal from '$lib/components/chat/QeroImagePreviewModal.svelte';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut,
        waapiDropdownIn,
        waapiDropdownOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';

    $effect(() => {
        if (!app.showNewMessageModal) {
            app.isRecipientDropdownOpen = false;
        }
    });

    type ChangelogEntry = { kind: 'heading' | 'bullet' | 'text'; text: string };

    function parseChangelog(raw: string): ChangelogEntry[] {
        if (!raw) return [];
        return raw
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
                const headingMatch = line.match(/^(?:#{1,3}\s+(.+)|\*\*(.+?)\*\*:?)$/);
                if (headingMatch) {
                    return {
                        kind: 'heading',
                        text: (headingMatch[1] || headingMatch[2] || '').replace(/:$/, '').trim()
                    };
                }
                const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
                if (bulletMatch) {
                    return {
                        kind: 'bullet',
                        text: bulletMatch[1].replace(/\*\*(.+?)\*\*/g, '$1').trim()
                    };
                }
                return {
                    kind: 'text',
                    text: line.replace(/\*\*(.+?)\*\*/g, '$1').trim()
                };
            });
    }

    function formatSchoolAccountSubtitle(schoolInfo: any): string {
        const providerLabel = schoolInfo?.provider === 'edupage' ? 'EduPage' : 'Bakaláři';
        const rawName = String(schoolInfo?.name || schoolInfo?.username || '').trim();
        const rawClass = String(schoolInfo?.className || '').trim();
        if (!rawClass) {
            return `${providerLabel}: ${rawName}`;
        }
        const classBase = rawClass.replace(/\.+$/, '').trim();
        const classCompact = classBase.replace(/[\s.]+/g, '');
        const classPattern = classCompact
            ? classCompact
                  .split('')
                  .map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                  .join('[.\\s]*')
            : '';
        let cleanedName = rawName;
        if (classPattern) {
            const leadingRe = new RegExp(`^(?:${classPattern}\\.?\\s+)+`, 'i');
            const trailingRe = new RegExp(`\\s*\\(\\s*${classPattern}\\.?\\s*\\)$`, 'i');
            cleanedName = cleanedName.replace(leadingRe, '').replace(trailingRe, '').trim();
        }
        const displaySchoolName = cleanedName || rawName;
        const classPrefix = rawClass.endsWith('.') || (rawClass.includes('.') && /[a-zA-Z]$/.test(rawClass))
            ? rawClass
            : `${classBase}.`;
        return `${providerLabel}: ${classPrefix} ${displaySchoolName}`;
    }

    let removingAccountId = $state<string | null>(null);
    let switchingAccountId = $state<string | null>(null);

    let linkSchools = $state<any[]>([]);
    let linkSearch = $state('');
    let linkBaseUrl = $state('');
    let linkProvider = $state<'bakalari' | 'edupage'>('bakalari');
    let linkEdupageSubdomain = $state('');
    let edupageChoices = $state<any[]>([]);
    let linkUsername = $state('');
    let linkPassword = $state('');
    let showLinkPassword = $state(false);
    let isLinkingSchool = $state(false);
    let linkError = $state('');
    let linkSchoolsLoading = $state(false);

    function removeDiacriticsLocal(str: string) {
        return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    let filteredLinkSchools = $derived.by(() => {
        if (linkSearch.length <= 2 || linkBaseUrl) return [];
        const norm = removeDiacriticsLocal(linkSearch.toLowerCase());
        const keywords = norm.split(/\s+/).filter(Boolean);
        if (keywords.length === 0) return [];
        return linkSchools.filter((s: any) => {
            const base = removeDiacriticsLocal(`${s.Name || ''} ${s.City || ''}`.toLowerCase());
            return keywords.every(kw => base.includes(kw));
        }).slice(0, 12);
    });

    $effect(() => {
        if (app.showLinkBakalariModal && linkSchools.length === 0 && !linkSchoolsLoading) {
            linkSchoolsLoading = true;
            fetch(`${API_BASE}/api/schools`)
                .then(r => r.ok ? r.json() : [])
                .then(data => {
                    const unique = new Map();
                    for (const s of (Array.isArray(data) ? data : [])) {
                        if (!s.Url) continue;
                        const clean = s.Url.replace(/\/+$/, '').toLowerCase();
                        if (!unique.has(clean)) unique.set(clean, { ...s, Url: clean });
                    }
                    linkSchools = Array.from(unique.values());
                })
                .catch(() => {})
                .finally(() => { linkSchoolsLoading = false; });
        }
        if (!app.showLinkBakalariModal) {
            linkError = '';
            linkPassword = '';
            edupageChoices = [];
        }
    });

    async function submitLinkSchool(overrideOpts?: { selectedSubdomain?: string; selectedUserId?: string }) {
        if (isLinkingSchool) return;
        linkError = '';
        const cleanUser = linkProvider === 'bakalari'
            ? (linkUsername.includes('@') ? linkUsername.split('@')[0].trim().toLowerCase() : linkUsername.trim().toLowerCase())
            : linkUsername.trim();
        const subInput = linkEdupageSubdomain.trim().replace(/^https?:\/\//i, '').split('.')[0].toLowerCase();
        const finalUrl = linkProvider === 'edupage'
            ? (subInput ? `https://${subInput}.edupage.org` : 'https://login1.edupage.org')
            : (linkBaseUrl.trim() || (linkSearch.startsWith('http') ? linkSearch.trim() : '')).replace(/\/+$/, '').toLowerCase();

        if (!cleanUser || !linkPassword || (linkProvider === 'bakalari' && !finalUrl)) {
            linkError = 'Vyberte školu (nebo URL) a zadejte jméno i heslo.';
            return;
        }
        isLinkingSchool = true;
        const linkOpts = overrideOpts || (linkProvider === 'edupage' && subInput ? { selectedSubdomain: subInput } : undefined);
        const result = await app.linkBakalariAccount(finalUrl, cleanUser, linkPassword, linkProvider, linkOpts);
        isLinkingSchool = false;
        if (result.needAccountPick && result.choices && result.choices.length > 0) {
            edupageChoices = result.choices;
            return;
        }
        if (!result.ok) {
            linkError = result.error || 'Připojení školního účtu selhalo.';
        } else {
            linkSearch = '';
            linkBaseUrl = '';
            linkEdupageSubdomain = '';
            edupageChoices = [];
            linkUsername = '';
            linkPassword = '';
        }
    }

    async function handleSwitchCentralAccount(acc: any) {
        switchingAccountId = acc.userId;
        await app.switchCentralAccount(acc);
        switchingAccountId = null;
    }

    function handleRemoveAccount(id: string, e: Event) {
        e.stopPropagation();
        haptic('medium');
        removingAccountId = id;
        setTimeout(() => {
            app.removeAccount(id, e);
            removingAccountId = null;
        }, 140);
    }

    function handleSwitchAccount(acc: any) {
        haptic('light');
        switchingAccountId = acc.id;
        setTimeout(() => {
            app.switchAccount(acc);
            switchingAccountId = null;
        }, 100);
    }

    let copiedMessage = $state(false);

    $effect(() => {
        if (!app.selectedMessage) {
            copiedMessage = false;
        }
    });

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
                    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="underline text-indigo-400 break-all">${url}</a>${trail}`;
                });
            })
            .join('');
    }

    function cleanKomensHtml(rawHtml: string, isLightMode = app.lightMode): string {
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

    function htmlToPlainText(html: string): string {
        if (!html) return '';
        return html
            .replace(/<br\s*[\/]?>/gi, '\n')
            .replace(/<\/p>/gi, '\n\n')
            .replace(/<\/div>/gi, '\n')
            .replace(/<\/li>/gi, '\n')
            .replace(/<li[^>]*>/gi, '• ')
            .replace(/<tr[^>]*>/gi, '\n')
            .replace(/<\/td>/gi, '\t')
            .replace(/<[^>]*>?/gm, '')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    async function copyWholeMessage() {
        if (!app.selectedMessage) return;
        haptic('light');
        let fullText = '';
        if (app.selectedMessage.subject) {
            fullText += `${app.selectedMessage.subject}\n\n`;
        }
        const isSent = app.komensTab === 'sent';
        const senderOrReceiver = (isSent ? 'Komu' : 'Od') + ': ' + (isSent ? app.selectedMessage.receiver : app.selectedMessage.sender);
        if (app.selectedMessage.date) {
            fullText += `${senderOrReceiver} • ${new Date(app.selectedMessage.date).toLocaleDateString('cs-CZ')}\n\n`;
        }
        fullText += htmlToPlainText(app.selectedMessage.text || '');

        let success = false;
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(fullText.trim());
                success = true;
            }
        } catch (_) {}

        if (!success) {
            try {
                const ta = document.createElement('textarea');
                ta.value = fullText.trim();
                ta.style.position = 'fixed';
                ta.style.left = '-9999px';
                ta.style.top = '-9999px';
                ta.setAttribute('readonly', '');
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                success = document.execCommand('copy');
                document.body.removeChild(ta);
            } catch (_) {}
        }

        if (success) {
            copiedMessage = true;
            app.addToast('Zpráva zkopírována do schránky', 'success');
            setTimeout(() => { copiedMessage = false; }, 2000);
        } else {
            app.addToast('Nepodařilo se zkopírovat zprávu', 'error');
        }
    }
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
                            <p class="text-indigo-500 text-[12px] sm:text-[13px] font-bold text-left">Učebna {hour.room}</p>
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
                    <div class="rounded-xl bg-indigo-500/10 p-4 ring-1 ring-inset ring-indigo-500/20 text-left">
                        <span class="text-[11px] font-bold text-indigo-500 mb-0.5 block">Úkol</span>
                        <p class="text-[13px] sm:text-[14px] font-medium {app.lightMode ? 'text-indigo-950' : 'text-indigo-200'}">{@html hour.task.text}</p>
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

{#if app.selectedMessage}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.selectedMessage = null} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.selectedMessage = null} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col h-[85vh] sm:max-h-[82vh] rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-2"></div>
            <div class="flex justify-between items-start mb-4 sticky top-0 z-10 pb-4 border-b {app.lightMode ? 'border-black/5' : 'border-white/5'} text-left leading-tight gap-3">
                <h2 class="text-xl sm:text-2xl font-black tracking-tight flex-1 min-w-0 pr-2 selectable-text select-text">{app.selectedMessage.subject}</h2>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        aria-label="Kopírovat zprávu"
                        title="Kopírovat celou zprávu"
                        onclick={copyWholeMessage}
                        class="btn btn-sm {copiedMessage ? 'btn-soft-emerald' : 'btn-secondary'}"
                    >
                        {#if copiedMessage}
                            <svg class="w-4 h-4 text-emerald-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                            <span class="hidden sm:inline">Zkopírováno</span>
                        {:else}
                            <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                            <span class="hidden sm:inline">Kopírovat</span>
                        {/if}
                    </button>
                    <button aria-label="Zavřít" onclick={() => app.selectedMessage = null} class="w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center shrink-0">✕</button>
                </div>
            </div>

            <div class="overflow-y-auto no-scrollbar space-y-4 text-left pb-10 smooth-scroll overscroll-contain">
                <p class="text-[12px] sm:text-[13px] font-bold text-indigo-500 selectable-text select-text">
                    {app.komensTab === 'sent' ? 'Komu' : 'Od'}: {app.komensTab === 'sent' ? app.selectedMessage.receiver : app.selectedMessage.sender} • {new Date(app.selectedMessage.date).toLocaleDateString('cs-CZ')}
                </p>

                {#if app.komensTab === 'received' && app.selectedMessage.canConfirm && !app.selectedMessage.confirmed && !app.confirmedMessages.includes(app.selectedMessage.id)}
                    <button onclick={() => app.confirmMessage(app.selectedMessage)} class="btn btn-primary w-full">
                        Potvrdit přečtení
                    </button>
                {/if}

                {#if app.selectedMessage.attachments && app.selectedMessage.attachments.length > 0}
                    <div class="flex flex-col gap-2 mt-2 mb-2 p-0.5">
                        <h3 class="text-[12px] font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">Přílohy ({app.selectedMessage.attachments.length})</h3>
                        {#each app.selectedMessage.attachments as att}
                            <button onclick={() => app.downloadAttachment(att.id, att.name, att.type)} class="w-full {app.lightMode ? 'bg-white ring-black/[0.08] hover:bg-zinc-50 shadow-xs' : 'bg-white/5 ring-white/10 hover:bg-white/10'} p-3.5 rounded-xl ring-1 ring-inset flex items-center justify-between text-left active:scale-[0.98] transition-transform group">
                                <div class="flex items-center gap-3 overflow-hidden">
                                    <div class="w-9 h-9 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                    </div>
                                    <div class="flex-1 min-w-0">
                                        <p class="text-[13px] font-black {app.lightMode ? 'text-zinc-900' : 'text-white/90'} truncate">{att.name}</p>
                                        {#if att.size}<p class="text-[11px] font-bold {app.lightMode ? 'text-zinc-400' : 'text-white/40'} mt-0.5">{(att.size / 1024).toFixed(1)} KB</p>{/if}
                                    </div>
                                </div>
                            </button>
                        {/each}
                    </div>
                {/if}

                <div class="komens-message-body selectable-text {app.lightMode ? 'bg-white ring-1 ring-inset ring-black/[0.07] shadow-xs text-zinc-800' : 'bg-black/25 ring-1 ring-inset ring-white/[0.06] text-white/90'} p-5 rounded-xl text-sm prose prose-invert break-words select-text">
                    {@html cleanKomensHtml(app.selectedMessage.text, app.lightMode)}
                </div>
            </div>
        </div>
    </div>
{/if}

{#if app.selectedMark}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.selectedMark = null} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.selectedMark = null} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-3.5 rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>
            <div class="flex justify-between items-start">
                <div class="flex-1 pr-4 text-left">
                    <h2 class="text-xl sm:text-2xl font-black tracking-tight break-words {app.lightMode ? 'text-zinc-900' : 'text-white'}">{app.selectedMark.subjectName}</h2>
                    <p class="{app.lightMode ? 'text-zinc-500' : 'text-white/40'} text-[12px] sm:text-[13px] font-bold mt-1 flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                        {app.selectedMark.date ? new Date(app.selectedMark.date).toLocaleDateString('cs-CZ') : 'Dnes'}
                    </p>
                </div>
                <div class="flex items-center gap-2.5 shrink-0">
                    <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-xl {app.getMarkColor(app.selectedMark.grade, app.selectedMark.isPoints)} flex items-center justify-center text-2xl sm:text-3xl font-black shadow-sm {app.lightMode ? 'bg-white ring-black/[0.08]' : 'bg-white/5 ring-white/10'} ring-1 ring-inset">
                        {app.selectedMark.isPoints ? app.selectedMark.grade + '%' : app.selectedMark.grade}
                    </div>
                    <button aria-label="Zavřít" onclick={() => app.selectedMark = null} class="w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
            </div>

            <div class="{app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-black/30 ring-white/[0.07]'} rounded-xl p-4 ring-1 ring-inset text-left">
                <span class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-400' : 'text-white/50'} block mb-1">Název známky</span>
                <p class="text-[14px] sm:text-[15px] font-bold {app.lightMode ? 'text-zinc-900' : 'text-white'} leading-snug">{app.selectedMark.caption || app.selectedMark.desc || 'Bez názvu'}</p>
            </div>

            {#if app.selectedMark.theme && app.selectedMark.theme !== (app.selectedMark.caption || app.selectedMark.desc)}
                <div class="{app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-white/[0.04] ring-white/10'} rounded-xl p-4 ring-1 ring-inset text-left">
                    <span class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-400' : 'text-white/50'} mb-1 flex items-center gap-1.5">
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        Popis / Téma
                    </span>
                    <p class="text-[13px] font-medium {app.lightMode ? 'text-zinc-700' : 'text-white/90'} leading-relaxed break-words">{app.selectedMark.theme}</p>
                </div>
            {/if}

            <div class="flex items-center gap-4 {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-white/5 ring-white/10'} p-4 rounded-xl ring-1 ring-inset">
                <div class="flex-1 text-left">
                    <span class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-400' : 'text-white/50'} block mb-0.5">Váha známky</span>
                    <span class="text-[13px] font-bold {app.lightMode ? 'text-zinc-700' : 'text-white/70'}">
                        {app.selectedMark.isPoints ? `Bodová (Max ${app.selectedMark.maxPoints || '—'})` : `Původní: ${app.selectedMark.weight ?? 1}`}
                    </span>
                </div>
                {#if !app.selectedMark.isPoints}
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">Vlastní váha:</span>
                        <input type="number" min="1" max="10" value={app.customWeights[`${app.selectedMark.subjectName}_${app.selectedMark.desc}_${app.selectedMark.date}`] ?? app.selectedMark.weight ?? 1} oninput={(e) => app.setCustomWeight(app.selectedMark, Number(e.currentTarget.value))} class="w-14 {app.lightMode ? 'bg-zinc-100 text-zinc-900 ring-black/15' : 'bg-black/40 text-white ring-white/20'} p-2 rounded-lg text-center font-black ring-1 ring-inset outline-none focus:ring-2 focus:ring-indigo-500 transition-colors text-sm" />
                    </div>
                {/if}
            </div>
        </div>
    </div>
{/if}

{#if app.selectedCertificate}
    {@const avgNum = parseFloat(String(app.selectedCertificate.average).replace(',', '.'))}
    {@const isHonors = (app.selectedCertificate.achievement && app.selectedCertificate.achievement.toLowerCase().includes('vyznam')) || (!isNaN(avgNum) && avgNum <= 1.5)}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.selectedCertificate = null} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.selectedCertificate = null} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col h-[85vh] sm:max-h-[82vh] rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-2"></div>

            <div class="flex justify-between items-start mb-3 sticky top-0 z-10 pb-3 border-b {app.lightMode ? 'border-black/5' : 'border-white/5'} shrink-0">
                <div class="text-left">
                    <div class="flex items-center gap-2">
                        <h2 class="text-xl sm:text-2xl font-black tracking-tight">
                            <span class="uppercase">{String(app.selectedCertificate.grade).replace(/\.$/, '').trim()}.</span> ročník
                        </h2>
                        {#if app.selectedCertificate.schoolYear}
                            <span class="text-xs font-bold {app.lightMode ? 'text-zinc-500 bg-black/5' : 'text-white/40 bg-white/5'} px-2 py-0.5 rounded-md">
                                {app.selectedCertificate.schoolYear}
                            </span>
                        {/if}
                    </div>
                    <div class="flex items-center gap-2 mt-1">
                        <span class="text-xs font-medium {app.lightMode ? 'text-zinc-600' : 'text-white/50'}">{String(app.selectedCertificate.semester).replace(/\./g, '')}. pololetí</span>
                        <span class="w-1 h-1 rounded-full {app.lightMode ? 'bg-black/20' : 'bg-white/20'}"></span>
                        <span class="text-xs font-bold {app.lightMode ? 'text-zinc-600' : 'text-white/60'}">Průměr: <span class="font-black {isHonors ? 'text-amber-500' : 'text-indigo-400'}">{app.selectedCertificate.average}</span></span>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button onclick={() => app.downloadCertificate()} class="h-9 px-3 rounded-lg {app.lightMode ? 'bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/20' : 'bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30'} flex items-center gap-1.5 text-xs font-bold transition-transform active:scale-95" aria-label="Uložit výpis na papír" title="Stáhnout výpis">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        <span class="hidden sm:inline">Stáhnout výpis</span>
                    </button>
                    <button aria-label="Zavřít" onclick={() => app.selectedCertificate = null} class="w-9 h-9 rounded-lg {app.lightMode ? 'bg-black/5 text-black/60 hover:bg-black/10' : 'bg-white/5 text-white/60 hover:bg-white/10'} flex items-center justify-center transition-colors">✕</button>
                </div>
            </div>

            {#if isHonors || app.selectedCertificate.achievement}
            <div class="mb-3 shrink-0">
                <div class="w-full py-2 px-3 rounded-xl {isHonors ? (app.lightMode ? 'bg-amber-500/15 text-amber-800 ring-amber-500/30' : 'bg-amber-500/15 text-amber-300 ring-amber-500/30') : (app.lightMode ? 'bg-indigo-500/10 text-indigo-800 ring-indigo-500/20' : 'bg-indigo-500/10 text-indigo-300 ring-indigo-500/20')} ring-1 ring-inset flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                    <span class="text-xs font-bold">{app.selectedCertificate.achievement || 'Prospěl s vyznamenáním'}</span>
                </div>
            </div>
            {/if}

            <div class="overflow-y-auto no-scrollbar pb-6 overscroll-contain flex-1 p-0.5">
                <div class="flex flex-col gap-1.5">
                    {#each app.selectedCertificate.marks as m}
                        <div class="flex justify-between items-center {app.lightMode ? 'bg-white ring-black/[0.07] shadow-xs' : 'bg-white/[0.04] ring-white/10'} rounded-xl py-2 px-3 ring-1 ring-inset">
                            <span class="text-[13px] sm:text-[14px] font-bold {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate pr-3">{m.subjectName || m.subject || m.subjectAbbrev}</span>
                            <div class="w-8 h-8 rounded-lg {app.lightMode ? 'bg-black/5' : 'bg-white/5'} ring-1 ring-inset {app.lightMode ? 'ring-black/10' : 'ring-white/10'} flex items-center justify-center shrink-0">
                                <span class="text-[15px] font-black {app.getMarkColor(m.grade)}">{m.grade}</span>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>
        </div>
    </div>
{/if}

{#if app.showUpdateModal}
    {@const changelogEntries = parseChangelog(app.releaseNotes)}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9500]" onclick={() => { if(!app.isUpdating) app.dismissUpdateModal(); }} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => { if(!app.isUpdating) app.dismissUpdateModal(); }} role="presentation" class="relative w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-6 sm:p-8 pb-[calc(var(--sab)+1.5rem)] sm:pb-8 flex flex-col gap-4 text-center rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <button aria-label="Zavřít" onclick={() => app.dismissUpdateModal()} class="absolute top-5 right-5 w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center transition-colors">✕</button>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>
            <h2 class="text-xl sm:text-2xl font-black tracking-tight {app.lightMode ? 'text-zinc-900' : 'text-white'}">Nová verze aplikace</h2>
            {#if !app.isUpdating}
                <p class="text-[13px] sm:text-[14px] font-medium {app.lightMode ? 'text-zinc-600' : 'text-white/70'} leading-relaxed">
                    Je k dispozici nová verze aplikace <strong class="{app.lightMode ? 'text-zinc-900' : 'text-white'}">v{app.newVersion}</strong>. Doporučuji ji nainstalovat pro správné fungování.
                </p>
                {#if changelogEntries.length > 0}
                    <div class="max-h-[32vh] overflow-y-auto no-scrollbar overscroll-contain rounded-2xl p-3.5 text-left space-y-1.5 border {app.lightMode ? 'bg-slate-50 border-slate-200/80 text-slate-700' : 'bg-white/[0.04] border-white/10 text-white/80'}">
                        {#each changelogEntries as entry}
                            {#if entry.kind === 'heading'}
                                <h3 class="text-[11.5px] font-black uppercase tracking-wider text-indigo-400 pt-1.5 first:pt-0">{entry.text}</h3>
                            {:else if entry.kind === 'bullet'}
                                <div class="flex items-start gap-2 text-[12.5px] font-semibold leading-snug">
                                    <span class="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                                    <span>{entry.text}</span>
                                </div>
                            {:else}
                                <p class="text-[12.5px] font-medium leading-snug">{entry.text}</p>
                            {/if}
                        {/each}
                    </div>
                {/if}
                <button onclick={() => app.triggerSelfUpdate()} class="btn btn-primary btn-lg w-full mt-1">
                    {app.isApkAvailable ? 'Stáhnout a nainstalovat' : 'Přejít ke stažení'}
                </button>
                <button onclick={() => app.dismissUpdateModal()} class="btn btn-ghost btn-sm mx-auto">
                    Později
                </button>
            {:else}
                <div class="py-5 space-y-4">
                    <div class="flex justify-between items-center px-1">
                        <span class="text-[13px] font-bold text-indigo-500">{app.updateStatus}</span>
                        <span class="text-[13px] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'}">{Math.round(app.updateProgress)}%</span>
                    </div>
                    <div class="w-full h-3 {app.lightMode ? 'bg-black/10' : 'bg-white/10'} rounded-full overflow-hidden p-0.5 relative">
                        <div class="h-full bg-indigo-500 rounded-full transition-[width] duration-300 ease-out relative" style="width: {app.updateProgress}%">
                            <div class="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent w-full skeleton"></div>
                        </div>
                    </div>
                    <p class="text-[12px] font-medium {app.lightMode ? 'text-zinc-400' : 'text-white/40'} mt-3">Aplikace se během instalace restartuje</p>
                </div>
            {/if}
        </div>
    </div>
{/if}

{#if app.showNewMessageModal}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.showNewMessageModal = false} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.showNewMessageModal = false} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.5rem)] sm:pb-6 flex flex-col gap-4 text-left rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>
            <div class="flex justify-between items-center mb-1">
                <h2 class="text-xl sm:text-2xl font-black tracking-tight">Nová zpráva</h2>
                <button aria-label="Zavřít" onclick={() => app.showNewMessageModal = false} class="w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center">✕</button>
            </div>
            <div class="relative w-full z-50">
                <button onclick={() => { haptic('tick'); app.isRecipientDropdownOpen = !app.isRecipientDropdownOpen; }} class="w-full {app.lightMode ? 'bg-white ring-black/10 shadow-xs' : 'bg-black/30 ring-white/10'} p-4 rounded-xl ring-1 ring-inset text-[14px] font-bold flex justify-between items-center outline-none transition-transform active:scale-[0.99] {app.lightMode ? '[color-scheme:light]' : '[color-scheme:dark]'}">
                    <span class={app.messageRecipient ? (app.lightMode ? 'text-zinc-900' : 'text-white') : (app.lightMode ? 'text-zinc-400' : 'text-white/40')}>
                        {app.messageRecipient ? (app.messageTypes.find((r: any) => r.Code === app.messageRecipient)?.Name || 'Vybráno') : 'Komu...'}
                    </span>
                    <svg class="{app.lightMode ? 'text-zinc-400' : 'text-white/30'} transition-transform {app.isRecipientDropdownOpen ? 'rotate-180' : ''}" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                {#if app.isRecipientDropdownOpen}
                    <div role="presentation" class="fixed inset-0 z-40" onclick={() => app.isRecipientDropdownOpen = false}></div>
                    <div in:waapiDropdownIn out:waapiDropdownOut class="absolute top-full mt-2 left-0 right-0 solid-no-blur rounded-xl shadow-2xl max-h-[40vh] overflow-y-auto no-scrollbar smooth-scroll flex flex-col z-50 overscroll-contain transform-gpu">
                        {#each app.messageTypes as r}
                            <button onclick={() => { haptic('tick'); app.messageRecipient = r.Code; app.isRecipientDropdownOpen = false; }} class="p-4 text-left border-b {app.lightMode ? 'border-black/5' : 'border-white/5'} last:border-0 active:bg-white/5 transition-colors {app.messageRecipient === r.Code ? 'bg-indigo-500/10 text-indigo-500' : (app.lightMode ? 'text-zinc-700 hover:text-zinc-950' : 'text-white/80 hover:text-white')}">
                                <span class="text-[14px] font-bold">{r.Name}</span>
                            </button>
                        {/each}
                    </div>
                {/if}
            </div>
            <input bind:value={app.messageSubject} placeholder="Předmět" class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900' : 'bg-black/30 ring-white/10 text-white'} p-4 rounded-xl ring-1 ring-inset outline-none text-[14px] font-bold" />
            <textarea bind:value={app.messageText} placeholder="Zpráva..." rows="5" class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900' : 'bg-black/30 ring-white/10 text-white'} p-4 rounded-xl ring-1 ring-inset outline-none text-[14px] font-medium resize-none"></textarea>
            <button onclick={() => app.sendMessage()} disabled={app.isSendingMessage} class="w-full py-4 bg-indigo-600 rounded-xl font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 mt-1 transition-transform text-[#fdfdfd] shadow-lg shadow-indigo-600/20">{app.isSendingMessage ? 'Odesílám...' : 'Odeslat'}</button>
        </div>
    </div>
{/if}

{#if app.showAccountSwitcher}
    {@const centralList = app.centralAccounts.length > 0
        ? app.centralAccounts
        : (app.centralUser ? [{
            userId: app.centralUser.id,
            username: app.centralUser.username,
            email: app.centralUser.email,
            displayName: app.centralUser.displayName,
            token: app.getSessionToken(),
            linkedSchool: app.linkedSchool
        }] : [])}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9000]" onclick={() => app.showAccountSwitcher = false} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.showAccountSwitcher = false} role="presentation" class="w-full max-w-md md:max-w-xl lg:max-w-2xl {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.25rem)] sm:pb-6 flex flex-col gap-3.5 text-left rounded-t-[28px] sm:rounded-[28px] transform-gpu" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1 mb-0.5"></div>

            <div class="flex justify-between items-center pb-2.5 border-b {app.lightMode ? 'border-black/[0.06]' : 'border-white/[0.06]'}">
                <div class="min-w-0">
                    <h2 class="text-lg sm:text-xl font-black tracking-tight {app.lightMode ? 'text-zinc-900' : 'text-white'} truncate">
                        {app.isGuest ? 'Jednorázové přihlášení' : `Účty (${centralList.length})`}
                    </h2>
                    {#if app.isGuest}
                        <p class="text-[11px] font-semibold {app.lightMode ? 'text-amber-700' : 'text-amber-300/80'} truncate mt-0.5">
                            Dočasná relace hosta · smaže se po zavření
                        </p>
                    {:else if app.centralUser}
                        <p class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate mt-0.5">
                            Přihlášen @{app.centralUser.username}
                        </p>
                    {/if}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button
                        onclick={() => app.logoutCentralAccount(app.isGuest ? 'Jednorázová relace ukončena' : 'Odhlášeno ze Student+')}
                        class="btn btn-xs btn-danger"
                    >
                        Odhlásit se
                    </button>
                    <button aria-label="Zavřít" onclick={() => app.showAccountSwitcher = false} class="btn btn-secondary btn-icon">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
            </div>

            {#if app.isGuest}
                <div class="space-y-3">
                    <div class="rounded-xl p-3.5 ring-1 ring-inset {app.lightMode ? 'bg-white ring-black/[0.08]' : 'bg-white/[0.04] ring-white/[0.08]'} space-y-1.5">
                        <div class="text-[13px] font-black {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                            {app.linkedSchool ? formatSchoolAccountSubtitle(app.linkedSchool) : (app.cleanName || 'Školní účet')}
                        </div>
                        <p class="text-[11.5px] font-medium leading-relaxed {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                            Používáš omezený jednorázový režim. Strava.cz, spoje, notifikace, synchronizace a chat vyžadují účet Student+.
                        </p>
                    </div>
                    <button
                        type="button"
                        onclick={() => app.logoutCentralAccount('', '/?mode=register')}
                        class="btn btn-primary w-full"
                    >
                        Vytvořit účet Student+
                    </button>
                </div>
            {:else}
            <div class="space-y-2 max-h-[38vh] overflow-y-auto no-scrollbar smooth-scroll overscroll-contain p-0.5">
                {#each centralList as cAcc (cAcc.userId)}
                    {@const isActive = cAcc.userId === app.centralUser?.id}
                    {@const isPrimary = app.primaryCentralUserId === cAcc.userId || (centralList.length === 1 && isActive)}
                    {@const isSwitching = switchingAccountId === cAcc.userId}
                    {@const schoolInfo = isActive ? app.linkedSchool : cAcc.linkedSchool}
                    {@const notifsOn = app.notifPrefsVersion >= 0 && app.isCentralAccountNotificationsEnabled(cAcc.userId, schoolInfo?.id)}
                    <div
                        role="presentation"
                        onclick={() => { if (!isActive && !isSwitching) handleSwitchCentralAccount(cAcc); }}
                        class="w-full rounded-xl p-3.5 ring-1 ring-inset transition-[transform,background-color] active:scale-[0.98] cursor-pointer flex flex-col gap-2.5 {isSwitching ? 'ring-indigo-500/60 scale-[0.98] shadow-md' : isActive ? (app.lightMode ? 'bg-white ring-indigo-500/35 shadow-sm' : 'bg-[#1a1a20] ring-white/20 shadow-md') : (app.lightMode ? 'bg-white/75 hover:bg-white ring-black/[0.07]' : 'bg-white/[0.03] hover:bg-white/[0.06] ring-white/[0.08]')}"
                    >
                        <div class="flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0 flex-1">
                                <div class="w-10 h-10 rounded-lg flex items-center justify-center font-black text-base shrink-0 ring-1 ring-inset {isActive ? (app.lightMode ? 'bg-indigo-500/10 text-indigo-600 ring-indigo-500/25' : 'bg-white/10 text-white ring-white/20') : (app.lightMode ? 'bg-black/[0.04] text-zinc-500 ring-black/[0.06]' : 'bg-white/5 text-white/40 ring-white/[0.06]')}">
                                    {#if isSwitching}
                                        <svg class="animate-spin text-indigo-500" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                                    {:else}
                                        {(cAcc.displayName || cAcc.username || '?').charAt(0).toUpperCase()}
                                    {/if}
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-1.5">
                                        <span class="text-[13.5px] sm:text-[14.5px] font-black truncate leading-tight {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                                            {cAcc.displayName || cAcc.username}
                                        </span>
                                        <span class="text-[10.5px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate">@{cAcc.username}</span>
                                    </div>
                                    <p class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'} truncate mt-0.5">
                                        {#if schoolInfo}
                                            {formatSchoolAccountSubtitle(schoolInfo)}
                                        {:else}
                                            Škola zatím nepřipojena
                                        {/if}
                                    </p>
                                </div>
                            </div>

                            {#if isSwitching}
                                <span class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-indigo-500/15 text-indigo-500 ring-1 ring-inset ring-indigo-500/30 shrink-0">
                                    Přepínám...
                                </span>
                            {:else if isActive}
                                <span class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-emerald-500/15 {app.lightMode ? 'text-emerald-700 ring-emerald-500/30' : 'text-emerald-400 ring-emerald-500/30'} ring-1 ring-inset shrink-0">
                                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Aktivní
                                </span>
                            {/if}
                        </div>

                        <div class="flex items-center justify-between gap-2 pt-2 border-t {app.lightMode ? 'border-black/[0.05]' : 'border-white/[0.05]'}">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                {#if isPrimary}
                                    {#if centralList.length > 1}
                                        <button
                                            aria-label="Zrušit primární účet"
                                            onclick={(e) => { e.stopPropagation(); app.unsetPrimaryCentralAccount(e); }}
                                            class="text-[11px] font-black {app.lightMode ? 'text-amber-700 bg-amber-500/15 ring-amber-500/30' : 'text-amber-400 bg-amber-500/10 ring-amber-500/25'} ring-1 ring-inset px-2.5 py-1 rounded-lg transition-transform active:scale-95 flex items-center gap-1"
                                        >
                                            <span>★ Primární</span>
                                            <span class="opacity-40 ml-0.5">✕</span>
                                        </button>
                                    {:else}
                                        <span class="text-[11px] font-black {app.lightMode ? 'text-amber-700 bg-amber-500/15 ring-amber-500/30' : 'text-amber-400/90 bg-amber-500/10 ring-amber-500/20'} ring-1 ring-inset px-2.5 py-1 rounded-lg cursor-default">★ Primární</span>
                                    {/if}
                                {:else}
                                    <button
                                        aria-label="Nastavit jako primární"
                                        onclick={(e) => { e.stopPropagation(); app.setPrimaryCentralAccount(cAcc.userId, e); }}
                                        class="btn btn-xs btn-secondary"
                                    >
                                        Nastavit jako primární
                                    </button>
                                {/if}

                                <button
                                    type="button"
                                    aria-label={notifsOn ? 'Ztlumit notifikace tohoto účtu na tomto zařízení' : 'Povolit notifikace tohoto účtu na tomto zařízení'}
                                    onclick={(e) => {
                                        e.stopPropagation();
                                        app.toggleCentralAccountNotifications(cAcc.userId, schoolInfo?.id, cAcc.displayName || cAcc.username);
                                    }}
                                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black ring-1 ring-inset transition-transform active:scale-95 {notifsOn
                                        ? (app.lightMode ? 'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25' : 'bg-emerald-500/12 text-emerald-400 ring-emerald-500/25')
                                        : (app.lightMode ? 'bg-amber-500/12 text-amber-700 ring-amber-500/25' : 'bg-amber-500/12 text-amber-400 ring-amber-500/25')}"
                                >
                                    {#if notifsOn}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                                        <span>Notifikace</span>
                                    {:else}
                                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                                        <span>Ztlumeno</span>
                                    {/if}
                                </button>
                            </div>

                            {#if !isActive}
                                <button
                                    aria-label="Odebrat účet ze zařízení"
                                    onclick={(e) => { e.stopPropagation(); app.removeCentralAccount(cAcc.userId, e); }}
                                    class="btn btn-xs btn-ghost hover:text-red-500 hover:bg-red-500/10 shrink-0"
                                >
                                    Odebrat
                                </button>
                            {/if}
                        </div>
                    </div>
                {/each}
            </div>

            <div class="{app.lightMode ? 'bg-white ring-black/[0.07]' : 'bg-white/[0.03] ring-white/[0.08]'} rounded-xl p-3.5 ring-1 ring-inset grid grid-cols-2 gap-2.5">
                <div class="min-w-0">
                    <div class="text-[10.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Škola</div>
                    <div class="text-[12px] font-bold truncate mt-0.5">
                        {#if app.linkedSchool}
                            {app.linkedSchool.provider === 'edupage' ? 'EduPage' : 'Bakaláři'} · {app.linkedSchool.name || app.linkedSchool.username}
                        {:else}
                            Nepřipojeno
                        {/if}
                    </div>
                </div>
                <div class="min-w-0">
                    <div class="text-[10.5px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-400' : 'text-white/40'}">Strava.cz</div>
                    <div class="text-[12px] font-bold truncate mt-0.5">
                        {#if app.isStravaLinked}
                            {app.stravaMeta.jmeno || 'Připojeno'}
                        {:else}
                            Nepřipojeno
                        {/if}
                    </div>
                </div>
            </div>

            <div class="flex flex-col gap-2 pt-0.5">
                {#if !app.linkedSchool}
                    <button onclick={() => { app.showAccountSwitcher = false; app.showLinkBakalariModal = true; }} class="btn btn-secondary w-full">
                        Připojit školní účet (Bakaláři / EduPage)
                    </button>
                {/if}
                <button onclick={() => app.addAnotherCentralAccount()} class="btn btn-primary btn-lg w-full">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    <span>Přidat další účet</span>
                </button>
            </div>
            {/if}
        </div>
    </div>
{/if}

{#if app.showLinkBakalariModal}
    <div role="presentation" class="{MODAL_BACKDROP_CLASS} z-[9200]" onclick={() => app.showLinkBakalariModal = false} in:waapiFade out:waapiFadeOut>
        <div use:swipeToDismiss={() => app.showLinkBakalariModal = false} role="presentation" class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} p-5 sm:p-6 pb-[calc(var(--sab)+1.25rem)] sm:pb-6 flex flex-col gap-3.5 text-left rounded-t-[28px] sm:rounded-[28px] transform-gpu max-h-[90dvh] overflow-y-auto no-scrollbar" onclick={e => e.stopPropagation()} in:waapiSheetIn out:waapiSheetOut>
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>
            <div class="flex justify-between items-center pb-2 border-b {app.lightMode ? 'border-black/[0.06]' : 'border-white/[0.06]'}">
                <div>
                    <h2 class="text-lg font-black tracking-tight {app.lightMode ? 'text-zinc-900' : 'text-white'}">Připojit školní účet</h2>
                    <p class="text-[11px] font-semibold {app.lightMode ? 'text-zinc-500' : 'text-white/45'}">Bude připojen pod účet @{app.centralUser?.username || 'student'}</p>
                </div>
                <button aria-label="Zavřít" onclick={() => app.showLinkBakalariModal = false} class="w-9 h-9 {app.lightMode ? 'bg-black/5 text-zinc-500 hover:bg-black/10' : 'bg-white/5 text-white/40 hover:bg-white/10'} rounded-lg flex items-center justify-center">✕</button>
            </div>

            <div class="flex {app.lightMode ? 'bg-black/[0.05] ring-black/[0.07]' : 'bg-black/30 ring-white/10'} ring-1 ring-inset p-1 rounded-xl relative">
                <button
                    type="button"
                    onclick={() => { linkProvider = 'bakalari'; linkError = ''; edupageChoices = []; }}
                    class="flex-1 py-2 text-[12.5px] font-bold rounded-lg transition-colors z-10 {linkProvider === 'bakalari' ? 'bg-blue-600 text-white shadow-sm' : (app.lightMode ? 'text-zinc-500' : 'text-white/50')}"
                >
                    Bakaláři
                </button>
                <button
                    type="button"
                    onclick={() => { linkProvider = 'edupage'; linkError = ''; edupageChoices = []; }}
                    class="flex-1 py-2 text-[12.5px] font-bold rounded-lg transition-colors z-10 {linkProvider === 'edupage' ? 'bg-green-600 text-white shadow-sm' : (app.lightMode ? 'text-zinc-500' : 'text-white/50')}"
                >
                    EduPage
                </button>
            </div>

            {#if linkProvider === 'bakalari'}
                <div class="relative">
                    {#if linkBaseUrl}
                        <button type="button" onclick={() => { linkBaseUrl = ''; linkSearch = ''; }} class="w-full bg-blue-500/10 ring-1 ring-inset ring-blue-500/30 rounded-xl px-4 py-3 flex items-center justify-between text-left">
                            <div class="min-w-0 pr-2">
                                <div class="text-[10.5px] font-bold text-blue-500">Vybraná škola</div>
                                <div class="font-black text-[13px] truncate {app.lightMode ? 'text-zinc-900' : 'text-white'}">{linkSearch || linkBaseUrl}</div>
                            </div>
                            <span class="text-[11px] font-bold text-blue-400 shrink-0">Změnit</span>
                        </button>
                    {:else}
                        <input
                            bind:value={linkSearch}
                            placeholder={linkSchoolsLoading ? 'Načítám seznam škol...' : 'Název/město školy nebo https://...'}
                            class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3 outline-none font-semibold text-[13px] focus:ring-blue-500/50"
                        />
                        {#if filteredLinkSchools.length > 0}
                            <div class="mt-2 rounded-xl overflow-hidden shadow-xl max-h-44 overflow-y-auto no-scrollbar {app.lightMode ? 'bg-white ring-1 ring-black/10' : 'bg-[#1a1a1f] ring-1 ring-white/10'}">
                                {#each filteredLinkSchools as school}
                                    <button
                                        type="button"
                                        onclick={() => { linkBaseUrl = school.Url; linkSearch = school.Name; }}
                                        class="w-full text-left px-3.5 py-2.5 border-b {app.lightMode ? 'border-black/5 hover:bg-black/5' : 'border-white/5 hover:bg-white/5'} last:border-0"
                                    >
                                        <div class="font-bold text-[12.5px] truncate">{school.Name}</div>
                                        {#if school.City}
                                            <div class="text-[11px] opacity-50 truncate">{school.City}</div>
                                        {/if}
                                    </button>
                                {/each}
                            </div>
                        {/if}
                    {/if}
                </div>
            {:else}
                <input
                    bind:value={linkEdupageSubdomain}
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck="false"
                    placeholder="Subdoména školy (nepovinné, např. nazevskoly)"
                    class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3 outline-none font-semibold text-[13px] focus:ring-green-500/50"
                />
            {/if}

            <input
                bind:value={linkUsername}
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                placeholder={linkProvider === 'edupage' ? 'Přihlašovací jméno / e-mail' : 'Uživatelské jméno'}
                class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
            />

            <div class="relative">
                <input
                    bind:value={linkPassword}
                    type={showLinkPassword ? 'text' : 'password'}
                    onkeydown={(e) => e.key === 'Enter' && submitLinkSchool()}
                    placeholder="Heslo ke školnímu účtu"
                    class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 pr-16 py-3 outline-none font-semibold text-[13px] focus:ring-indigo-500/50"
                />
                {#if linkPassword}
                    <button
                        type="button"
                        onclick={() => showLinkPassword = !showLinkPassword}
                        class="absolute inset-y-0 right-3 flex items-center text-[11px] font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/50'}"
                    >
                        {showLinkPassword ? 'Skrýt' : 'Zobrazit'}
                    </button>
                {/if}
            </div>

            {#if edupageChoices.length > 0}
                <div class="space-y-1.5 p-3 rounded-xl ring-1 ring-inset {app.lightMode ? 'bg-emerald-50 ring-emerald-500/25' : 'bg-emerald-500/5 ring-emerald-500/25'}">
                    <p class="text-[11.5px] font-bold {app.lightMode ? 'text-emerald-800' : 'text-emerald-300'}">Vyber profil EduPage pro tento účet Student+:</p>
                    {#each edupageChoices as c}
                        <button
                            type="button"
                            disabled={isLinkingSchool}
                            onclick={() => submitLinkSchool({ selectedSubdomain: c.edupage, selectedUserId: c.userid })}
                            class="w-full p-2.5 rounded-lg text-left flex items-center justify-between gap-2 {app.lightMode ? 'bg-white hover:bg-emerald-100/60 ring-black/10' : 'bg-black/30 hover:bg-white/10 ring-white/10'} ring-1 ring-inset active:scale-[0.98] transition-[transform,background-color]"
                        >
                            <div class="min-w-0">
                                <div class="text-[12.5px] font-black truncate">{c.name}</div>
                                <div class="text-[10.5px] opacity-60 truncate">{c.portalUrl}{c.className ? ` · ${c.className}` : ''} · {c.typ}</div>
                            </div>
                            <span class="text-[11px] font-black text-emerald-500 shrink-0">Vybrat</span>
                        </button>
                    {/each}
                </div>
            {/if}

            {#if linkError}
                <div class="p-3 rounded-xl text-[12px] font-bold text-center {app.lightMode ? 'bg-red-500/10 text-red-700 ring-red-500/20' : 'bg-red-500/10 text-red-400 ring-red-500/20'} ring-1 ring-inset">
                    {linkError}
                </div>
            {/if}

            <button
                type="button"
                disabled={isLinkingSchool}
                onclick={() => submitLinkSchool()}
                class="btn btn-lg w-full text-white {linkProvider === 'edupage' ? 'bg-green-600 hover:bg-green-500' : 'bg-blue-600 hover:bg-blue-500'}"
            >
                {isLinkingSchool ? 'Připojuji školní účet...' : 'Ověřit a připojit školní účet'}
            </button>

            <p class="text-[11px] text-center leading-relaxed {app.lightMode ? 'text-zinc-500' : 'text-white/40'}">
                Jeden účet Student+ uchovává jednu školní integraci. Opětovné připojení nahradí tu stávající.
            </p>
        </div>
    </div>
{/if}

{#if app.contextMenu}
    {@const ctx = app.contextMenu}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9300]"
        onclick={() => app.closeContextMenu()}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={() => app.closeContextMenu()}
            role="dialog"
            aria-modal="true"
            aria-label={ctx.title}
            tabindex="-1"
            class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} p-5 pb-[calc(var(--sab)+1.25rem)] sm:pb-5 rounded-t-[28px] sm:rounded-[28px] flex flex-col gap-3 max-h-[82dvh] overflow-y-auto no-scrollbar"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => { if (e.key === 'Escape') app.closeContextMenu(); }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>

            <div class="px-1">
                <h3 class="text-[15px] font-black tracking-tight truncate">{ctx.title}</h3>
                {#if ctx.subtitle}
                    <p class="text-[11.5px] font-semibold truncate mt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/50'}">{ctx.subtitle}</p>
                {/if}
            </div>

            <div class="space-y-1.5">
                {#each ctx.items as item}
                    {@const rowClass =
                        item.tone === 'danger'
                            ? app.lightMode
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                              : 'bg-rose-500/12 hover:bg-rose-500/20 text-rose-300'
                            : item.tone === 'primary'
                              ? app.lightMode
                                ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                                : 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200'
                              : item.tone === 'success'
                                ? app.lightMode
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300'
                                : app.lightMode
                                  ? 'bg-white hover:bg-slate-50 text-zinc-900'
                                  : 'bg-white/[0.07] hover:bg-white/15 text-white'}
                    <button
                        type="button"
                        onclick={() => {
                            const run = item.onSelect;
                            app.closeContextMenu();
                            void run();
                        }}
                        class="w-full px-3.5 py-3 rounded-xl flex items-center gap-3 text-left transition-colors active:scale-[0.98] {rowClass}"
                    >
                        <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 {app.lightMode ? 'bg-black/[0.04]' : 'bg-white/[0.06]'}">
                            {#if item.icon === 'copy'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                            {:else if item.icon === 'check'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                            {:else if item.icon === 'filter'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
                            {:else if item.icon === 'calc'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/></svg>
                            {:else if item.icon === 'profile'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            {:else if item.icon === 'chat'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                            {:else if item.icon === 'refresh'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                            {:else if item.icon === 'trash'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            {:else if item.icon === 'plus'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            {:else if item.icon === 'bus'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>
                            {:else if item.icon === 'settings'}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                            {:else}
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
                            {/if}
                        </span>
                        <div class="min-w-0 flex-1">
                            <span class="block text-[13.5px] font-bold leading-tight truncate">{item.label}</span>
                            {#if item.sublabel}
                                <span class="block text-[11px] opacity-65 truncate mt-0.5">{item.sublabel}</span>
                            {/if}
                        </div>
                    </button>
                {/each}
            </div>
        </div>
    </div>
{/if}

<TransitCard {swipeToDismiss} />
<TutorialModal {swipeToDismiss} />
{#if app.isChatAccessible}
<QeroProfileModal />
<QeroContactModal />
<QeroChannelModal />
<QeroMessageMenuModal />
<QeroImagePreviewModal />
<QeroImageCropperModal
    file={qero.pendingCrop?.file ?? null}
    fileType={qero.pendingCrop?.fileType ?? 'PROFILE_PICTURE'}
    onCancel={() => qero.closeCropper()}
    onConfirm={async (croppedFile) => {
        const cb = qero.pendingCrop?.onConfirm;
        qero.closeCropper();
        if (cb) await cb(croppedFile);
    }}
/>
{/if}
