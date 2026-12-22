import { describe, expect, it } from 'vitest';
import { ApiError } from './api.js';
import { authError } from './auth-error.js';
import { t } from './i18n.js';

describe('TEXT-008: errores de acceso en el idioma elegido', () => {
	it('C01: traduce los tres errores de acceso conocidos en español e inglés', () => {
		for (const [message, status, spanish, english] of [
			[
				'Invalid credentials',
				401,
				'Correo o contraseña incorrectos',
				'Incorrect email or password'
			],
			[
				'Current password is incorrect',
				400,
				'La contraseña actual es incorrecta',
				'The current password is incorrect'
			],
			['User not found', 404, 'No se encontró la cuenta', 'Account not found']
		] as const) {
			const error = new ApiError(message, status);
			expect(authError(error, 'es', 'error')).toBe(spanish);
			expect(authError(error, 'en', 'error')).toBe(english);
		}
	});

	it('C02: oculta el texto interno de un error desconocido y conserva el aviso de límite', () => {
		const unknown = new ApiError('Internal database query failed', 500);
		expect(authError(unknown, 'es', 'loginFailed')).toBe(t('es', 'loginFailed'));
		expect(authError(unknown, 'en', 'loginFailed')).toBe(t('en', 'loginFailed'));
		const limited = new ApiError('Rate limit exceeded', 429);
		expect(authError(limited, 'es', 'loginFailed')).toBe(t('es', 'tooManyRequests'));
		expect(authError(limited, 'en', 'loginFailed')).toBe(t('en', 'tooManyRequests'));
	});
});
