<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { haptic, waapiFade, waapiFadeOut, waapiSheetIn, waapiSheetOut } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
    import { formatQeroTime } from './qeroUtils';
    import QeroFormattedText from './QeroFormattedText.svelte';

    let confirmDelete = $state(false);

    $effect(() => {
        qero.messageMenu;
        confirmDelete = false;
    });

    function close() {
        confirmDelete = false;
        qero.closeMessageMenu();
    }

    async function copyText() {
        const menu = qero.messageMenu;
        if (!menu) return;
        try {
            await navigator.clipboard.writeText(menu.msg.text);
            haptic('light');
            app.addToast('Zpráva zkopírována.', 'success');
        } catch {}
        close();
    }

    async function deleteMessage() {
        const menu = qero.messageMenu;
        if (!menu) return;
        if (!confirmDelete) {
            confirmDelete = true;
            return;
        }
        const { chatId, msg } = menu;
        close();
        await qero.deleteMessage(chatId, msg.id);
    }
</script>

{#if qero.messageMenu}
    {@const menu = qero.messageMenu}
    {@const isMine = menu.msg.authorId === qero.user?.id}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9100]"
        onclick={close}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={close}
            role="dialog"
            aria-modal="true"
            aria-label="Možnosti zprávy"
            tabindex="-1"
            class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} p-5 pb-[calc(var(--sab)+1.25rem)] sm:pb-5 rounded-t-[28px] sm:rounded-[28px] flex flex-col gap-3"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => { if (e.key === 'Escape') close(); }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class="{modalHandleClass(app.lightMode)} -mt-1"></div>

            <div class="rounded-xl p-3 {app.lightMode ? 'bg-white ring-1 ring-black/5' : 'bg-white/[0.06] ring-1 ring-white/10'}">
                <div class="flex items-center justify-between gap-2 text-[11px] font-bold {app.lightMode ? 'text-zinc-500' : 'text-white/50'} mb-1">
                    <span>{menu.authorName}</span>
                    <span>{formatQeroTime(menu.msg.createdAt)}</span>
                </div>
                <p class="text-[13px] font-medium line-clamp-3 whitespace-pre-wrap break-words">
                    <QeroFormattedText text={menu.msg.text} compact />
                </p>
            </div>

            <div class="space-y-1.5">
                {#if !menu.locked}
                    <button
                        type="button"
                        onclick={() => { const fn = menu.onReply; const m = menu.msg; close(); fn(m); }}
                        class="w-full px-4 py-3 rounded-xl flex items-center gap-3 text-[13.5px] font-bold transition-colors {app.lightMode
                            ? 'bg-white hover:bg-slate-50 text-zinc-900'
                            : 'bg-white/[0.07] hover:bg-white/15 text-white'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" class="text-indigo-400"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>
                        <span>Odpovědět na zprávu</span>
                    </button>
                {/if}

                <button
                    type="button"
                    onclick={copyText}
                    class="w-full px-4 py-3 rounded-xl flex items-center gap-3 text-[13.5px] font-bold transition-colors {app.lightMode
                        ? 'bg-white hover:bg-slate-50 text-zinc-900'
                        : 'bg-white/[0.07] hover:bg-white/15 text-white'}"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" class="text-sky-400"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                    <span>Kopírovat text</span>
                </button>

                {#if isMine}
                    <button
                        type="button"
                        onclick={() => { const fn = menu.onEdit; const m = menu.msg; close(); fn(m); }}
                        class="w-full px-4 py-3 rounded-xl flex items-center gap-3 text-[13.5px] font-bold transition-colors {app.lightMode
                            ? 'bg-white hover:bg-slate-50 text-zinc-900'
                            : 'bg-white/[0.07] hover:bg-white/15 text-white'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" class="text-amber-400"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                        <span>Upravit zprávu</span>
                    </button>

                    <button
                        type="button"
                        onclick={deleteMessage}
                        class="w-full px-4 py-3 rounded-xl flex items-center gap-3 text-[13.5px] font-bold transition-colors {confirmDelete
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'}"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        <span>{confirmDelete ? 'Opravdu smazat zprávu?' : 'Smazat zprávu'}</span>
                    </button>
                {/if}
            </div>
        </div>
    </div>
{/if}
