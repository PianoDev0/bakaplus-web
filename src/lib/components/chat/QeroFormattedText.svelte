<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { parseInline, parseQeroMarkdown, type InlineNode } from './qeroMarkdown';
    import Self from './QeroFormattedText.svelte';

    let {
        text = '',
        nodes = null,
        isMine = false,
        compact = false
    }: {
        text?: string;
        nodes?: InlineNode[] | null;
        isMine?: boolean;
        compact?: boolean;
    } = $props();

    const blocks = $derived(nodes === null && !compact ? parseQeroMarkdown(text, false) : []);
    const compactNodes = $derived(nodes === null && compact ? parseInline(String(text || '').replace(/\r\n?/g, '\n')) : []);
    let revealedSpoilers = $state<Record<number, boolean>>({});

    function toggleSpoiler(idx: number, e: MouseEvent) {
        e.stopPropagation();
        revealedSpoilers = { ...revealedSpoilers, [idx]: !revealedSpoilers[idx] };
    }
</script>

{#if nodes !== null}
    {#each nodes as node, idx (idx)}
        {#if node.type === 'text'}
            {node.value}
        {:else if node.type === 'bold'}
            <strong class="font-extrabold"><Self nodes={node.children} {isMine} /></strong>
        {:else if node.type === 'italic'}
            <em class="italic"><Self nodes={node.children} {isMine} /></em>
        {:else if node.type === 'underline'}
            <u class="underline underline-offset-2"><Self nodes={node.children} {isMine} /></u>
        {:else if node.type === 'strike'}
            <s class="line-through opacity-75"><Self nodes={node.children} {isMine} /></s>
        {:else if node.type === 'code'}
            <code
                class="px-1.5 py-0.5 rounded-md font-mono text-[0.88em] {isMine
                    ? 'bg-black/25 text-white'
                    : app.lightMode
                      ? 'bg-slate-100 text-indigo-700 ring-1 ring-inset ring-slate-200/80'
                      : 'bg-black/35 text-indigo-300 ring-1 ring-inset ring-white/10'}"
            >{node.value}</code>
        {:else if node.type === 'spoiler'}
            {@const revealed = Boolean(revealedSpoilers[idx])}
            <span
                role="button"
                tabindex="0"
                aria-label={revealed ? 'Skrýt spoiler' : 'Zobrazit spoiler'}
                onclick={(e) => toggleSpoiler(idx, e)}
                onkeydown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        revealedSpoilers = { ...revealedSpoilers, [idx]: !revealedSpoilers[idx] };
                    }
                }}
                class="px-1.5 py-0.5 rounded-md transition-colors cursor-pointer {revealed
                    ? isMine
                        ? 'bg-white/15'
                        : app.lightMode
                          ? 'bg-slate-200/70'
                          : 'bg-white/12'
                    : isMine
                      ? 'bg-black/55 text-transparent select-none'
                      : app.lightMode
                        ? 'bg-slate-300 text-transparent select-none'
                        : 'bg-white/20 text-transparent select-none'}"
            ><Self nodes={node.children} {isMine} /></span>
        {:else if node.type === 'link'}
            <a
                href={node.url}
                target="_blank"
                rel="noopener noreferrer"
                onclick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    app.openExternalUrl(node.url);
                }}
                class="underline underline-offset-2 break-all {isMine ? 'text-white/95 hover:text-white' : 'text-indigo-400 hover:text-indigo-300'}"
            >{node.url}</a>
        {/if}
    {/each}
{:else if compact}
    <Self nodes={compactNodes} {isMine} />
{:else}
    {#each blocks as block, bIdx (bIdx)}
        {#if block.type === 'codeblock'}
            <pre
                class="{bIdx > 0 ? 'mt-1.5' : ''} rounded-xl px-3 py-2 font-mono text-[12px] leading-relaxed overflow-x-auto no-scrollbar select-text {isMine
                    ? 'bg-black/30 text-white/95'
                    : app.lightMode
                      ? 'bg-slate-100 text-slate-800 ring-1 ring-inset ring-slate-200'
                      : 'bg-black/40 text-indigo-100 ring-1 ring-inset ring-white/10'}"
            >{#if block.lang}<span class="block text-[9.5px] uppercase tracking-wider font-sans font-black opacity-55 mb-1">{block.lang}</span>{/if}<code>{block.value}</code></pre>
        {:else if block.type === 'quote'}
            <div
                class="{bIdx > 0 ? 'mt-1' : ''} pl-2.5 py-0.5 border-l-2 whitespace-pre-wrap break-words {isMine
                    ? 'border-white/65 text-white/90'
                    : app.lightMode
                      ? 'border-indigo-500 text-slate-700'
                      : 'border-indigo-400 text-white/85'}"
            ><Self nodes={block.children} {isMine} /></div>
        {:else}
            <p class="{bIdx > 0 ? 'mt-1' : ''} font-medium whitespace-pre-wrap break-words select-text"><Self nodes={block.children} {isMine} /></p>
        {/if}
    {/each}
{/if}
