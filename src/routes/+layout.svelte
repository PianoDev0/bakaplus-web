<script lang="ts">
    import '../app.css';
    import { onMount } from 'svelte';
    import AndroidAppBanner from '$lib/components/AndroidAppBanner.svelte';

    let { children } = $props();

    onMount(() => {
        if (
            typeof window !== 'undefined' &&
            'serviceWorker' in navigator &&
            (window.location.protocol === 'https:' ||
                window.location.hostname === 'localhost' ||
                window.location.hostname === '127.0.0.1')
        ) {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
        }
    });
</script>

<svelte:head>
    <title>Student+</title>
</svelte:head>

<AndroidAppBanner />
{@render children()}
