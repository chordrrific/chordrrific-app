import { afterAll, describe, expect, it } from 'vitest';
import {
	captureThemeStyleColors,
	cleanViewerStyles,
	cloneViewerStyles,
	defaultViewerStyles,
	personalizeTheme,
	selectThemePreset
} from '../../src/lib/core/viewer-styles';
import { db } from '../../src/lib/server/db';
import { updateOwnPreferences } from '../../src/lib/server/user-preferences';
import { createUser } from '../../src/lib/server/users';

afterAll(async () => {
	await db.$disconnect();
});

describe('theme preferences', () => {
	it('keeps the custom colors in SQLite while a preset is selected', async () => {
		const user = await createUser({
			email: 'theme-preferences@example.com',
			password: 'integration-password-123'
		});
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light = personalizeTheme(selectThemePreset(styles.light, 'light', 'violet'));
		styles.light.palette.accent = '#654321';
		styles.light.customPalette = { ...styles.light.palette };
		styles.light.chord.color = '#123456';
		styles.light.editor.directive.color = '#234567';
		styles.light.editor.directiveHighlight.background = '#fedcba';
		styles.light.editor.selection.background = '#abcdef';
		styles.light.editor.selection.color = '#123456';
		styles.light.customStyleColors = captureThemeStyleColors(styles.light);
		styles.light = selectThemePreset(styles.light, 'light', 'ocean');

		await updateOwnPreferences(user.id, { viewerStyles: styles });
		const stored = await db.user.findUniqueOrThrow({
			where: { id: user.id },
			select: { viewerStyles: true }
		});
		const persisted = cleanViewerStyles(stored.viewerStyles);
		expect(persisted.light.palettePreset).toBe('ocean');
		expect(persisted.light.customPalette.accent).toBe('#654321');
		expect(persisted.light.customStyleColors.text.chord.color).toBe('#123456');
		expect(persisted.light.customStyleColors.editor.directive.color).toBe('#234567');
		expect(persisted.light.customStyleColors.editor.directiveHighlight.background).toBe('#fedcba');
		expect(persisted.light.customStyleColors.editor.selection).toEqual({
			background: '#abcdef',
			color: '#123456'
		});
		const restored = selectThemePreset(persisted.light, 'light', 'custom');
		expect(restored.palette.accent).toBe('#654321');
		expect(restored.chord.color).toBe('#123456');
		expect(restored.editor.directive.color).toBe('#234567');
		expect(restored.editor.directiveHighlight.background).toBe('#fedcba');
		expect(restored.editor.selection).toMatchObject({ background: '#abcdef', color: '#123456' });
	});
});
