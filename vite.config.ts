import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	test: {
		expect: { requireAssertions: true },
		coverage: {
			provider: 'v8',
			reporter: ['text', 'json-summary'],
			include: [
				'src/lib/client/chord-diagrams.ts',
				'src/lib/client/chordpro-language.ts',
				'src/lib/client/membership-draft.ts',
				'src/lib/client/song-preview.ts',
				'src/lib/client/song-import.ts',
				'src/lib/client/song-export.ts',
				'src/lib/client/viewer-defaults.ts',
				'src/lib/core/song-sharing.ts',
				'src/lib/core/viewer-preferences.ts'
			]
		},
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					testTimeout: 15000,
					include: ['src/**/*.{test,spec}.{js,ts}', 'tests/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}', 'tests/components/**']
				}
			},
			{
				extends: './vite.config.ts',
				resolve: { conditions: ['browser'] },
				test: {
					name: 'client',
					environment: 'jsdom',
					testTimeout: 15000,
					include: ['tests/components/**/*.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
