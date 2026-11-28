import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { currentUserQuery } from "@/lib/queries";

/**
 * Layout for every signed-in page. The guard here only decides where the browser goes; the
 * server functions behind each page verify the session themselves.
 */
export const Route = createFileRoute("/_app")({
	beforeLoad: async ({ context }) => {
		const user = await context.queryClient.ensureQueryData(currentUserQuery);
		if (!user) throw redirect({ to: "/login" });
		return { user };
	},
	component: AppLayout,
});

function AppLayout() {
	const { user } = Route.useRouteContext();

	return (
		<AppShell user={user}>
			<Outlet />
		</AppShell>
	);
}
