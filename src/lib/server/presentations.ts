import { error } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import {
	parsePresentationView,
	retainPresentationAdvance,
	type PresentationView
} from '#lib/core/presentation.js';
import { type UserPreferences } from '#lib/core/user-preferences.js';
import { ValidationError } from '#lib/core/validation.js';
import { getSong } from './catalog.js';
import { db } from './db.js';
import { broadcastPresentation } from './presentation-events.js';
import {
	loadPresentationVisualPreferences,
	parsePresentationVisualPreferences
} from './presentation-preferences.js';

const sessionLifetimeMs = 24 * 60 * 60 * 1000;
const displayLeaseMs = 20 * 1000;
const displayStartupMs = 10 * 1000;
const displayReloadGraceMs = 5 * 1000;

export interface PresentationSnapshot {
	id: string;
	songId: string | null;
	view: PresentationView;
	visualPreferences: UserPreferences;
	revision: number;
	appliedRevision: number;
	displayTabId: string | null;
	displayConnected: boolean;
	controllerTabId: string | null;
	controlEpoch: number;
	expiresAt: string;
}

function tabId(value: unknown): string {
	if (typeof value !== 'string' || value.length < 1 || value.length > 128) {
		throw new ValidationError('Invalid presentation tab');
	}
	return value;
}

function snapshot(row: {
	id: string;
	songId: string | null;
	view: unknown;
	visualPreferences: unknown;
	revision: number;
	appliedRevision: number;
	displayTabId: string | null;
	displayLeaseUntil: Date | null;
	displayLeavingAt: Date | null;
	controllerTabId: string | null;
	controlEpoch: number;
	expiresAt: Date;
}): PresentationSnapshot {
	return {
		id: row.id,
		songId: row.songId,
		view: parsePresentationView(row.view),
		visualPreferences: parsePresentationVisualPreferences(row.visualPreferences),
		revision: row.revision,
		appliedRevision: row.appliedRevision,
		displayTabId: row.displayTabId,
		displayConnected: Boolean(
			row.displayTabId &&
			!row.displayLeavingAt &&
			row.displayLeaseUntil &&
			row.displayLeaseUntil > new Date()
		),
		controllerTabId: row.controllerTabId,
		controlEpoch: row.controlEpoch,
		expiresAt: row.expiresAt.toISOString()
	};
}

function sessionActive(
	row: { expiresAt: Date; displayLeaseUntil: Date | null },
	now: Date
): boolean {
	return row.expiresAt > now && Boolean(row.displayLeaseUntil && row.displayLeaseUntil > now);
}

function validSession<
	T extends { ownerId: string; expiresAt: Date; displayLeaseUntil: Date | null }
>(row: T | null, ownerId: string): T {
	if (!row || row.ownerId !== ownerId || !sessionActive(row, new Date())) {
		error(404, 'Presentation not found');
	}
	return row;
}

function expiredSessionWhere(id: string, ownerId: string, now: Date) {
	return {
		id,
		ownerId,
		OR: [
			{ expiresAt: { lte: now } },
			{ displayLeaseUntil: { lte: now } },
			{ displayLeaseUntil: null }
		]
	};
}

function ownControl(
	row: { controllerTabId: string | null; controlEpoch: number },
	controllerId: string,
	epoch: number
): void {
	if (row.controllerTabId !== tabId(controllerId) || row.controlEpoch !== epoch) {
		error(409, 'Presentation control changed');
	}
}

function publish(row: Parameters<typeof snapshot>[0]): PresentationSnapshot {
	const current = snapshot(row);
	broadcastPresentation(row.id, current);
	return current;
}

