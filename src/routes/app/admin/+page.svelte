<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { confirmAction } from '#lib/client/confirmation.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import type { RegistrationStatus, User } from '#lib/client/types.js';
	import type { PasswordPolicy } from '#lib/core/password-policy.js';
	import ProviderAdmin from '#lib/components/ProviderAdmin.svelte';
	import type { PageData } from './$types';
	let { data } = $props<{ data: PageData }>();
	let activeTab = $state<'users' | 'providers'>('users');
	let registrationOverride = $state<RegistrationStatus | null>(null);
	let registration = $derived(registrationOverride ?? data.registration);
	let registrationLimitDraft = $state(0);
	let registrationBusy = $state(false);
	let policyOverride = $state<PasswordPolicy | null>(null);
	let policy = $derived(policyOverride ?? data.passwordPolicy);
	let passwordMinimumDraft = $state(15);
	let policyBusy = $state(false);
	let contactOverride = $state<{
		overrideEmail: string | null;
		effectiveEmail: string | null;
	} | null>(null);
	let contact = $derived(contactOverride ?? data.adminContact);
	let contactEmailDraft = $state('');
	let contactBusy = $state(false);
	let users = $state<User[]>([]);
	let email = $state('');
	let password = $state('');
	let isAdmin = $state(false);
	let resetId = $state<string | null>(null);
	let resetPassword = $state('');
	let message = $state('');
	async function load() {
		try {
			users = await request<User[]>('/api/users');
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		}
	}
	onMount(() => {
		registrationLimitDraft = data.registration.registrationLimit;
		passwordMinimumDraft = data.passwordPolicy.minLength;
		contactEmailDraft = data.adminContact.overrideEmail ?? '';
		void load();
	});
	async function create(event: SubmitEvent) {
		event.preventDefault();
		message = '';
		try {
			await request('/api/users', 'POST', { email, password, isAdmin });
			email = '';
			password = '';
			isAdmin = false;
			await load();
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		}
	}
	async function toggleRegistration() {
		registrationBusy = true;
		message = '';
		try {
			const result = await request<RegistrationStatus>('/api/admin/registration', 'PATCH', {
				registrationOpen: !registration.registrationEnabled
			});
			registrationOverride = result;
			message = t($locale, 'saved');
		} catch (cause) {
			message = cause instanceof Error ? cause.message : String(cause);
		} finally {
			registrationBusy = false;
		}
	}
	async function saveRegistrationLimit(event: SubmitEvent) {
		event.preventDefault();
		registrationBusy = true;
		message = '';
		try {
			registrationOverride = await request<RegistrationStatus>('/api/admin/registration', 'PATCH', {
				registrationLimit: registrationLimitDraft
			});
			message = t($locale, 'saved');
		} catch (cause) {
			message = cause instanceof Error ? cause.message : String(cause);
		} finally {
			registrationBusy = false;
		}
	}
	async function resetRegistrationCounter() {
		registrationBusy = true;
		message = '';
		try {
			registrationOverride = await request<RegistrationStatus>('/api/admin/registration', 'POST');
			message = t($locale, 'saved');
		} catch (cause) {
			message = cause instanceof Error ? cause.message : String(cause);
		} finally {
			registrationBusy = false;
		}
	}
	async function savePasswordPolicy(event: SubmitEvent) {
		event.preventDefault();
		policyBusy = true;
		message = '';
		try {
			policyOverride = await request<PasswordPolicy>('/api/admin/password-policy', 'PATCH', {
				minLength: passwordMinimumDraft
			});
			await refreshAll();
			message = t($locale, 'saved');
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		} finally {
			policyBusy = false;
		}
	}
	async function saveContactEmail(event: SubmitEvent) {
		event.preventDefault();
		contactBusy = true;
		message = '';
		try {
			const updated = await request<typeof data.adminContact>('/api/admin/contact-email', 'PATCH', {
				email: contactEmailDraft
			});
			contactOverride = updated;
			contactEmailDraft = updated.overrideEmail ?? '';
			message = t($locale, 'saved');
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		} finally {
			contactBusy = false;
		}
	}
	async function toggleAdmin(user: User) {
		try {
			await request(`/api/users/${user.id}`, 'PATCH', { isAdmin: !user.isAdmin });
			await load();
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		}
	}
	async function changePassword(event: SubmitEvent) {
		event.preventDefault();
		if (!resetId) return;
		try {
			await request(`/api/users/${resetId}`, 'PATCH', { password: resetPassword });
			resetId = null;
			resetPassword = '';
			message = t($locale, 'saved');
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		}
	}
	async function remove(user: User) {
		if (
			!(await confirmAction(t($locale, 'confirmDeleteUser').replace('{email}', user.email), {
				destructive: true
			}))
		)
			return;
		try {
			const result = await request<{ ok: boolean; notificationSent: boolean }>(
				`/api/users/${user.id}`,
				'DELETE'
			);
			if (user.id === data.user?.id) {
				await refreshAll();
				await goto(resolve('/login'), { replace: true });
				return;
			}
			await load();
			message = t($locale, result.notificationSent ? 'userDeleted' : 'deletionEmailFailed');
		} catch (cause) {
			message = cause instanceof Error ? cause.message : String(cause);
		}
	}
