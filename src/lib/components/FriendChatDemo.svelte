<script lang="ts">
    import { tick } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { haptic, waapiFade } from '$lib/animationEngine';

    interface DemoMessage {
        id: string;
        fromMe: boolean;
        sender: string;
        text: string;
        time: string;
    }

    interface DemoConversation {
        id: string;
        name: string;
        initials: string;
        avatarClass: string;
        subtitle: string;
        badge?: string;
        online: boolean;
        unread: number;
        lastTime: string;
        autoReplies: string[];
        messages: DemoMessage[];
    }

    const QUICK_CHIPS = ['Ahoj!', 'Pošlu zápisky', 'Kdy začíná hodina?', 'Super, díky 👍'];

    let conversations = $state<DemoConversation[]>([
        {
            id: 'trida',
            name: 'Třídní chat',
            initials: 'TČ',
            avatarClass: 'bg-blue-500/15 text-blue-500 ring-blue-500/25',
            subtitle: '24 členů · 6 online',
            online: true,
            unread: 2,
            lastTime: '08:42',
            autoReplies: [
                'Díky moc, přesně tohle jsem potřeboval! 🙌',
                'Super, mrknu na to hned o přestávce.'
            ],
            messages: [
                {
                    id: 't1',
                    fromMe: false,
                    sender: 'Matěj Novotný',
                    text: 'Kdo má zápisky z chemie na zítřejší test z alkanů?',
                    time: '08:36'
                },
                {
                    id: 't2',
                    fromMe: false,
                    sender: 'Klára Dvořáková',
                    text: 'Já mám nafocený celý sešit, za chvilku to sem hodím.',
                    time: '08:39'
                },
                {
                    id: 't3',
                    fromMe: false,
                    sender: 'Matěj Novotný',
                    text: 'Pecka, díky! A nevíte někdo v jaké učebně máme angličtinu?',
                    time: '08:42'
                }
            ]
        },
        {
            id: 'kamarad',
            name: 'Kamarád · ChatApp Dev',
            initials: 'CA',
            avatarClass: 'bg-sky-500/15 text-sky-500 ring-sky-500/25',
            subtitle: 'Online · OAuth 2.0 ověřeno',
            badge: 'Dev',
            online: true,
            unread: 1,
            lastTime: '08:15',
            autoReplies: [
                'Zpráva dorazila přes ChatApp demo! Po napojení mého backendu tohle pojede naplno přes Student+ OAuth token 🚀',
                'Paráda, autentizace přes Student+ už drží a chat reaguje v reálném čase.'
            ],
            messages: [
                {
                    id: 'k1',
                    fromMe: false,
                    sender: 'ChatApp Dev',
                    text: 'Přihlášení přes Student+ OAuth už běží! Napiš sem zprávu a otestuj demo 👇',
                    time: '08:15'
                }
            ]
        },
        {
            id: 'matika',
            name: 'Studijní skupina · Matematika',
            initials: 'MA',
            avatarClass: 'bg-indigo-500/15 text-indigo-500 ring-indigo-500/25',
            subtitle: '8 členů · 2 online',
            online: true,
            unread: 0,
            lastTime: 'Včera',
            autoReplies: [
                'Jo, ten třetí krok vychází po dosazení x = 4.',
                'Kdyžtak po škole projdeme i ty slovní úlohy.'
            ],
            messages: [
                {
                    id: 'm1',
                    fromMe: true,
                    sender: 'Já',
                    text: 'Máte už ten příklad 4b ze cvičení na soustavy?',
                    time: '17:12'
                },
                {
                    id: 'm2',
                    fromMe: false,
                    sender: 'Klára Dvořáková',
                    text: 'Posílám postup k soustavám dvou rovnic – stačí vynásobit druhou rovnici dvěma.',
                    time: '17:19'
                }
            ]
        },
        {
            id: 'burza',
            name: 'Školní burza učebnic',
            initials: 'BU',
            avatarClass: 'bg-emerald-500/15 text-emerald-500 ring-emerald-500/25',
            subtitle: 'Veřejný kanál školy',
            online: false,
            unread: 0,
            lastTime: 'Po',
            autoReplies: [
                'Ještě ji mám volnou, můžu ji zítra přinést do školy.',
                'Jasně, můžeme se potkat o velké přestávce před sborovnou.'
            ],
            messages: [
                {
                    id: 'b1',
                    fromMe: false,
                    sender: 'Adam Král',
                    text: 'Prodám učebnici němčiny pro 2. ročník, jako nová (150 Kč).',
                    time: '14:05'
                }
            ]
        }
    ]);

    let searchQuery = $state('');
    let draft = $state('');
    let typingInChatId = $state<string | null>(null);
    let replyTimer: any = null;
    let threadEndRef = $state<HTMLElement | null>(null);

    const activeChat = $derived(
        app.activeDemoChatId ? conversations.find((c) => c.id === app.activeDemoChatId) || null : null
    );

    const filteredConversations = $derived.by(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return conversations;
        return conversations.filter((c) => {
            const last = c.messages[c.messages.length - 1]?.text || '';
            return c.name.toLowerCase().includes(q) || last.toLowerCase().includes(q);
        });
    });

    const userLabel = $derived(
        app.centralUser?.displayName || app.cleanName || app.centralUser?.username || 'Student'
    );
    const usernameTag = $derived(app.centralUser?.username ? `@${app.centralUser.username}` : 'Student+ účet');

    function nowHm(): string {
        const d = new Date();
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    async function scrollToThreadBottom() {
        await tick();
        threadEndRef?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    function openConversation(conv: DemoConversation) {
        haptic('light');
        conv.unread = 0;
        app.activeDemoChatId = conv.id;
        scrollToThreadBottom();
    }

    function closeConversation() {
        haptic('tick');
        app.activeDemoChatId = null;
    }

    async function sendDemoMessage(customText?: string) {
        if (!activeChat) return;
        const text = (customText ?? draft).trim();
        if (!text) return;

        haptic('light');
        const targetId = activeChat.id;
        const timeStr = nowHm();

        activeChat.messages.push({
            id: `u_${Date.now()}`,
            fromMe: true,
            sender: userLabel,
            text,
            time: timeStr
        });
        activeChat.lastTime = timeStr;
        if (!customText) draft = '';
        await scrollToThreadBottom();

        if (replyTimer) clearTimeout(replyTimer);
        typingInChatId = targetId;
        replyTimer = setTimeout(async () => {
            const target = conversations.find((c) => c.id === targetId);
            if (target && target.autoReplies.length > 0) {
                const replyIdx = target.messages.filter((m) => m.fromMe).length % target.autoReplies.length;
                const senderName =
                    target.id === 'kamarad'
                        ? 'ChatApp Dev'
                        : target.id === 'burza'
                          ? 'Adam Král'
                          : target.id === 'matika'
                            ? 'Klára Dvořáková'
                            : 'Matěj Novotný';
                const replyTime = nowHm();
                target.messages.push({
                    id: `r_${Date.now()}`,
                    fromMe: false,
                    sender: senderName,
                    text: target.autoReplies[replyIdx],
                    time: replyTime
                });
                target.lastTime = replyTime;
                if (app.activeDemoChatId !== targetId) {
                    target.unread += 1;
                }
            }
            typingInChatId = null;
            await scrollToThreadBottom();
        }, 850);
    }

    function handleDraftKeydown(e: KeyboardEvent) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendDemoMessage();
        }
    }
