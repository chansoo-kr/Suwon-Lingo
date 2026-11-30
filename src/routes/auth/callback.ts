import { createFileRoute } from "@tanstack/react-router";
import { takeSharedLink } from "@/server/share-return.server";
import { getSupabaseServerClient } from "@/server/supabase.server";

/**
 * OAuth return address. The provider sends the browser back here with a one-time code, which is
 * exchanged for a session (checked against the PKCE verifier cookie set when sign-in started).
 * The session is written to HTTP-only cookies and the browser moves on to the app, or back to
 * the shared link the visitor signed in from.
 */
export const Route = createFileRoute("/auth/callback")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const url = new URL(request.url);
				const code = url.searchParams.get("code");

				// Set by this server when sign-in started, and limited to the share token pattern.
				const share = takeSharedLink();

				let destination = share
					? `/login?error=oauth&share=${share}`
					: "/login?error=oauth";
				if (code) {
					const supabase = getSupabaseServerClient();
					const { error } = await supabase.auth.exchangeCodeForSession(code);
					if (!error) destination = share ? `/share/${share}` : "/";
				}

				// A same-origin destination built here: nothing from the query string is followed.
				return new Response(null, {
					status: 303,
					headers: { location: destination },
				});
			},
		},
	},
});
