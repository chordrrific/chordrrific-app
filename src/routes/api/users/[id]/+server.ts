import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { deleteUser, updateUser } from '#lib/server/users.js';
import { mailLanguage, sendAccountDeletedMail } from '#lib/server/auth-mail.js';
import { requireAdminContactEmail } from '#lib/server/admin-contact.js';

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return updateUser(event.params.id, await readBody(event));
	});

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		const deleted = await deleteUser(event.params.id);
		try {
			const contactEmail = await requireAdminContactEmail();
			await sendAccountDeletedMail(
				deleted.email,
				mailLanguage(deleted.preferredLocale, null),
				contactEmail,
				event.url.origin
			);
			return { ok: true, notificationSent: true };
		} catch (cause) {
			console.error('Account deletion notice could not be sent:', cause);
			return { ok: true, notificationSent: false };
		}
	});
