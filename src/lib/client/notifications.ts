import { writable } from 'svelte/store';
import { request } from './api.js';

export type NotificationKind = 'info' | 'success' | 'error';
export interface AppNotification {
	id: string;
	kind: NotificationKind;
	title: string;
	body: string;
	readAt: string | null;
	createdAt: string;
	action?: { label: string; run: () => Promise<void> };
	onDismiss?: () => Promise<void>;
	durationMs?: number;
	expiresAt?: number;
}

export const notifications = writable<AppNotification[]>([]);
export const toasts = writable<AppNotification[]>([]);
let activeUser: string | null = null;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let localNotificationSequence = 0;

function localNotificationId(): string {
	return `local-${Date.now()}-${++localNotificationSequence}`;
}

export async function initializeNotifications(userId: string | null): Promise<void> {
	if (activeUser === userId) return;
	activeUser = userId;
	notifications.set([]);
	toasts.set([]);
	for (const timer of timers.values()) clearTimeout(timer);
	timers.clear();
	if (!userId) return;
	try {
		const entries = await request<AppNotification[]>('/api/notifications');
		if (activeUser === userId)
			notifications.update((current) =>
				[
					...current,
					...entries.filter((entry) => !current.some((item) => item.id === entry.id))
				].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
			);
	} catch {
		// The page remains usable if notification history cannot be loaded.
	}
}

function finalizeDismissal(entry: AppNotification, restored: boolean): void {
	if (!restored && entry.onDismiss)
		void entry
			.onDismiss()
			.catch((cause: unknown) => console.error('Temporary deletion cleanup failed', cause));
}

export function dismissToast(id: string, restored = false): void {
	let dismissed: AppNotification | undefined;
	toasts.update((current) => {
		dismissed = current.find((item) => item.id === id);
		return current.filter((item) => item.id !== id);
	});
	holdToast(id);
	if (dismissed) finalizeDismissal(dismissed, restored);
}

export function holdToast(id: string): void {
	const timer = timers.get(id);
	if (timer) clearTimeout(timer);
	timers.delete(id);
}

export function resumeToast(entry: AppNotification): void {
	const remaining = (entry.expiresAt ?? Date.now()) - Date.now();
	if (remaining <= 0) {
		dismissToast(entry.id);
		return;
	}
	holdToast(entry.id);
	timers.set(
		entry.id,
		setTimeout(() => dismissToast(entry.id), remaining)
	);
}

function showToast(entry: AppNotification): void {
	const expires = entry.kind !== 'error' || entry.durationMs !== undefined;
	if (expires) entry.expiresAt = Date.now() + (entry.durationMs ?? (entry.action ? 10_000 : 6000));
	let evicted: AppNotification[] = [];
	toasts.update((current) => {
		const next = [entry, ...current];
		evicted = next.slice(4);
		return next.slice(0, 4);
	});
	for (const removed of evicted) {
		holdToast(removed.id);
	}
	if (expires) resumeToast(entry);
}

export function notifyTransient(
	kind: NotificationKind,
	title: string,
	body = '',
	options: { durationMs?: number } = {}
): void {
	showToast({
		id: localNotificationId(),
		kind,
		title,
		body,
		readAt: null,
		createdAt: new Date().toISOString(),
		...options
	});
}

export function notifyUndoable(
	title: string,
	label: string,
	run: () => Promise<void>,
	options: { onDismiss?: () => Promise<void>; durationMs?: number } = {}
): void {
	showToast({
		id: localNotificationId(),
		kind: 'success',
		title,
		body: '',
		readAt: null,
		createdAt: new Date().toISOString(),
		action: { label, run },
		...options
	});
}

export async function notify(kind: NotificationKind, title: string, body = ''): Promise<void> {
	let entry: AppNotification;
	try {
		entry = await request<AppNotification>('/api/notifications', 'POST', { kind, title, body });
	} catch {
		entry = {
			id: localNotificationId(),
			kind,
			title,
			body,
			readAt: null,
			createdAt: new Date().toISOString()
		};
	}
	notifications.update((current) => [entry, ...current]);
	showToast(entry);
}

export async function markRead(id: string): Promise<void> {
	if (!id.startsWith('local-')) await request(`/api/notifications/${id}`, 'PATCH');
	notifications.update((current) =>
		current.map((entry) =>
			entry.id === id ? { ...entry, readAt: new Date().toISOString() } : entry
		)
	);
}

export async function removeNotification(id: string): Promise<void> {
	if (!id.startsWith('local-')) await request(`/api/notifications/${id}`, 'DELETE');
	dismissToast(id);
	notifications.update((current) => current.filter((entry) => entry.id !== id));
}

export async function removeAllNotifications(): Promise<void> {
	await request('/api/notifications', 'DELETE');
	notifications.set([]);
	toasts.set([]);
	for (const timer of timers.values()) clearTimeout(timer);
	timers.clear();
}
