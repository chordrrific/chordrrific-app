import { describe, expect, it } from 'vitest';
import {
	stripTransferMetadata,
	utcSeconds,
	withTransferMetadata
} from './song-transfer-metadata.js';

describe('song transfer metadata', () => {
	it('extracts tags and UTC dates while leaving musical content intact', () => {
		const source =
			'{title: Song}\n{tag: Folk}\n{tag folk}\n{meta creation_date 2026-12-04T11:11:00Z}\n{meta modification_date 2026-12-04T12:00:00Z}\n{meta importation_date 2026-12-04T13:00:00Z}\n[C]Hello';
		expect(stripTransferMetadata(source)).toEqual({
			content: '{title: Song}\n[C]Hello',
			tags: ['Folk'],
			dates: {
				creationDate: '2026-12-04T11:11:00Z',
				modificationDate: '2026-12-04T12:00:00Z',
				importationDate: '2026-12-04T13:00:00Z'
			}
		});
	});

	it('adds metadata only to the exported copy and omits a null import date', () => {
		const content = '{title: Song}\n[C]Hello';
		const exported = withTransferMetadata(content, ['Folk'], {
			createdAt: '2026-12-04T11:11:00.999Z',
			updatedAt: '2026-12-04T12:00:00.999Z',
			importedAt: null
		});
		expect(exported).toContain('{meta creation_date 2026-12-04T11:11:00Z}');
		expect(exported).toContain('{meta modification_date 2026-12-04T12:00:00Z}');
		expect(exported).toContain('{tag: Folk}');
		expect(exported).not.toContain('importation_date');
		expect(content).toBe('{title: Song}\n[C]Hello');
		expect(utcSeconds('2026-12-04T11:11:00.500Z')).toBe('2026-12-04T11:11:00Z');
	});
});
