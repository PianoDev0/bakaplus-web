import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { qeroDevProxyPlugin } from './src/lib/qero/viteProxy.ts';

export default defineConfig({
    plugins: [tailwindcss(), sveltekit(), qeroDevProxyPlugin()]
});
