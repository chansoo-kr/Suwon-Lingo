import { redirect } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { getSupabaseServerClient, readCurrentUser } from "./supabase.server";

/**
 * Guards a server function: it only runs for a signed-in user and receives a Supabase client
 * bound to that user's session. Route guards are only navigation UX; this is the data boundary.
 */
export const authMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const supabase = getSupabaseServerClient();
		const user = await readCurrentUser(supabase);
		if (!user) {
			throw redirect({ to: "/login" });
		}
		return next({ context: { supabase, user } });
	},
);
