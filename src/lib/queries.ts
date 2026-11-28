import { queryOptions } from "@tanstack/react-query";
import { getCurrentUser } from "@/functions/auth";
import { getLocale } from "@/functions/locale";

/**
 * The signed-in user, cached briefly so route guards do not ask the server on every navigation.
 * This is navigation UX only: every server function checks the session again on its own.
 */
export const currentUserQuery = queryOptions({
	queryKey: ["current-user"],
	queryFn: () => getCurrentUser(),
	staleTime: 5 * 60_000,
});

/** The interface language. It only changes when the visitor switches it. */
export const localeQuery = queryOptions({
	queryKey: ["locale"],
	queryFn: () => getLocale(),
	staleTime: Number.POSITIVE_INFINITY,
});
