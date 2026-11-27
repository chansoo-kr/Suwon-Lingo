import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Link,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";

interface RouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "Suwon Lingo" },
			{
				name: "description",
				content:
					"Study English from your own passages: tap words for meaning and origin, then rebuild each sentence from memory.",
			},
		],
		links: [{ rel: "stylesheet", href: appCss }],
	}),
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
	errorComponent: RouteError,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<Toaster position="bottom-center" />
				<TanStackDevtools
					config={{ position: "bottom-right" }}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
						TanStackQueryDevtools,
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}

function Message({
	title,
	description,
}: {
	title: string;
	description: string;
}) {
	return (
		<div className="mx-auto flex min-h-[60vh] w-full max-w-[480px] flex-col items-start justify-center gap-4 px-4">
			<h1 className="text-[28px] leading-8 font-medium">{title}</h1>
			<p className="text-[15px] leading-[22px] text-subtle">{description}</p>
			<Button asChild size="lg" className="px-4">
				<Link to="/">Back to the library</Link>
			</Button>
		</div>
	);
}

function NotFound() {
	return (
		<Message
			title="Page not found"
			description="This page does not exist, or it belongs to a passage that was deleted"
		/>
	);
}

function RouteError() {
	return (
		<Message
			title="Something went wrong"
			description="The page could not be loaded. Go back and try again in a moment"
		/>
	);
}
