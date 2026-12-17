<script lang="ts">
    import { app, type ContextMenuItem } from '$lib/store.svelte';
    import { waapiFade, waapiSlideIn } from '$lib/animationEngine';
    import { longPress } from '$lib/longPress';
    import { untrack, tick } from 'svelte';

    let searchQuery = $state('');
    let isTakingLong = $state(false);

    $effect(() => {
        if (app.activeTab === 'menu' && app.menuView === 'komens' && app.komensTab === 'noticeboard') {
            untrack(() => {
                void app.fetchNoticeboard();
            });
        }
    });

    
    $effect(() => {
        if (app.komensTab === 'noticeboard' && app.loadingNoticeboard) {
            const t = setTimeout(() => {
                isTakingLong = true;
            }, 3000); 
            return () => clearTimeout(t);
        } else {
            isTakingLong = false;
        }
    });

    function stripHtml(html: string) {
        if (!html) return '';
        return html
            .replace(/<br\s*\/?>/gi, ' ')
            .replace(/<[^>]*>?/gm, ' ')
            .replace(/&nbsp;/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function getPreview(msg: any) {
        return app.messageIndex[msg.id]?.plainPreview ?? stripHtml(msg.text);
    }

    function hasDistinctPreview(msg: any): boolean {
        const preview = getPreview(msg).trim();
        if (!preview) return false;
        const subj = (msg.subject || '').replace(/(?:\.\.\.|…)+$/, '').trim();
        return Boolean(preview !== subj && (!subj || !subj.startsWith(preview)));
    }

    function openKomensContextMenu(msg: any, isSent: boolean) {
        const person = isSent ? msg.receiver : msg.sender;
        const needsConfirm = !isSent && msg.canConfirm && !msg.confirmed && !app.confirmedMessages.includes(msg.id);
        const items: ContextMenuItem[] = [
            {
                label: 'Otevřít zprávu',
                icon: 'open',
                tone: 'primary',
                onSelect: () => app.openMessageDetail(msg)
            }
        ];
        if (needsConfirm) {
            items.push({
                label: 'Potvrdit přečtení',
                icon: 'check',
                tone: 'success',
                onSelect: () => app.confirmMessage(msg)
            });
        }
        items.push({
            label: 'Zkopírovat text zprávy',
            icon: 'copy',
            onSelect: () => {
                const body = stripHtml(msg.text) || getPreview(msg);
                void app.copyToClipboard(`${msg.subject}\n${body}`, 'Text zprávy zkopírován');
            }
        });
        if (person) {
            items.push({
                label: 'Filtrovat podle osoby',
                sublabel: person,
                icon: 'filter',
                onSelect: () => {
                    searchQuery = person;
                }
            });
        }
        app.openContextMenu({
            title: msg.subject || 'Zpráva Komens',
            subtitle: person,
            items
        });
    }

    function normalize(text: string) {
        if (!text) return '';
        return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function matchesSearch(msg: any, q: string) {
        const indexed = app.messageIndex[msg.id];
        if (indexed) return indexed.searchKey.includes(q);
        return (
            normalize(msg.subject).includes(q) ||
            normalize(msg.sender || msg.receiver).includes(q) ||
            normalize(stripHtml(msg.text)).includes(q)
        );
    }

    function getInitials(name: string) {
        if (!name) return '?';

        let cleanName = name.split(',')[0];
        cleanName = cleanName.replace(/Rozeslání .*/, '').replace(/[\(\)]/g, '');
        cleanName = cleanName.replace(/[a-zA-ZáčďéěíňóřšťůúýžÁČĎÉĚÍŇÓŘŠŤŮÚÝŽ]+\./g, '');

        const parts = cleanName.trim().split(/\s+/).filter(Boolean);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        if (parts.length === 1) return parts[0][0].toUpperCase();
        return '?';
    }

    function getAvatarColor(name: string) {
        if (!name) return app.lightMode ? 'bg-slate-200 text-slate-600' : 'bg-zinc-800 text-zinc-400';

        const darkColors = [
            'bg-blue-900 text-blue-300', 'bg-emerald-900 text-emerald-300',
            'bg-rose-900 text-rose-300', 'bg-amber-900 text-amber-300',
            'bg-purple-900 text-purple-300', 'bg-cyan-900 text-cyan-300',
            'bg-pink-900 text-pink-300'
        ];

        const lightColors = [
            'bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700',
            'bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-700',
            'bg-purple-100 text-purple-700', 'bg-cyan-100 text-cyan-700',
            'bg-pink-100 text-pink-700'
        ];

        const colors = app.lightMode ? lightColors : darkColors;
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        return colors[Math.abs(hash) % colors.length];
    }

    let visibleCount = $state(25);

    $effect(() => {
        app.komensTab;
        searchQuery;
        visibleCount = 25;
    });

    function formatMsgDate(msg: any): string {
        if (msg._formattedDate) return msg._formattedDate;
        if (!msg.date) return '';
        const d = new Date(msg.date);
        return isNaN(d.getTime()) ? '' : `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
    }

    const normalizedQuery = $derived(searchQuery ? normalize(searchQuery) : '');

    const filteredReceived = $derived(
        app.chronologicMessages.filter((m: any) => {
            if (!normalizedQuery) return true;
            return matchesSearch(m, normalizedQuery);
        })
    );

    const filteredSent = $derived(
        (app.data?.sentMessages || []).filter((m: any) => {
            if (!normalizedQuery) return true;
            return matchesSearch(m, normalizedQuery);
        })
    );

    const filteredNoticeboard = $derived(
        app.noticeboardMessages.filter((m: any) => {
            if (!normalizedQuery) return true;
            return matchesSearch(m, normalizedQuery);
        })
    );

    const activeListLength = $derived(
        app.komensTab === 'received'
            ? filteredReceived.length
            : app.komensTab === 'sent'
              ? filteredSent.length
              : filteredNoticeboard.length
    );

    const hasMore = $derived(activeListLength > visibleCount);

    function loadMore() {
        if (visibleCount < activeListLength) {
            visibleCount = Math.min(visibleCount + 25, activeListLength);
        }
    }

    function autoLoadSentinel(node: HTMLElement) {
        const scrollRoot = node.closest('.menu-layer') as HTMLElement | null;
        let rafId = 0;

        const checkAndLoad = () => {
            if (app.activeTab !== 'menu' || app.menuView !== 'komens') return;
            if (visibleCount >= activeListLength) return;
            if (scrollRoot) {
                const remaining = scrollRoot.scrollHeight - scrollRoot.scrollTop - scrollRoot.clientHeight;
                if (remaining < 700) {
                    loadMore();
                }
                return;
            }
            const rect = node.getBoundingClientRect();
            if (rect.top <= window.innerHeight + 700) {
                loadMore();
            }
        };

        const scheduleCheck = () => {
            if (rafId) return;
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                checkAndLoad();
            });
        };

        const observer = typeof IntersectionObserver !== 'undefined'
            ? new IntersectionObserver(
                  (entries) => {
                      if (entries.some((e) => e.isIntersecting)) {
                          scheduleCheck();
                      }
                  },
                  {
                      root: scrollRoot,
                      rootMargin: '0px 0px 700px 0px',
                      threshold: 0
                  }
              )
            : null;

        observer?.observe(node);
        scrollRoot?.addEventListener('scroll', scheduleCheck, { passive: true });
        void tick().then(scheduleCheck);

        return {
            destroy() {
                if (rafId) cancelAnimationFrame(rafId);
                observer?.disconnect();
                scrollRoot?.removeEventListener('scroll', scheduleCheck);
            }
        };
    }
</script>

<div class="flex items-center gap-3 px-1 mb-5 mt-2">
    <div class="relative flex-1">
        <svg class="absolute left-4 top-1/2 -translate-y-1/2 {app.lightMode ? 'text-blue-500/60' : 'text-blue-400/60'}" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input bind:value={searchQuery} type="text" placeholder="Hledat ve zprávách..." class="w-full pl-11 pr-4 py-3.5 outline-none text-[15px] font-bold transition-colors {app.lightMode ? 'bg-white rounded-xl border border-slate-200/90 text-slate-900 placeholder:text-slate-400 focus:border-blue-500/40' : 'surface-card text-white placeholder:text-white/40 focus:border-blue-500/40'}" />
    </div>
    <button aria-label="Nová zpráva" onclick={() => app.openNewMessage()} class="shrink-0 flex items-center justify-center w-[52px] h-[52px] bg-blue-600 text-white rounded-xl active:scale-95 transition-transform">
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
    </button>
</div>

<div class="space-y-3 no-blur-list">
    {#if (app.loading && !app.data) || (app.komensTab === 'noticeboard' && app.loadingNoticeboard)}

        
        {#if isTakingLong}
            <div class="mb-4 p-3.5 rounded-xl {app.lightMode ? 'bg-amber-50 text-amber-700 border border-amber-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'} flex items-start gap-3" in:waapiFade>
                <div class="mt-0.5 shrink-0 animate-spin">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                </div>
                <p class="text-[13px] font-bold leading-snug">Vydržte, prosím. Školnímu serveru tento požadavek obvykle trochu trvá...</p>
            </div>
        {/if}

        
        {#each Array(5) as _}
            <div class="w-full rounded-xl p-4 {app.lightMode ? 'bg-white border border-slate-200/70' : 'bg-white/5 border border-white/5'} flex gap-3.5 items-start skeleton">
                <div class="shrink-0 mt-0.5">
                    <div class="w-11 h-11 rounded-lg {app.lightMode ? 'bg-slate-200/70' : 'bg-white/10'}"></div>
                </div>
                <div class="flex-1 min-w-0 flex flex-col justify-center space-y-2.5 mt-1">
                    <div class="flex justify-between items-center w-full">
                        <div class="h-3.5 w-32 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                        <div class="h-2.5 w-16 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} opacity-50"></div>
                    </div>
                    <div class="h-3 w-48 rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'}"></div>
                    <div class="h-2 w-full rounded-full {app.lightMode ? 'bg-slate-200' : 'bg-white/10'} opacity-50"></div>
                </div>
            </div>
        {/each}
    {:else}

        
        {#if app.komensTab === 'received'}

            {#if filteredReceived.length === 0}
                <div class="text-center py-16 px-4 mt-6 flex flex-col items-center justify-center" in:waapiFade>
                    {#if searchQuery !== ''}
                        <div class="w-16 h-16 icon-squircle {app.lightMode ? 'bg-slate-200/70 text-slate-400' : 'bg-white/5 text-white/40'} flex items-center justify-center mb-4 border border-white/10">
                            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="9" y1="9" x2="13" y2="13"/><line x1="13" y1="9" x2="9" y2="13"/></svg>
                        </div>
                        <h3 class="text-[16px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Žádné výsledky</h3>
                        <p class="text-[13px] font-medium mt-1.5 {app.lightMode ? 'text-slate-500' : 'text-white/40'}">Pro výraz "{searchQuery}" nebylo nic nalezeno.</p>
                    {:else}
                        <div class="w-20 h-20 icon-squircle bg-blue-500/10 {app.lightMode ? 'text-blue-500 border-blue-500/20' : 'text-blue-400 border-white/10'} flex items-center justify-center mb-5 border">
                            <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                        </div>
                        <h3 class="text-[16px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Žádné přijaté zprávy</h3>
                        <p class="text-[13px] font-medium mt-2 leading-relaxed max-w-[250px] {app.lightMode ? 'text-slate-500' : 'text-white/40'}">
                            Tvoje schránka je momentálně prázdná.
                        </p>
                    {/if}
                </div>
            {/if}

            {#each filteredReceived.slice(0, visibleCount) as msg (msg.id)}
                {@const isUnread = msg.unread}
                {@const needsConfirm = msg.canConfirm && !msg.confirmed && !app.confirmedMessages.includes(msg.id)}
                {@const isHighlighted = isUnread || needsConfirm}

                <button use:longPress={() => openKomensContextMenu(msg, false)} onclick={() => app.openMessageDetail(msg)} class="cv-item w-full text-left p-4 flex gap-3.5 items-start {isHighlighted ? (app.lightMode ? 'bg-blue-50/90 border border-blue-500/30 rounded-xl' : 'bg-blue-500/10 border border-blue-500/30 rounded-xl') : (app.lightMode ? 'bg-white border border-slate-200/80 hover:bg-slate-50 rounded-xl active:scale-[0.98] transition-transform' : 'surface-card surface-card-interactive')}">

                    <div class="relative shrink-0 mt-0.5">
                        <div class="w-11 h-11 icon-squircle flex items-center justify-center text-[15px] font-black tracking-tighter {getAvatarColor(msg.sender)}">
                            {getInitials(msg.sender)}
                        </div>

                        {#if isUnread}
                            <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-blue-500 border-2 {app.lightMode ? 'border-white' : 'border-[#18181b]'}"></span>
                        {:else if needsConfirm}
                            <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-orange-500 border-2 {app.lightMode ? 'border-white' : 'border-[#18181b]'}"></span>
                        {/if}
                    </div>

                    <div class="flex-1 min-w-0 flex flex-col justify-center">
                        <div class="flex justify-between items-baseline gap-2 mb-0.5">
                            <h3 class="text-[14px] font-black truncate {app.lightMode ? 'text-slate-900' : 'text-white/95'}">{msg.sender}</h3>
                            <span class="text-[11px] font-bold shrink-0 {app.lightMode ? 'text-slate-400' : 'text-white/40'}">{formatMsgDate(msg)}</span>
                        </div>

                        <div class="flex items-start gap-1.5 mb-1">
                            <p class="text-[14px] font-bold leading-snug line-clamp-2 break-words flex-1 min-w-0 {isHighlighted ? (app.lightMode ? 'text-blue-600' : 'text-blue-400') : (app.lightMode ? 'text-slate-700' : 'text-white/80')}">{msg.subject}</p>
                            {#if msg.attachments && msg.attachments.length > 0}
                                <svg class="shrink-0 mt-0.5 {app.lightMode ? 'text-slate-400' : 'text-white/40'}" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                            {/if}
                        </div>

                        {#if hasDistinctPreview(msg)}
                            <p class="text-[13px] font-medium line-clamp-2 leading-snug {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{getPreview(msg)}</p>
                        {/if}

                        {#if needsConfirm}
                            <div class="mt-2.5">
                                <span class="text-[11px] font-bold {app.lightMode ? 'text-orange-600 bg-orange-500/12 border-orange-500/25' : 'text-orange-500 bg-orange-500/10 border-orange-500/20'} px-2.5 py-1 border rounded-md">Vyžaduje potvrzení</span>
                            </div>
                        {/if}
                    </div>
                </button>
            {/each}

        
        {:else if app.komensTab === 'sent'}

            {#if filteredSent.length === 0}
                <div class="text-center py-16 px-4 mt-6 flex flex-col items-center justify-center" in:waapiFade>
                    {#if searchQuery !== ''}
                        <div class="w-16 h-16 icon-squircle {app.lightMode ? 'bg-slate-200/70 text-slate-400' : 'bg-white/5 text-white/40'} flex items-center justify-center mb-4 border border-white/10">
                            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="9" y1="9" x2="13" y2="13"/><line x1="13" y1="9" x2="9" y2="13"/></svg>
                        </div>
                        <h3 class="text-[16px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Žádné výsledky</h3>
                        <p class="text-[13px] font-medium mt-1.5 {app.lightMode ? 'text-slate-500' : 'text-white/40'}">Pro výraz "{searchQuery}" nebylo nic nalezeno.</p>
                    {:else}
                        <div class="w-20 h-20 icon-squircle bg-blue-500/10 {app.lightMode ? 'text-blue-500 border-blue-500/20' : 'text-blue-400 border-white/10'} flex items-center justify-center mb-5 border">
                            <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
                        </div>
                        <h3 class="text-[16px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Žádné odeslané zprávy</h3>
                        <p class="text-[13px] font-medium mt-2 leading-relaxed max-w-[250px] {app.lightMode ? 'text-slate-500' : 'text-white/40'}">
                            Zatím jsi přes Komens neodeslal žádnou zprávu.
                        </p>
                    {/if}
                </div>
            {/if}

            {#each filteredSent.slice(0, visibleCount) as msg}
                <button use:longPress={() => openKomensContextMenu(msg, true)} onclick={() => app.openMessageDetail(msg)} class="cv-item w-full text-left p-4 flex gap-3.5 items-start {app.lightMode ? 'bg-white border border-slate-200/80 hover:bg-slate-50 rounded-xl active:scale-[0.98] transition-transform' : 'surface-card surface-card-interactive'}">

                    <div class="relative shrink-0 mt-0.5">
                        <div class="w-11 h-11 icon-squircle flex items-center justify-center text-[15px] font-black tracking-tighter {getAvatarColor(msg.receiver)}">
                            {getInitials(msg.receiver)}
                        </div>
                        <div class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center {app.lightMode ? 'bg-slate-200 text-slate-600 border-white' : 'bg-[#18181b] text-white/50 border-[#18181b]'} border-2">
                            <svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>
                        </div>
                    </div>

                    <div class="flex-1 min-w-0 flex flex-col justify-center">
                        <div class="flex justify-between items-baseline gap-2 mb-0.5">
                            <h3 class="text-[14px] font-black truncate {app.lightMode ? 'text-slate-900' : 'text-white/95'}">{msg.receiver}</h3>
                            <span class="text-[11px] font-bold shrink-0 {app.lightMode ? 'text-slate-400' : 'text-white/40'}">{formatMsgDate(msg)}</span>
                        </div>

                        <div class="flex items-start gap-1.5 mb-1">
                            <p class="text-[14px] font-bold leading-snug line-clamp-2 break-words flex-1 min-w-0 {app.lightMode ? 'text-slate-700' : 'text-white/80'}">{msg.subject}</p>
                            {#if msg.attachments && msg.attachments.length > 0}
                                <svg class="shrink-0 mt-0.5 {app.lightMode ? 'text-slate-400' : 'text-white/40'}" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                            {/if}
                        </div>

                        {#if hasDistinctPreview(msg)}
                            <p class="text-[13px] font-medium line-clamp-2 leading-snug {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{getPreview(msg)}</p>
                        {/if}
                    </div>
                </button>
            {/each}

        
        {:else if app.komensTab === 'noticeboard'}

            {#if filteredNoticeboard.length === 0}
                <div class="text-center py-16 px-4 mt-6 flex flex-col items-center justify-center" in:waapiFade>
                    {#if searchQuery !== ''}
                        <div class="w-16 h-16 icon-squircle {app.lightMode ? 'bg-slate-200/70 text-slate-400' : 'bg-white/5 text-white/40'} flex items-center justify-center mb-4 border border-white/10">
                            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="9" y1="9" x2="13" y2="13"/><line x1="13" y1="9" x2="9" y2="13"/></svg>
                        </div>
                        <h3 class="text-[16px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Žádné výsledky</h3>
                        <p class="text-[13px] font-medium mt-1.5 {app.lightMode ? 'text-slate-500' : 'text-white/40'}">Pro výraz "{searchQuery}" nebylo nic nalezeno.</p>
                    {:else}
                        <div class="w-20 h-20 icon-squircle bg-blue-500/10 {app.lightMode ? 'text-blue-500 border-blue-500/20' : 'text-blue-400 border-white/10'} flex items-center justify-center mb-5 border">
                            <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.5V9a3 3 0 0 1 6 0v1.5a4 4 0 0 0 2.5 3.7A1.5 1.5 0 0 1 17 17H7a1.5 1.5 0 0 1-.5-2.8A4 4 0 0 0 9 10.5z"/></svg>
                        </div>
                        <h3 class="text-[16px] font-bold {app.lightMode ? 'text-slate-900' : 'text-white'}">Žádná oznámení</h3>
                        <p class="text-[13px] font-medium mt-2 leading-relaxed max-w-[250px] {app.lightMode ? 'text-slate-500' : 'text-white/40'}">
                            Na školní nástěnce zatím není nic nového.
                        </p>
                    {/if}
                </div>
            {/if}

            {#each filteredNoticeboard.slice(0, visibleCount) as msg}
                <button use:longPress={() => openKomensContextMenu(msg, false)} onclick={() => app.openMessageDetail(msg)} class="cv-item w-full text-left p-4 flex gap-3.5 items-start {app.lightMode ? 'bg-white border border-slate-200/80 hover:bg-slate-50 rounded-xl active:scale-[0.98] transition-transform' : 'surface-card surface-card-interactive'}">

                    <div class="relative shrink-0 mt-0.5">
                        <div class="w-11 h-11 icon-squircle flex items-center justify-center text-[15px] font-black tracking-tighter {getAvatarColor(msg.sender)}">
                            {getInitials(msg.sender)}
                        </div>
                        <div class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center {app.lightMode ? 'bg-amber-100 text-amber-600 border-white' : 'bg-yellow-500/20 text-yellow-500 border-[#18181b]'} border-2">
                            <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
                        </div>
                    </div>

                    <div class="flex-1 min-w-0 flex flex-col justify-center">
                        <div class="flex justify-between items-baseline gap-2 mb-0.5">
                            <h3 class="text-[14px] font-black truncate {app.lightMode ? 'text-slate-900' : 'text-white/95'}">{msg.sender}</h3>
                            <span class="text-[11px] font-bold shrink-0 {app.lightMode ? 'text-slate-400' : 'text-white/40'}">{formatMsgDate(msg)}</span>
                        </div>

                        <div class="flex items-start gap-1.5 mb-1">
                            <p class="text-[14px] font-bold leading-snug line-clamp-2 break-words flex-1 min-w-0 {app.lightMode ? 'text-slate-700' : 'text-white/80'}">{msg.subject}</p>
                            {#if msg.attachments && msg.attachments.length > 0}
                                <svg class="shrink-0 mt-0.5 {app.lightMode ? 'text-slate-400' : 'text-white/40'}" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                            {/if}
                        </div>

                        {#if hasDistinctPreview(msg)}
                            <p class="text-[13px] font-medium line-clamp-2 leading-snug {app.lightMode ? 'text-slate-500' : 'text-white/50'}">{getPreview(msg)}</p>
                        {/if}
                    </div>
                </button>
            {/each}
        {/if}

        {#if hasMore}
            <div use:autoLoadSentinel class="pt-1">
                <button
                    type="button"
                    onclick={() => loadMore()}
                    class="w-full py-3 rounded-xl surface-card surface-card-interactive text-center text-[13px] font-bold {app.lightMode ? 'text-blue-600' : 'text-blue-400'}"
                >
                    Zobrazit další ({activeListLength - visibleCount})
                </button>
            </div>
        {/if}
    {/if}
</div>
