import { afterAll, describe, expect, it } from 'vitest';
import { createSong, updateSong } from '#lib/server/catalog.js';
import { db } from '#lib/server/db.js';
import { loadPresentationVisualPreferences } from '#lib/server/presentation-preferences.js';
import { updateOwnPreferences } from '#lib/server/user-preferences.js';
import { createUser } from '#lib/server/users.js';

// Texto exacto destinado a tests/integration/automatic-numbering.spec.ts.
afterAll(async () => {
	await db.$disconnect();
});

describe('PREF-004: persistencia SQLite de la numeración automática', () => {
	it('C04, C06 y C09: guarda por cuenta, conserva ChordPro y propaga a presentación', async () => {
		const owner = await createUser({
			email: 'numbering-owner@example.com',
			password: 'integration-password-123'
		});
		const other = await createUser({
			email: 'numbering-other@example.com',
			password: 'integration-password-123'
		});
		const selected = {
			chorus: { enabled: false, format: 'roman', labelSeparator: ' / ' },
			verse: { enabled: true, format: 'ordinal-feminine', labelSeparator: '' },
			bridge: { enabled: true, format: 'cardinal', labelSeparator: ' — ' }
		};
		const updated = await updateOwnPreferences(owner.id, { automaticNumbering: selected });
		expect(updated).toHaveProperty('automaticNumbering', selected);
		const stored = await db.user.findUniqueOrThrow({ where: { id: owner.id } });
		expect(stored).toHaveProperty('automaticNumbering', selected);
		expect(await loadPresentationVisualPreferences(owner.id)).toHaveProperty(
			'automaticNumbering',
			selected
		);
		const untouched = await db.user.findUniqueOrThrow({ where: { id: other.id } });
		expect(await loadPresentationVisualPreferences(other.id)).toHaveProperty('automaticNumbering', {
			chorus: { enabled: false, format: 'decimal', labelSeparator: ' — ' },
			verse: { enabled: true, format: 'decimal', labelSeparator: ' — ' },
			bridge: { enabled: false, format: 'decimal', labelSeparator: ' — ' }
		});
		expect(untouched).not.toHaveProperty('automaticNumbering', selected);
		await expect(
			updateOwnPreferences(owner.id, {
				automaticNumbering: {
					...selected,
					chorus: { ...selected.chorus, format: 'hexadecimal' }
				}
			})
		).rejects.toThrow();
		await expect(
			updateOwnPreferences(owner.id, {
				automaticNumbering: {
					...selected,
					chorus: { ...selected.chorus, labelSeparator: '\n' }
				}
			})
		).rejects.toThrow();
		expect(await db.user.findUniqueOrThrow({ where: { id: owner.id } })).toHaveProperty(
			'automaticNumbering',
			selected
		);
		const song = await createSong(owner.id, {
			content:
				'{title: Numeración}\n{start_of_verse: A}\nA\n{end_of_verse}\n' +
				'{start_of_verse: B}\nB\n{end_of_verse}'
		});
		await updateSong(owner.id, song.id, {
			content:
				'{title: Numeración}\n{start_of_verse: B}\nB\n{end_of_verse}\n' +
				'{start_of_verse: A}\nA\n{end_of_verse}'
		});
		const content = (await db.song.findUniqueOrThrow({ where: { id: song.id } })).content;
		expect(content.indexOf('{start_of_verse label="B"}')).toBeLessThan(
			content.indexOf('{start_of_verse label="A"}')
		);
		expect(content).not.toContain('1 — B');
		expect(content).not.toContain('2 — A');
	});
});
