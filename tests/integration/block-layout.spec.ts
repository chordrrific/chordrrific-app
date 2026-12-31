import { afterAll, describe, expect, it } from 'vitest';
import {
	cleanViewerStyles,
	cloneViewerStyles,
	defaultViewerStyles,
	personalizeTheme
} from '../../src/lib/core/viewer-styles';
import { db } from '../../src/lib/server/db';
import { updateOwnPreferences } from '../../src/lib/server/user-preferences';
import { createUser } from '../../src/lib/server/users';

// Texto exacto destinado a tests/integration/block-layout.spec.ts.
afterAll(async () => {
	await db.$disconnect();
});

describe('CH-064: persistencia SQLite de espaciado y bordes', () => {
	it('C01, C04 y C07: conserva las elecciones solo en la cuenta propietaria', async () => {
		const owner = await createUser({
			email: 'block-layout-owner@example.com',
			password: 'integration-password-123'
		});
		const other = await createUser({
			email: 'block-layout-other@example.com',
			password: 'integration-password-123'
		});
		const styles = cloneViewerStyles(defaultViewerStyles);
		Object.assign(styles.light.verse, {
			spacing: 'very-large',
			borders: { top: 'off', right: 'off', bottom: 'double', left: 'thick' }
		});
		styles.light = personalizeTheme(styles.light);
		styles.dark = personalizeTheme(styles.dark);
		styles.light.palette.accent = '#123456';
		styles.light.customPalette.accent = '#123456';
		styles.dark.palette.accent = '#abcdef';
		styles.dark.customPalette.accent = '#abcdef';
		const updated = await updateOwnPreferences(owner.id, { viewerStyles: styles });
		expect(cleanViewerStyles(updated.viewerStyles).light.verse).toMatchObject({
			spacing: 'very-large',
			borders: { bottom: 'double', left: 'thick' }
		});
		const stored = await db.user.findUniqueOrThrow({
			where: { id: owner.id },
			select: { viewerStyles: true }
		});
		const persisted = cleanViewerStyles(stored.viewerStyles);
		expect(persisted.light.verse).toMatchObject({
			spacing: 'very-large',
			borders: { bottom: 'double', left: 'thick' }
		});
		expect(persisted.dark.verse).toMatchObject({
			spacing: 'very-large',
			borders: { bottom: 'double', left: 'thick' }
		});
		expect(persisted.light.palette.accent).toBe('#123456');
		expect(persisted.dark.palette.accent).toBe('#abcdef');
		const untouched = await db.user.findUniqueOrThrow({
			where: { id: other.id },
			select: { viewerStyles: true }
		});
		expect(
			cleanViewerStyles(untouched.viewerStyles ?? defaultViewerStyles).light.verse
		).toMatchObject({
			spacing: 'normal',
			borders: { left: 'off' }
		});
	});
});
