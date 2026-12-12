<script lang="ts">
	import { onMount } from 'svelte';
	import { request } from '#lib/client/api.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { confirmAction } from '#lib/client/confirmation.js';
	import type { ProviderFormat, ProviderView } from '#lib/core/provider.js';

	let providers = $state<ProviderView[]>([]);
	let baseUrl = $state('');
	let token = $state('');
	let editingId = $state<string | null>(null);
	let busy = $state(false);
	let refreshingId = $state<string | null>(null);
	let message = $state('');

	async function load() {
		providers = await request<ProviderView[]>('/api/providers');
		window.dispatchEvent(new Event('chordrrific-providers-changed'));
	}
	onMount(() => {
		void load().catch(showError);
	});
	function showError(cause: unknown) {
		message = cause instanceof Error ? cause.message : String(cause);
	}
	function resetForm() {
		editingId = null;
		baseUrl = '';
		token = '';
	}
	function edit(provider: ProviderView) {
		editingId = provider.id;
		baseUrl = provider.baseUrl;
		token = '';
		message = '';
	}
	async function save(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		message = '';
		try {
			if (editingId) {
				await request(`/api/providers/${editingId}`, 'PATCH', {
					baseUrl,
					...(token ? { token } : {})
				});
			} else {
				await request('/api/providers', 'POST', { baseUrl, token });
			}
			resetForm();
			await load();
		} catch (cause) {
			showError(cause);
		} finally {
			busy = false;
		}
	}
	async function toggle(provider: ProviderView) {
		try {
			await request(`/api/providers/${provider.id}`, 'PATCH', { enabled: !provider.enabled });
			await load();
		} catch (cause) {
			showError(cause);
		}
	}
	async function refresh(provider: ProviderView) {
		refreshingId = provider.id;
		message = '';
		try {
			const status = await request<{ available: boolean; formats: ProviderFormat[] }>(
				`/api/providers/${provider.id}/status`
			);
			providers = providers.map((item) =>
				item.id === provider.id
					? { ...item, available: status.available, formats: status.formats }
					: item
			);
			window.dispatchEvent(new Event('chordrrific-providers-changed'));
		} catch (cause) {
			showError(cause);
		} finally {
			refreshingId = null;
		}
	}
	async function move(index: number, delta: number) {
		const ids = providers.map((provider) => provider.id);
		const other = index + delta;
		if (other < 0 || other >= ids.length) return;
		[ids[index], ids[other]] = [ids[other], ids[index]];
		try {
			providers = await request<ProviderView[]>('/api/providers/order', 'PUT', { ids });
		} catch (cause) {
			showError(cause);
		}
	}
	async function remove(provider: ProviderView) {
		if (!(await confirmAction(t($locale, 'confirmDeleteProvider'), { destructive: true }))) return;
		try {
			await request(`/api/providers/${provider.id}`, 'DELETE');
			if (editingId === provider.id) resetForm();
			await load();
		} catch (cause) {
			showError(cause);
		}
	}
</script>

<div class="grid-two">
	<section class="card">
		<h2>{editingId ? t($locale, 'editProvider') : t($locale, 'newProvider')}</h2>
		<form onsubmit={save}>
			<label>{t($locale, 'providerUrl')}<input type="url" bind:value={baseUrl} required /></label>
			<label>
				{t($locale, 'providerToken')}
				<input
					type="password"
					bind:value={token}
					autocomplete="new-password"
					required={!editingId}
					placeholder={editingId ? t($locale, 'keepProviderToken') : ''}
				/>
			</label>
			<div class="actions">
				{#if editingId}<button type="button" onclick={resetForm}>
						{t($locale, 'cancel')}
					</button>{/if}
				<button class="primary" disabled={busy}>{t($locale, 'save')}</button>
			</div>
		</form>
	</section>
	<section class="card">
		<h2>{t($locale, 'providers')}</h2>
		{#if !providers.length}<p class="muted">{t($locale, 'noProviders')}</p>{/if}
		<ul class="list">
			{#each providers as provider, index (provider.id)}
				<li>
					<div class="provider-details">
						<strong>{provider.name}</strong><small>{provider.baseUrl}</small>
						<small>{provider.formats.flatMap((format) => format.extensions).join(', ')}</small>
						<small class="provider-status" class:unavailable={!provider.available}>
							<span aria-hidden="true">●</span>
							{t($locale, provider.available ? 'providerAvailable' : 'providerUnavailable')}
							{#if !provider.enabled}
								· {t($locale, 'providerDisabled')}{/if}
						</small>
					</div>
					<div class="actions">
						<button
							type="button"
							disabled={refreshingId === provider.id}
							aria-label={t($locale, 'refreshProvider')}
							title={t($locale, 'refreshProvider')}
							onclick={() => refresh(provider)}
						>
							⟳
						</button>
						<button
							type="button"
							disabled={index === 0}
							aria-label={t($locale, 'up')}
							title={t($locale, 'up')}
							onclick={() => move(index, -1)}
						>
							↑
						</button>
						<button
							type="button"
							disabled={index === providers.length - 1}
							aria-label={t($locale, 'down')}
							title={t($locale, 'down')}
							onclick={() => move(index, 1)}
						>
							↓
						</button>
						<button type="button" onclick={() => toggle(provider)}>
							{provider.enabled ? t($locale, 'disableProvider') : t($locale, 'enableProvider')}
						</button>
						<button type="button" onclick={() => edit(provider)}>{t($locale, 'edit')}</button>
						<button type="button" class="danger" onclick={() => remove(provider)}>
							{t($locale, 'delete')}
						</button>
					</div>
				</li>
			{/each}
		</ul>
	</section>
</div>
{#if message}<p class="error" role="status">{message}</p>{/if}

<style>
	.provider-details {
		display: grid;
		gap: 0.2rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.provider-details small {
		color: var(--muted, #64756b);
	}
	.provider-details .provider-status {
		color: #15634f;
	}
	.provider-details .provider-status.unavailable {
		color: #b42318;
	}
</style>
