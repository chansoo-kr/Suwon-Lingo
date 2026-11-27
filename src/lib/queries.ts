import { queryOptions } from "@tanstack/react-query";
import { getCurrentUser } from "@/functions/auth";

/**
 * The signed-in user, cached briefly so route guards do not ask the server on every navigation.
 * This is navigation UX only: every server function checks the session again on its own.
 */
export const currentUserQuery = queryOptions({
	queryKey: ["current-user"],
	queryFn: () => getCurrentUser(),
	staleTime: 5 * 60_000,
});
