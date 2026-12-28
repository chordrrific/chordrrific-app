import { get } from 'svelte/store';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifications, notifyTransient, toasts } from './notifications.js';

afterEach(() => {
	vi.useRealTimers();
	toasts.set([]);
	notifications.set([]);
});

describe('PRES-001-C16: notificación temporal cuando falla pantalla completa', () => {
	it('retira la notificación de error tras seis segundos sin guardarla en el historial', () => {
		vi.useFakeTimers();
		notifyTransient('error', 'Pantalla completa', 'El navegador ha rechazado la petición.', {
			durationMs: 6000
		});
		expect(get(toasts)).toHaveLength(1);
		expect(get(toasts)[0].kind).toBe('error');
		expect(get(notifications)).toEqual([]);
		vi.advanceTimersByTime(5999);
		expect(get(toasts)).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(get(toasts)).toEqual([]);
	});
});
