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
import { I18nProvider, useI18n } from "@/lib/i18n/context";
import { DEFAULT_LOCALE } from "@/lib/i18n/messages";
import { localeQuery } from "@/lib/queries";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import appCss from "../styles.css?url";

interface RouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
	// The interface language is decided on the server (saved choice, then browser language), so
	// the first render already uses it.
	beforeLoad: async ({ context }) => ({
		locale: await context.queryClient.ensureQueryData(localeQuery),
	}),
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
	// The shell also renders when the root route itself failed to load, so fall back to the default.
	const locale =
		Route.useRouteContext({ select: (context) => context.locale }) ??
		DEFAULT_LOCALE;

	return (
		<html lang={locale}>
			<head>
				<HeadContent />
			</head>
			<body>
				<I18nProvider locale={locale}>{children}</I18nProvider>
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
	const { t } = useI18n();
	return (
		<div className="mx-auto flex min-h-[60vh] w-full max-w-[480px] flex-col items-start justify-center gap-4 px-4">
			<h1 className="text-[28px] leading-8 font-medium">{title}</h1>
			<p className="text-[15px] leading-[22px] text-subtle">{description}</p>
			<Button asChild size="lg" className="px-4">
				<Link to="/">{t.errors.backToLibrary}</Link>
			</Button>
		</div>
	);
}

function NotFound() {
	const { t } = useI18n();
	return (
		<Message
			title={t.errors.notFoundTitle}
			description={t.errors.notFoundBody}
		/>
	);
}

function RouteError() {
	const { t } = useI18n();
	return (
		<Message title={t.errors.errorTitle} description={t.errors.errorBody} />
	);
}
