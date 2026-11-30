import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AUTH_PROVIDER_IDS, AUTH_PROVIDERS } from "@/lib/auth-providers";
import { SHARE_TOKEN_PATTERN } from "@/lib/sharing";
import type { CurrentUser } from "@/lib/types";
import { rememberSharedLink } from "@/server/share-return.server";
import {
	getAppOrigin,
	getSupabaseServerClient,
	readCurrentUser,
} from "@/server/supabase.server";

/** The signed-in user, or null. Used by route guards and the app shell. */
export const getCurrentUser = createServerFn({ method: "GET" }).handler(
	async (): Promise<CurrentUser | null> => {
		return readCurrentUser(getSupabaseServerClient());
	},
);

const signInInput = z.object({
	provider: z.enum(AUTH_PROVIDER_IDS),
	/** Token of the shared link the visitor is signing in from, to return to it afterwards. */
	share: z.string().regex(SHARE_TOKEN_PATTERN).optional(),
});

/**
 * Starts the OAuth flow and returns the provider URL to send the browser to. The PKCE verifier
 * is stored in an HTTP-only cookie and checked again in /auth/callback.
 */
export const startOAuthSignIn = createServerFn({ method: "POST" })
	.validator((data: unknown) => signInInput.parse(data))
	.handler(async ({ data }) => {
		if (!AUTH_PROVIDERS[data.provider].enabled) {
			throw new Error("This sign-in method is not available yet");
		}

		const supabase = getSupabaseServerClient();
		const { data: oauth, error } = await supabase.auth.signInWithOAuth({
			provider: data.provider,
			options: { redirectTo: `${getAppOrigin()}/auth/callback` },
		});
		if (error || !oauth.url) {
			throw new Error("Could not start sign-in. Try again in a moment.");
		}
		rememberSharedLink(data.share);
		return { url: oauth.url };
	});

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
	const supabase = getSupabaseServerClient();
	// "local" ends this browser's session only, not the user's other devices.
	await supabase.auth.signOut({ scope: "local" });
	return { ok: true };
});
