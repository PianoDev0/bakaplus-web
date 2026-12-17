<script lang="ts">
    import { app } from '$lib/store.svelte';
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
    import { cleanKomensHtml, htmlToPlainText } from '$lib/utils/text';

    let copiedMessage = $state(false);

    $effect(() => {
        if (!app.showNewMessageModal) {
            app.isRecipientDropdownOpen = false;
        }
    });

    $effect(() => {
        if (!app.selectedMessage) {
            copiedMessage = false;
        }
    });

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
                <p class="text-[12px] sm:text-[13px] font-bold text-blue-500 selectable-text select-text">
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
                                    <div class="w-9 h-9 rounded-lg bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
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

                <div class="komens-message-body selectable-text {app.lightMode ? 'bg-white ring-1 ring-inset ring-black/[0.07] shadow-xs text-zinc-800' : 'bg-black/25 ring-1 ring-inset ring-white/[0.06] text-white/90'} p-5 rounded-xl text-sm break-words select-text">
                    {@html cleanKomensHtml(app.selectedMessage.text, app.lightMode)}
                </div>
            </div>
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
                            <button onclick={() => { haptic('tick'); app.messageRecipient = r.Code; app.isRecipientDropdownOpen = false; }} class="p-4 text-left border-b {app.lightMode ? 'border-black/5' : 'border-white/5'} last:border-0 active:bg-white/5 transition-colors {app.messageRecipient === r.Code ? 'bg-blue-500/10 text-blue-500' : (app.lightMode ? 'text-zinc-700 hover:text-zinc-950' : 'text-white/80 hover:text-white')}">
                                <span class="text-[14px] font-bold">{r.Name}</span>
                            </button>
                        {/each}
                    </div>
                {/if}
            </div>
            <input bind:value={app.messageSubject} placeholder="Předmět" class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900' : 'bg-black/30 ring-white/10 text-white'} p-4 rounded-xl ring-1 ring-inset outline-none text-[14px] font-bold" />
            <textarea bind:value={app.messageText} placeholder="Zpráva..." rows="5" class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900' : 'bg-black/30 ring-white/10 text-white'} p-4 rounded-xl ring-1 ring-inset outline-none text-[14px] font-medium resize-none"></textarea>
            <button onclick={() => app.sendMessage()} disabled={app.isSendingMessage} class="w-full py-4 bg-blue-600 rounded-xl font-bold text-[14px] active:scale-[0.98] disabled:opacity-50 mt-1 transition-transform text-[#fdfdfd] shadow-lg shadow-blue-600/20">{app.isSendingMessage ? 'Odesílám...' : 'Odeslat'}</button>
        </div>
    </div>
{/if}