export async function beginPresentation(
	ownerId: string,
	input: { songId: string; view: PresentationView }
): Promise<PresentationSnapshot> {
	await getSong(ownerId, input.songId);
	const view = parsePresentationView(input.view);
	const visualPreferences = await loadPresentationVisualPreferences(ownerId);
	const existing = await db.presentationSession.findUnique({ where: { ownerId } });
	if (existing) {
		const now = new Date();
		if (sessionActive(existing, now)) error(409, 'Presentation already open');
		const removed = await db.presentationSession.deleteMany({
			where: expiredSessionWhere(existing.id, ownerId, now)
		});
		if (removed.count === 0) error(409, 'Presentation already open');
		broadcastPresentation(existing.id, null);
	}
	const row = await db.presentationSession.create({
		data: {
			id: randomUUID(),
			ownerId,
			songId: input.songId,
			view: JSON.parse(JSON.stringify(view)),
			visualPreferences: JSON.parse(JSON.stringify(visualPreferences)),
			displayLeaseUntil: new Date(Date.now() + displayStartupMs),
			expiresAt: new Date(Date.now() + sessionLifetimeMs)
		}
	});
	return publish(row);
}

export async function getPresentation(ownerId: string, id: string): Promise<PresentationSnapshot> {
	return snapshot(
		validSession(await db.presentationSession.findUnique({ where: { id } }), ownerId)
	);
}

export async function getOwnPresentation(ownerId: string): Promise<PresentationSnapshot | null> {
	const row = await db.presentationSession.findUnique({ where: { ownerId } });
	if (!row) return null;
	const now = new Date();
	if (sessionActive(row, now)) return snapshot(row);
	const removed = await db.presentationSession.deleteMany({
		where: expiredSessionWhere(row.id, ownerId, now)
	});
	if (removed.count > 0) {
		broadcastPresentation(row.id, null);
		return null;
	}
	const current = await db.presentationSession.findUnique({ where: { ownerId } });
	return current && sessionActive(current, new Date()) ? snapshot(current) : null;
}

export async function claimPresentationDisplay(
	ownerId: string,
	id: string,
	displayId: string
): Promise<PresentationSnapshot> {
	const ownerTab = tabId(displayId);
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		if (
			current.displayTabId &&
			current.displayTabId !== ownerTab &&
			current.displayLeaseUntil &&
			current.displayLeaseUntil > new Date()
		) {
			error(409, 'Presentation display already active');
		}
		return tx.presentationSession.update({
			where: { id },
			data: {
				displayTabId: ownerTab,
				displayLeaseUntil: new Date(Date.now() + displayLeaseMs),
				displayLeavingAt: null
			}
		});
	});
	return publish(row);
}

export async function markPresentationDisplayLeaving(
	ownerId: string,
	id: string,
	displayId: string
): Promise<PresentationSnapshot> {
	const ownerTab = tabId(displayId);
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		if (current.displayTabId !== ownerTab) error(409, 'Presentation display changed');
		const now = new Date();
		return tx.presentationSession.update({
			where: { id },
			data: {
				displayLeavingAt: now,
				displayLeaseUntil: new Date(now.getTime() + displayReloadGraceMs)
			}
		});
	});
	return publish(row);
}

export async function activatePresentationControl(
	ownerId: string,
	id: string,
	controllerId: string,
	viewer: { songId: string; view: PresentationView } | null
): Promise<PresentationSnapshot> {
	const ownerTab = tabId(controllerId);
	if (viewer) await getSong(ownerId, viewer.songId);
	const view = viewer ? parsePresentationView(viewer.view) : null;
	const visualPreferences = await loadPresentationVisualPreferences(ownerId);
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		return tx.presentationSession.update({
			where: { id },
			data: {
				controllerTabId: ownerTab,
				controlEpoch: current.controlEpoch + 1,
				visualPreferences: JSON.parse(JSON.stringify(visualPreferences)),
				revision: current.revision + 1,
				...(viewer && view ? { songId: viewer.songId, view: JSON.parse(JSON.stringify(view)) } : {})
			}
		});
	});
	return publish(row);
}

export async function releasePresentationControl(
	ownerId: string,
	id: string,
	controllerId: string,
	epoch: number
): Promise<PresentationSnapshot> {
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		ownControl(current, controllerId, epoch);
		return tx.presentationSession.update({
			where: { id },
			data: { controllerTabId: null, revision: current.revision + 1 }
		});
	});
	return publish(row);
}

