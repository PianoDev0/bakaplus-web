<script lang="ts">
    import { app, API_BASE } from '$lib/store.svelte';
    import {
        waapiFade,
        waapiFadeOut,
        waapiSheetIn,
        waapiSheetOut
    } from '$lib/animationEngine';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { MODAL_BACKDROP_CLASS, modalSheetClass, modalHandleClass } from '$lib/modalStyles';
    import { dedupeSchools, filterSchools } from '$lib/utils/text';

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

    let filteredLinkSchools = $derived(filterSchools(linkSchools, linkSearch, linkBaseUrl));

    $effect(() => {
        if (app.showLinkBakalariModal && linkSchools.length === 0 && !linkSchoolsLoading) {
            linkSchoolsLoading = true;
            fetch(`${API_BASE}/api/schools`)
                .then(r => r.ok ? r.json() : [])
                .then(data => {
                    linkSchools = dedupeSchools(data);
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
</script>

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
                class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 py-3 outline-none font-semibold text-[13px] focus:ring-blue-500/50"
            />

            <div class="relative">
                <input
                    bind:value={linkPassword}
                    type={showLinkPassword ? 'text' : 'password'}
                    onkeydown={(e) => e.key === 'Enter' && submitLinkSchool()}
                    placeholder="Heslo ke školnímu účtu"
                    class="w-full {app.lightMode ? 'bg-white ring-black/10 text-zinc-900 placeholder:text-zinc-400' : 'bg-black/30 ring-white/10 text-white placeholder:text-white/30'} ring-1 ring-inset rounded-xl px-4 pr-16 py-3 outline-none font-semibold text-[13px] focus:ring-blue-500/50"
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
