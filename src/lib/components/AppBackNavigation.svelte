<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { handleAppBack } from '#lib/client/app-back.js';

	const libraryPath = resolve('/app');
	const marker = '__chordrrificAppBack';
	let armedPath: string | null = null;
	let arming = false;
	let pendingBack = false;

	function isAppPath(pathname: string): boolean {
		return pathname === libraryPath || pathname.startsWith(`${libraryPath}/`);
	}

	async function arm(): Promise<void> {
		if (!isAppPath(page.url.pathname) || arming) return;
		if (page.state[marker]) {
			armedPath = page.url.pathname;
			return;
		}
		arming = true;
		armedPath = page.url.pathname;
		try {
			await goto(page.url.href, {
				shallow: true,
				state: { ...page.state, [marker]: true },
				reset: false
			});
		} finally {
			arming = false;
		}
	}

	async function consumeBack(): Promise<void> {
		// Re-arm first, including when a dirty form cancels the requested route change.
		await arm();
		if (handleAppBack() || page.url.pathname === libraryPath) return;
		await goto(libraryPath, { replace: true });
	}

	onMount(() => {
		function onPopState() {
			// SvelteKit does not run navigation hooks when popping a shallow entry.
			if (page.state[marker] && armedPath === window.location.pathname) pendingBack = true;
		}
		window.addEventListener('popstate', onPopState, { capture: true });
		return () => window.removeEventListener('popstate', onPopState, { capture: true });
	});

	$effect(() => {
		const pathname = page.url.pathname;
		const marked = page.state[marker];
		if (pendingBack && !marked && armedPath === pathname) {
			pendingBack = false;
			armedPath = null;
			void consumeBack();
		} else if (!isAppPath(pathname)) {
			pendingBack = false;
			armedPath = null;
		}
	});

	afterNavigate(() => {
		if (!isAppPath(page.url.pathname)) {
			armedPath = null;
			return;
		}
		void arm();
	});
</script>