</script>

<svelte:head><title>{t($locale, 'admin')} · Chordrrific</title></svelte:head>
<h1>{t($locale, 'admin')}</h1>
<div class="admin-tabs" data-tour="admin-tabs" role="tablist" aria-label={t($locale, 'admin')}>
	<button
		type="button"
		role="tab"
		aria-selected={activeTab === 'users'}
		class:active={activeTab === 'users'}
		onclick={() => (activeTab = 'users')}
	>
		{t($locale, 'usersTab')}
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={activeTab === 'providers'}
		class:active={activeTab === 'providers'}
		onclick={() => (activeTab = 'providers')}
	>
		{t($locale, 'providers')}
	</button>
</div>
{#if activeTab === 'providers'}
	<ProviderAdmin />
{:else}
	<section class="card" data-tour="admin-registration" style="margin-bottom:1rem">
		<h2>{t($locale, 'publicRegistration')}</h2>
		<p>
			{registration.registrationOpen
				? t($locale, 'registrationOpenDescription')
				: registration.registrationEnabled
					? t($locale, 'registrationLimitReached')
					: t($locale, 'registrationClosedDescription')}
		</p>
		<button type="button" onclick={toggleRegistration} disabled={registrationBusy}>
			{registration.registrationEnabled
				? t($locale, 'closeRegistration')
				: t($locale, 'openRegistration')}
		</button>
		<form onsubmit={saveRegistrationLimit}>
			<label>
				{t($locale, 'registrationLimit')}<input
					type="number"
					min="0"
					step="1"
					bind:value={registrationLimitDraft}
					required
				/>
			</label>
			<p class="muted">{t($locale, 'registrationLimitHelp')}</p>
			<button type="submit" disabled={registrationBusy}>{t($locale, 'save')}</button>
		</form>
		<p>
			{t($locale, 'registrationsSinceReset')}: {registration.registrationCount}
			{#if registration.registrationLimit > 0}/ {registration.registrationLimit}{/if}
		</p>
		<button type="button" onclick={resetRegistrationCounter} disabled={registrationBusy}>
			{t($locale, 'resetRegistrationCounter')}
		</button>
	</section>
	<section class="card" style="margin-bottom:1rem">
		<h2>{t($locale, 'passwordPolicy')}</h2>
		<p class="muted">{t($locale, 'passwordPolicyHelp')}</p>
		<form onsubmit={savePasswordPolicy}>
			<label>
				{t($locale, 'passwordMinimumLength')}<input
					type="number"
					min="8"
					max="64"
					step="1"
					bind:value={passwordMinimumDraft}
					required
				/>
			</label>
			<button type="submit" disabled={policyBusy}>{t($locale, 'save')}</button>
		</form>
	</section>
	<section class="card" style="margin-bottom:1rem">
		<h2>{t($locale, 'adminContactEmail')}</h2>
		<p class="muted">{t($locale, 'adminContactEmailHelp')}</p>
		<form onsubmit={saveContactEmail}>
			<label>
				{t($locale, 'email')}<input
					type="email"
					autocomplete="email"
					bind:value={contactEmailDraft}
				/>
			</label>
			<button type="submit" disabled={contactBusy}>{t($locale, 'save')}</button>
		</form>
		<p class="muted">{t($locale, 'adminContactEmailEffective')}: {contact.effectiveEmail ?? '—'}</p>
	</section>
	<div class="grid-two">
		<section class="card">
			<h2>{t($locale, 'newUser')}</h2>
			<form
				onsubmit={create}
				use:keyboardShortcuts={{
					onCancel: () => {
						email = '';
						password = '';
						isAdmin = false;
					}
				}}
			>
				<label>
					{t($locale, 'email')}<input type="email" autocomplete="off" bind:value={email} required />
				</label>
				<label>
					{t($locale, 'password')}<input
						type="password"
						autocomplete="new-password"
						minlength={policy.minLength}
						bind:value={password}
						required
					/>
				</label>
				<label class="inline-check">
					<input type="checkbox" bind:checked={isAdmin} />{t($locale, 'adminRole')}
				</label>
				<button class="primary">{t($locale, 'create')}</button>
			</form>
		</section>
		<section class="card">
			<h2>{t($locale, 'admin')}</h2>
			{#if !users.length}<p class="muted">{t($locale, 'noUsers')}</p>{/if}
			<ul class="list">
				{#each users as user (user.id)}<li>
						<div>
							<strong>{user.email}</strong>{#if user.isAdmin}<small>
									· {t($locale, 'adminRole')}
								</small>{/if}{#if user.isActive === false}<small>
									· {t($locale, 'pendingVerification')}
								</small>{/if}
						</div>
						<div class="actions">
							<button onclick={() => toggleAdmin(user)}>
								{t($locale, 'adminRole')}: {user.isAdmin ? '✓' : '—'}
							</button><button
								onclick={() => {
									resetId = user.id;
									resetPassword = '';
								}}
							>
								{t($locale, 'resetPassword')}
							</button><button class="danger" onclick={() => remove(user)}>
								{t($locale, 'delete')}
							</button>
						</div>
					</li>{/each}
			</ul>
			{#if resetId}<form
					onsubmit={changePassword}
					use:keyboardShortcuts={{
						onCancel: () => {
							resetId = null;
							resetPassword = '';
						}
					}}
				>
					<label>
						{t($locale, 'newPassword')}<input
							type="password"
							minlength={policy.minLength}
							autocomplete="new-password"
							bind:value={resetPassword}
							required
						/>
					</label>
					<div class="actions">
						<button class="primary">{t($locale, 'save')}</button><button
							type="button"
							onclick={() => (resetId = null)}
						>
							{t($locale, 'cancel')}
						</button>
					</div>
				</form>{/if}
		</section>
	</div>
	{#if message}<p
			class={message === t($locale, 'saved') || message === t($locale, 'userDeleted')
				? 'success'
				: 'error'}
			role="status"
		>
			{message}
		</p>{/if}
{/if}

<style>
	.admin-tabs {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 1rem;
		border-bottom: 1px solid #b8c9be;
	}
	.admin-tabs button {
		border-bottom: 3px solid transparent;
		border-radius: 0.5rem 0.5rem 0 0;
	}
	.admin-tabs button.active {
		border-bottom-color: #15634f;
		color: #15634f;
	}
</style>
