import {
	deleteCookie,
	getCookie,
	setCookie,
} from "@tanstack/react-start/server";
import { SHARE_TOKEN_PATTERN } from "@/lib/sharing";
import { getAppOrigin } from "./supabase.server";

/**
 * Remembers which shared link a visitor came from while they sign in, so the OAuth callback can
 * send them back to it. The cookie holds only a share token and is checked against the token
 * pattern again when it is read, so it can never point anywhere but a /share page.
 */

const COOKIE = "share_return";
const TEN_MINUTES = 60 * 10;

/** Call when sign-in starts. Without a token, an earlier unfinished attempt is forgotten. */
export function rememberSharedLink(token: string | undefined): void {
	if (!token) {
		deleteCookie(COOKIE, { path: "/" });
		return;
	}
	setCookie(COOKIE, token, {
		httpOnly: true,
		sameSite: "lax",
		secure: getAppOrigin().startsWith("https://"),
		path: "/",
		maxAge: TEN_MINUTES,
	});
}

/** Returns the remembered share token, if any, and forgets it. */
export function takeSharedLink(): string | null {
	const token = getCookie(COOKIE);
	if (token === undefined) return null;
	deleteCookie(COOKIE, { path: "/" });
	return SHARE_TOKEN_PATTERN.test(token) ? token : null;
}
