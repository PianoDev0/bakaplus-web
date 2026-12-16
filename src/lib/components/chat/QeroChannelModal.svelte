<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import {
        MODAL_BACKDROP_CLASS,
        modalSheetClass,
        modalHandleClass,
        modalCloseBtnClass
    } from '$lib/modalStyles';
    import {
        haptic,
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { isHttpUrl } from './qeroUtils';

    const EMOJI_PRESETS = ['💬', '🎮', '📚', '🎵', '🔥', '✨', '🧠', '🎯'];

    const modalState = $derived(qero.channelModal);
    const isEdit = $derived(modalState?.mode === 'edit');
    const contact = $derived(modalState?.contact ?? null);
    const chat = $derived(modalState?.chat ?? null);

    let name = $state('');
    let icon = $state('');
    let busy = $state(false);
    let uploadingIcon = $state(false);
    let confirmDelete = $state(false);

    $effect(() => {
        if (modalState) {
            name = modalState.mode === 'edit' ? (modalState.chat?.name || '') : '';
            icon = modalState.mode === 'edit' ? (modalState.chat?.icon || '') : '';
            confirmDelete = false;
            busy = false;
            uploadingIcon = false;
        }
    });

    function close() {
        if (busy || uploadingIcon) return;
        haptic('tick');
        confirmDelete = false;
        qero.closeChannelModal();
    }

    function pickEmoji(emoji: string) {
        haptic('tick');
        icon = icon === emoji ? '' : emoji;
    }

    function handleIconFileSelect(e: Event) {
        const input = e.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        qero.openCropper(file, 'CHAT_ICON', confirmIconUpload);
    }

    async function confirmIconUpload(croppedFile: File) {
        uploadingIcon = true;
        try {
            icon = await qero.uploadImage(croppedFile, 'CHAT_ICON');
            app.addToast('Ikona kanálu oříznuta a nahrána.', 'success');
        } catch (err: any) {
            app.addToast(err?.message || 'Nahrání ikony selhalo.', 'error');
        } finally {
            uploadingIcon = false;
        }
    }

    async function handleSubmit() {
        const trimmedName = name.trim();
        if (!modalState || !trimmedName || busy || uploadingIcon) return;

        busy = true;
        haptic('light');
        try {
            const cleanIcon = icon.trim() || null;
            if (modalState.mode === 'edit' && modalState.chat) {
                await qero.updateChat(modalState.chat.id, trimmedName, cleanIcon);
                qero.closeChannelModal();
            } else if (modalState.mode === 'create' && modalState.contact) {
                const contactId = modalState.contact.id;
                await qero.createChat(contactId, trimmedName, cleanIcon);
                const created = qero.chats.find(
                    (c) =>
                        c.contactId === contactId &&
                        !c.global &&
                        c.name.toLowerCase() === trimmedName.toLowerCase()
                );
                qero.showFriendsPanel = false;
                qero.closeChannelModal();
                if (created) {
                    void qero.openChat(created.id);
                }
            }
        } catch (err: any) {
            app.addToast(
                err?.message || (isEdit ? 'Úprava kanálu se nezdařila.' : 'Vytvoření kanálu selhalo.'),
                'error'
            );
        } finally {
            busy = false;
        }
    }

    async function handleDelete() {
        if (!isEdit || !chat || chat.global || busy || uploadingIcon) return;
        if (!confirmDelete) {
            haptic('light');
            confirmDelete = true;
            return;
        }

        busy = true;
        haptic('medium');
        try {
            await qero.deleteChat(chat.id);
            confirmDelete = false;
            qero.closeChannelModal();
        } catch (err: any) {
            app.addToast(err?.message || 'Smazání kanálu se nezdařilo.', 'error');
        } finally {
            busy = false;
        }
    }
</script>

{#if modalState}
    <div
        role="presentation"
        class="{MODAL_BACKDROP_CLASS} z-[9200]"
        onclick={close}
        in:waapiFade
        out:waapiFadeOut
    >
        <div
            use:swipeToDismiss={close}
            role="dialog"
            aria-modal="true"
            aria-label={isEdit ? 'Upravit kanál' : 'Nový kanál'}
            tabindex="-1"
            class="w-full max-w-md {modalSheetClass(app.lightMode, app.amoledMode)} rounded-t-[28px] sm:rounded-[28px] max-h-[88vh] overflow-y-auto no-scrollbar p-5 pt-3 pb-[calc(var(--sab)+1.25rem)] sm:p-6 space-y-4"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => {
                if (e.key === 'Escape') close();
            }}
            in:waapiSheetIn
            out:waapiSheetOut
        >
            <div class={modalHandleClass(app.lightMode)}></div>

            <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div
                        class="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ring-1 ring-inset overflow-hidden {app.lightMode
                            ? 'bg-indigo-50 ring-indigo-200/80 text-indigo-600'
                            : 'bg-indigo-500/15 ring-indigo-400/25 text-indigo-300'}"
                    >
                        {#if icon.trim() && isHttpUrl(icon.trim())}
                            <img src={icon.trim()} alt="" class="w-full h-full object-cover" />
                        {:else if icon.trim()}
                            <span class="text-2xl leading-none">{icon.trim()}</span>
                        {:else}
                            <span class="text-2xl font-black">#</span>
                        {/if}
                    </div>
                    <div class="min-w-0">
                        <h3 class="text-[17px] font-black leading-tight truncate {app.lightMode ? 'text-zinc-900' : 'text-white'}">
                            {isEdit ? 'Nastavení kanálu' : 'Nový kanál'}
                        </h3>
                        <p class="text-[12px] font-semibold truncate mt-0.5 {app.lightMode ? 'text-zinc-500' : 'text-white/55'}">
                            {#if isEdit && chat}
                                #{chat.name}{contact ? ` · ${contact.deleted ? 'Smazaný uživatel' : contact.name}` : ''}
                            {:else if contact}
                                S přítelem {contact.name}
                            {/if}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Zavřít"
                    onclick={close}
                    class={modalCloseBtnClass(app.lightMode)}
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                    </svg>
                </button>
            </div>

            <div class="space-y-1.5">
                <div class="flex items-center justify-between px-1">
                    <label
                        for="qero-channel-name"
                        class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-500' : 'text-white/50'}"
                    >
                        Název kanálu
                    </label>
                    <span class="text-[11px] font-bold {app.lightMode ? 'text-zinc-400' : 'text-white/35'}">
                        {name.trim().length}/40
                    </span>
                </div>
                <input
                    id="qero-channel-name"
                    type="text"
                    bind:value={name}
                    maxlength={40}
                    disabled={busy}
                    placeholder="Např. Hraní, Úkoly, Meme…"
                    onkeydown={(e) => {
                        if (e.key === 'Enter' && name.trim() && !busy && !uploadingIcon) {
                            e.preventDefault();
                            void handleSubmit();
                        }
                    }}
                    class="w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl text-[14.5px] font-bold outline-none border transition-colors {app.lightMode
                        ? 'bg-white border-zinc-200 focus:border-indigo-500 text-zinc-900 placeholder:text-zinc-400'
                        : 'bg-white/[0.06] border-white/12 focus:border-indigo-400 text-white placeholder:text-white/35'}"
                />
            </div>

            <div class="space-y-2">
                <div class="flex items-center justify-between px-1">
                    <label
                        for="qero-channel-icon"
                        class="text-[11px] font-black uppercase tracking-wider {app.lightMode ? 'text-zinc-500' : 'text-white/50'}"
                    >
                        Ikona (nepovinná)
                    </label>
                    {#if icon.trim()}
                        <button
                            type="button"
                            disabled={busy || uploadingIcon}
                            onclick={() => { haptic('tick'); icon = ''; }}
                            class="text-[11px] font-bold text-rose-400 hover:text-rose-300"
                        >
                            Bez ikony
                        </button>
                    {/if}
                </div>

                <div class="flex gap-2">
                    <input
                        id="qero-channel-icon"
                        type="text"
                        bind:value={icon}
                        disabled={busy || uploadingIcon}
                        placeholder="Emoji nebo URL obrázku…"
                        class="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl text-[13.5px] font-semibold outline-none border transition-colors {app.lightMode
                            ? 'bg-white border-zinc-200 focus:border-indigo-500 text-zinc-900 placeholder:text-zinc-400'
                            : 'bg-white/[0.06] border-white/12 focus:border-indigo-400 text-white placeholder:text-white/35'}"
                    />
                    <label
                        class="btn btn-secondary shrink-0 min-h-[44px] px-3.5 rounded-2xl text-[12.5px] font-black {busy || uploadingIcon ? 'pointer-events-none opacity-45' : ''}"
                    >
                        <input
                            type="file"
                            accept="image/*"
                            disabled={busy || uploadingIcon}
                            onchange={handleIconFileSelect}
                            class="sr-only"
                        />
                        {uploadingIcon ? 'Nahrávám…' : 'Nahrát obr.'}
                    </label>
                </div>

                <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5" data-no-swipe>
                    {#each EMOJI_PRESETS as preset (preset)}
                        {@const active = icon.trim() === preset}
                        <button
                            type="button"
                            disabled={busy || uploadingIcon}
                            onclick={() => pickEmoji(preset)}
                            class="w-10 h-10 rounded-xl flex items-center justify-center text-[18px] shrink-0 transition-[transform,background-color] active:scale-90 {active
                                ? 'bg-indigo-600 text-white ring-2 ring-indigo-400/50'
                                : app.lightMode
                                  ? 'bg-white ring-1 ring-black/5 hover:bg-zinc-100'
                                  : 'bg-white/[0.06] ring-1 ring-white/10 hover:bg-white/12'}"
                        >
                            {preset}
                        </button>
                    {/each}
                </div>
            </div>

            <button
                type="button"
                disabled={busy || uploadingIcon || !name.trim()}
                onclick={handleSubmit}
                class="btn btn-primary btn-lg w-full rounded-2xl font-black"
            >
                {#if busy}
                    {isEdit ? 'Ukládám…' : 'Vytvářím…'}
                {:else}
                    {isEdit ? 'Uložit změny' : 'Vytvořit kanál'}
                {/if}
            </button>

            {#if isEdit && chat && !chat.global}
                <div class="pt-3 border-t {app.lightMode ? 'border-black/10' : 'border-white/10'} space-y-2.5">
                    {#if !confirmDelete}
                        <button
                            type="button"
                            disabled={busy || uploadingIcon}
                            onclick={handleDelete}
                            class="btn btn-danger w-full min-h-[44px] rounded-2xl text-[13px] font-black"
                        >
                            Smazat kanál
                        </button>
                    {:else}
                        <div class="rounded-2xl p-3.5 space-y-2.5 {app.lightMode ? 'bg-rose-50 ring-1 ring-rose-200' : 'bg-rose-500/10 ring-1 ring-rose-500/30'}">
                            <p class="text-[12.5px] font-bold {app.lightMode ? 'text-rose-700' : 'text-rose-200'}">
                                Opravdu trvale smazat kanál <span class="font-black">#{chat.name}</span>? Všechny zprávy v něm zmizí.
                            </p>
                            <div class="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    disabled={busy}
                                    onclick={() => { haptic('tick'); confirmDelete = false; }}
                                    class="min-h-[42px] py-2 rounded-xl text-[13px] font-bold {app.lightMode ? 'bg-white text-zinc-700 ring-1 ring-black/10' : 'bg-white/10 text-white/80'}"
                                >
                                    Zrušit
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onclick={handleDelete}
                                    class="min-h-[42px] py-2 rounded-xl text-[13px] font-black bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-45"
                                >
                                    {busy ? 'Mažu…' : 'Ano, smazat'}
                                </button>
                            </div>
                        </div>
                    {/if}
                </div>
            {/if}
        </div>
    </div>
{/if}