</script>

{#if activeChat}
    <div class="flex flex-col flex-1 min-h-0" in:waapiFade>
        <div
            class="rounded-2xl p-3 mb-3 flex items-center gap-3 ring-1 ring-inset {app.lightMode
                ? 'bg-white ring-slate-200/90 shadow-xs'
                : 'surface-card ring-white/10'}"
        >
            <button
                type="button"
                aria-label="Zpět na seznam chatů"
                onclick={closeConversation}
                class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform active:scale-95 {app.lightMode
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    : 'bg-white/5 hover:bg-white/10 text-white/80'}"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <polyline points="15 18 9 12 15 6" />
                </svg>
            </button>

            <div class="relative shrink-0">
                <div class="w-10 h-10 rounded-xl ring-1 ring-inset flex items-center justify-center font-black text-xs {activeChat.avatarClass}">
                    {activeChat.initials}
                </div>
                {#if activeChat.online}
                    <span class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 {app.lightMode ? 'ring-white' : 'ring-[#141418]'}"></span>
                {/if}
            </div>

            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5">
                    <h3 class="text-[14px] font-black truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">{activeChat.name}</h3>
                    <span class="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-500 shrink-0">Demo</span>
                </div>
                <p class="text-[11px] font-semibold truncate {app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                    {typingInChatId === activeChat.id ? 'píše...' : activeChat.subtitle}
                </p>
            </div>
        </div>

        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5 mb-1 shrink-0" data-no-swipe>
            {#each QUICK_CHIPS as chip}
                <button
                    type="button"
                    onclick={() => sendDemoMessage(chip)}
                    class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold transition-transform active:scale-95 ring-1 ring-inset {app.lightMode
                        ? 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
                        : 'bg-white/[0.05] text-white/80 ring-white/10 hover:bg-white/10'}"
                >
                    {chip}
                </button>
            {/each}
        </div>

        <div class="flex-1 space-y-2.5 pb-3" data-no-swipe>
            {#each activeChat.messages as msg (msg.id)}
                <div class="flex flex-col {msg.fromMe ? 'items-end' : 'items-start'}">
                    {#if !msg.fromMe}
                        <span class="text-[10.5px] font-bold mb-1 px-1 {app.lightMode ? 'text-slate-500' : 'text-white/45'}">{msg.sender}</span>
                    {/if}
                    <div
                        class="max-w-[84%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-snug {msg.fromMe
                            ? 'bg-blue-600 text-white rounded-br-md shadow-xs'
                            : app.lightMode
                              ? 'bg-white text-slate-900 ring-1 ring-inset ring-slate-200/90 rounded-bl-md shadow-xs'
                              : 'surface-card text-white/95 rounded-bl-md'}"
                    >
                        <p class="font-medium whitespace-pre-wrap break-words">{msg.text}</p>
                        <div class="flex items-center justify-end gap-1 mt-1 text-[10px] font-bold {msg.fromMe ? 'text-white/75' : app.lightMode ? 'text-slate-400' : 'text-white/40'}">
                            <span>{msg.time}</span>
                            {#if msg.fromMe}
                                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                                    <path d="M18 6 7 17l-5-5" />
                                    <path d="m22 10-7.5 7.5L13 16" />
                                </svg>
                            {/if}
                        </div>
                    </div>
                </div>
            {/each}

            {#if typingInChatId === activeChat.id}
                <div class="flex items-start" in:waapiFade>
                    <div class="rounded-2xl rounded-bl-md px-3.5 py-2.5 {app.lightMode ? 'bg-white ring-1 ring-inset ring-slate-200/90' : 'surface-card'}">
                        <div class="flex items-center gap-1">
                            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce"></span>
                            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:150ms]"></span>
                            <span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:300ms]"></span>
                        </div>
                    </div>
                </div>
            {/if}
            <div bind:this={threadEndRef} class="h-1"></div>
        </div>

        <div
            data-no-swipe
            class="sticky bottom-2 mt-auto rounded-2xl p-2 flex items-center gap-2 ring-1 ring-inset {app.lightMode
                ? 'bg-white/95 ring-slate-200 shadow-sm'
                : 'surface-card ring-white/15'}"
        >
            <input
                bind:value={draft}
                onkeydown={handleDraftKeydown}
                type="text"
                placeholder="Napiš zprávu do dema..."
                class="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-[14px] font-semibold outline-none {app.lightMode
                    ? 'text-slate-900 placeholder:text-slate-400'
                    : 'text-white placeholder:text-white/40'}"
            />
            <button
                type="button"
                aria-label="Odeslat zprávu"
                disabled={!draft.trim()}
                onclick={() => sendDemoMessage()}
                class="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 transition-all active:scale-95 disabled:opacity-35"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
            </button>
        </div>
    </div>
{:else}
    <div class="space-y-3" in:waapiFade>
        <div
            class="rounded-2xl p-4 ring-1 ring-inset {app.lightMode
                ? 'bg-white ring-slate-200/90 shadow-xs'
                : 'surface-card ring-blue-500/20'}"
        >
            <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-[14px] font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">Student Chat</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-500 ring-1 ring-inset ring-blue-500/25">
                            Demo
                        </span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 ring-1 ring-inset ring-emerald-500/25">
                            OAuth 2.0 · Student+
                        </span>
                    </div>
                    <p class="text-[12px] font-semibold mt-1.5 {app.lightMode ? 'text-slate-600' : 'text-white/60'}">
                        Přihlášen jako <span class="font-black {app.lightMode ? 'text-slate-900' : 'text-white'}">{userLabel}</span> ({usernameTag}). Lokální náhled připravený na backend kamaráda.
                    </p>
                </div>
            </div>
        </div>

        <div class="relative">
            <svg
                class="absolute left-3.5 top-1/2 -translate-y-1/2 {app.lightMode ? 'text-blue-500/60' : 'text-blue-400/60'}"
                xmlns="http://www.w3.org/2000/svg"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
            >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
            </svg>
            <input
                bind:value={searchQuery}
                type="text"
                placeholder="Hledat v chatech..."
                class="w-full pl-10 pr-4 py-3 outline-none text-[14px] font-bold transition-colors {app.lightMode
                    ? 'bg-white rounded-xl border border-slate-200/90 text-slate-900 placeholder:text-slate-400 focus:border-blue-500/50'
                    : 'surface-card rounded-xl text-white placeholder:text-white/40 focus:border-blue-500/40'}"
            />
        </div>

        <div class="space-y-2">
            {#each filteredConversations as conv (conv.id)}
                {@const lastMsg = conv.messages[conv.messages.length - 1]}
                <button
                    type="button"
                    onclick={() => openConversation(conv)}
                    class="w-full rounded-2xl p-3.5 flex items-center gap-3.5 text-left transition-transform active:scale-[0.985] ring-1 ring-inset {app.lightMode
                        ? 'bg-white hover:bg-slate-50 ring-slate-200/90 shadow-xs'
                        : 'surface-card surface-card-interactive ring-white/[0.08]'}"
                >
                    <div class="relative shrink-0">
                        <div class="w-11 h-11 rounded-xl ring-1 ring-inset flex items-center justify-center font-black text-sm {conv.avatarClass}">
                            {conv.initials}
                        </div>
                        {#if conv.online}
                            <span class="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 {app.lightMode ? 'ring-white' : 'ring-[#141418]'}"></span>
                        {/if}
                    </div>

                    <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-[14px] font-black truncate {app.lightMode ? 'text-slate-900' : 'text-white'}">{conv.name}</span>
                                {#if conv.badge}
                                    <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-black bg-sky-500/15 text-sky-500 shrink-0">{conv.badge}</span>
                                {/if}
                            </div>
                            <span class="text-[11px] font-bold shrink-0 {conv.unread > 0 ? 'text-blue-500' : app.lightMode ? 'text-slate-400' : 'text-white/40'}">
                                {conv.lastTime}
                            </span>
                        </div>
                        <div class="flex items-center justify-between gap-2 mt-0.5">
                            <p class="text-[12.5px] font-medium truncate {conv.unread > 0 ? (app.lightMode ? 'text-slate-800 font-bold' : 'text-white/90 font-semibold') : app.lightMode ? 'text-slate-500' : 'text-white/50'}">
                                {#if lastMsg}
                                    {lastMsg.fromMe ? `Já: ${lastMsg.text}` : lastMsg.text}
                                {/if}
                            </p>
                            {#if conv.unread > 0}
                                <span class="min-w-5 h-5 px-1.5 rounded-full bg-blue-500 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                                    {conv.unread}
                                </span>
                            {/if}
                        </div>
                    </div>
                </button>
            {:else}
                <div class="text-center py-12 opacity-60">
                    <p class="text-sm font-bold {app.lightMode ? 'text-slate-600' : 'text-white/60'}">Žádný chat neodpovídá hledání</p>
                </div>
            {/each}
        </div>
    </div>
{/if}
