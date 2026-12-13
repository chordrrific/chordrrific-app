// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			user:
				| ({
						id: string;
						email: string;
						isAdmin: boolean;
						emailVerified: boolean;
						hasPassword: boolean;
						hasGoogle: boolean;
				  } & import('./lib/core/user-preferences.js').UserPreferences)
				| null;
		}
		// interface PageData {}
		interface PageState {
			__chordrrificAppBack?: boolean;
		}
		// interface Platform {}
	}
}

export {};
