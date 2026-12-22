import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { sprites } from './build/sprites.ts';

export default defineConfig({ plugins: [svelte(), sprites(), cloudflare()] });
