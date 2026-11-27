import { createServerClient } from "@supabase/ssr";
import {
	getCookies,
	getRequest,
	setCookie,
} from "@tanstack/react-start/server";
import type { CurrentUser } from "@/lib/types";

/**
 * Supabase is only ever reached from the server. The session lives in HTTP-only cookies and the
 * browser never receives a Supabase key or token; every query runs with the signed-in user's
 * token, so row level security decides what it can see.
 */

function readEnv() {
	// Read per request, never at module scope.
	const url = process.env.SUPABASE_URL;
	const key = process.env.SUPABASE_PUBLISHABLE_KEY;
	if (!url || !key) {
		throw new Error(
			"Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env and fill them in.",
		);
	}
	return { url, key };
}

/** Public origin of the app, used to build the OAuth callback URL. */
export function getAppOrigin(): string {
	const configured = process.env.SITE_URL;
	if (configured) return configured.replace(/\/+$/, "");
	return new URL(getRequest().url).origin;
}

export function getSupabaseServerClient() {
	const { url, key } = readEnv();
	const secure = getAppOrigin().startsWith("https://");

	return createServerClient(url, key, {
		cookies: {
			getAll() {
				return Object.entries(getCookies()).map(([name, value]) => ({
					name,
					value: value ?? "",
				}));
			},
			setAll(cookiesToSet) {
				for (const { name, value, options } of cookiesToSet) {
					setCookie(name, value, {
						...options,
						httpOnly: true,
						sameSite: "lax",
						secure,
						path: "/",
					});
				}
			},
		},
	});
}

export type SupabaseServerClient = ReturnType<typeof getSupabaseServerClient>;

function pickString(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Returns the signed-in user, or null. `getClaims` verifies the session token (locally against
 * the project's signing keys when they are asymmetric, otherwise by asking the Auth server), so
 * a forged cookie never yields a user.
 */
export async function readCurrentUser(
	supabase: SupabaseServerClient,
): Promise<CurrentUser | null> {
	const { data, error } = await supabase.auth.getClaims();
	const claims = data?.claims;
	if (error || !claims?.sub) return null;

	const metadata = (claims.user_metadata ?? {}) as Record<string, unknown>;
	const email = pickString(claims.email);
	const name =
		pickString(metadata.full_name) ??
		pickString(metadata.name) ??
		pickString(metadata.user_name) ??
		email?.split("@")[0] ??
		"Learner";

	return {
		id: claims.sub,
		name,
		email,
		avatarUrl: pickString(metadata.avatar_url),
	};
}