export async function publishPresentationViewer(
	ownerId: string,
	id: string,
	controllerId: string,
	epoch: number,
	viewer: { songId: string; view: PresentationView }
): Promise<PresentationSnapshot> {
	await getSong(ownerId, viewer.songId);
	const view = parsePresentationView(viewer.view);
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		ownControl(current, controllerId, epoch);
		const previous = parsePresentationView(current.view);
		const nextView = {
			...view,
			scroll:
				current.songId === viewer.songId
					? retainPresentationAdvance(previous.scroll, view.scroll)
					: view.scroll
		};
		return tx.presentationSession.update({
			where: { id },
			data: {
				songId: viewer.songId,
				view: JSON.parse(JSON.stringify(nextView)),
				revision: current.revision + 1
			}
		});
	});
	return publish(row);
}

export async function publishPresentationView(
	ownerId: string,
	id: string,
	controllerId: string,
	epoch: number,
	input: PresentationView
): Promise<PresentationSnapshot> {
	const view = parsePresentationView(input);
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		ownControl(current, controllerId, epoch);
		const previous = parsePresentationView(current.view);
		const nextView = {
			...view,
			scroll: retainPresentationAdvance(previous.scroll, view.scroll)
		};
		return tx.presentationSession.update({
			where: { id },
			data: { view: JSON.parse(JSON.stringify(nextView)), revision: current.revision + 1 }
		});
	});
	return publish(row);
}

export async function advancePresentationScroll(
	ownerId: string,
	id: string,
	controllerId: string,
	epoch: number
): Promise<PresentationSnapshot> {
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		ownControl(current, controllerId, epoch);
		if (
			!current.displayTabId ||
			current.displayLeavingAt ||
			!current.displayLeaseUntil ||
			current.displayLeaseUntil <= new Date()
		) {
			error(409, 'Presentation display disconnected');
		}
		const view = parsePresentationView(current.view);
		const nextView: PresentationView = {
			...view,
			scroll: {
				...view.scroll,
				advanceSteps: Math.min(1000, (view.scroll.advanceSteps ?? 0) + 1)
			}
		};
		return tx.presentationSession.update({
			where: { id },
			data: { view: JSON.parse(JSON.stringify(nextView)), revision: current.revision + 1 }
		});
	});
	return publish(row);
}

export async function refreshActivePresentationPreferences(
	ownerId: string,
	visualPreferences: UserPreferences
): Promise<void> {
	const now = new Date();
	const updated = await db.presentationSession.updateMany({
		where: {
			ownerId,
			controllerTabId: { not: null },
			expiresAt: { gt: now },
			displayLeaseUntil: { gt: now }
		},
		data: {
			visualPreferences: JSON.parse(JSON.stringify(visualPreferences)),
			revision: { increment: 1 }
		}
	});
	if (updated.count === 0) return;
	const row = await db.presentationSession.findUnique({ where: { ownerId } });
	if (row) publish(row);
}

export async function acknowledgePresentation(
	ownerId: string,
	id: string,
	displayId: string,
	revision: number
): Promise<PresentationSnapshot> {
	const ownerTab = tabId(displayId);
	const row = await db.$transaction(async (tx) => {
		const current = validSession(
			await tx.presentationSession.findUnique({ where: { id } }),
			ownerId
		);
		if (
			current.displayTabId !== ownerTab ||
			current.displayLeavingAt ||
			!current.displayLeaseUntil ||
			current.displayLeaseUntil <= new Date()
		) {
			error(409, 'Presentation display changed');
		}
		integerRevision(revision, current.revision);
		return tx.presentationSession.update({
			where: { id },
			data: { appliedRevision: Math.max(current.appliedRevision, revision) }
		});
	});
	return publish(row);
}

function integerRevision(value: number, maximum: number): void {
	if (!Number.isInteger(value) || value < 0 || value > maximum) {
		throw new ValidationError('Invalid presentation revision');
	}
}

export async function endPresentation(ownerId: string, id: string): Promise<void> {
	const result = await db.presentationSession.deleteMany({ where: { id, ownerId } });
	if (result.count === 0) error(404, 'Presentation not found');
	broadcastPresentation(id, null);
}
