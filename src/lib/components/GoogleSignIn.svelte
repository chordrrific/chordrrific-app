<script lang="ts">
	import { onMount } from 'svelte';
	import { locale } from '#lib/client/i18n.js';

	type GoogleResponse = { credential: string };
	type GoogleApi = {
		accounts: {
			id: {
				initialize: (options: {
					client_id: string;
					callback: (response: GoogleResponse) => void;
					use_fedcm_for_button: boolean;
				}) => void;
				renderButton: (
					element: HTMLElement,
					options: { theme: string; size: string; text: string; locale: string }
				) => void;
			};
		};
	};

	let {
		clientId,
		onCredential,
		text = 'signin_with'
	}: {
		clientId: string;
		onCredential: (credential: string) => void | Promise<void>;
		text?: 'signin_with' | 'signup_with' | 'continue_with';
	} = $props();
	let container: HTMLDivElement;

	onMount(() => {
		function render() {
			const google = (window as Window & { google?: GoogleApi }).google;
			if (!google || !container) return;
			google.accounts.id.initialize({
				client_id: clientId,
				use_fedcm_for_button: true,
				callback: (response: GoogleResponse) => void onCredential(response.credential)
			});
			google.accounts.id.renderButton(container, {
				theme: 'outline',
				size: 'large',
				text,
				locale: $locale
			});
		}
		if ((window as Window & { google?: GoogleApi }).google) {
			render();
			return;
		}
		let script = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
		if (!script) {
			script = document.createElement('script');
			script.src = 'https://accounts.google.com/gsi/client';
			script.async = true;
			script.dataset.googleIdentity = 'true';
			document.head.appendChild(script);
		}
		script.addEventListener('load', render, { once: true });
		return () => script?.removeEventListener('load', render);
	});
</script>

<div bind:this={container} class="google-sign-in"></div>

<style>
	.google-sign-in {
		min-height: 40px;
	}
</style>
