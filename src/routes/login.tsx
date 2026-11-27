import { createFileRoute, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { z } from "zod";
import { DiscordIcon, GoogleIcon, Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { startOAuthSignIn } from "@/functions/auth";
import {
	AUTH_PROVIDER_IDS,
	AUTH_PROVIDERS,
	type AuthProviderId,
} from "@/lib/auth-providers";
import { currentUserQuery } from "@/lib/queries";

const PROVIDER_ICONS: Record<
	AuthProviderId,
	(props: { className?: string }) => React.ReactNode
> = {
	discord: DiscordIcon,
	google: GoogleIcon,
};

export const Route = createFileRoute("/login")({
	validateSearch: z.object({ error: z.string().optional() }),
	beforeLoad: async ({ context }) => {
		const user = await context.queryClient.ensureQueryData(currentUserQuery);
		if (user) throw redirect({ to: "/" });
	},
	component: LoginPage,
});

function LoginPage() {
	const { error } = Route.useSearch();
	const startSignIn = useServerFn(startOAuthSignIn);
	const [pending, setPending] = useState<AuthProviderId | null>(null);
	const [failed, setFailed] = useState(Boolean(error));

	const signIn = async (provider: AuthProviderId) => {
		setPending(provider);
		setFailed(false);
		try {
			const { url } = await startSignIn({ data: { provider } });
			window.location.assign(url);
		} catch {
			setFailed(true);
			setPending(null);
		}
	};

	return (
		<div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
			<div className="flex flex-col gap-12 px-6 py-8 sm:px-12 lg:px-16">
				<Wordmark />

				<div className="flex flex-1 flex-col justify-center gap-8">
					<div className="flex flex-col gap-4">
						<h1 className="max-w-[14ch] text-balance font-serif text-[40px] leading-[1.08] font-medium tracking-[-0.02em] text-foreground sm:text-[56px] sm:tracking-[-0.03em]">
							Learn English from passages you choose
						</h1>
						<p className="max-w-[36rem] text-[18px] leading-7 text-subtle">
							Add any English text. Tap a word for its meaning, origin and
							synonyms, then rebuild each sentence from memory until it stays
						</p>
					</div>

					<div className="flex w-full max-w-[360px] flex-col gap-3">
						{AUTH_PROVIDER_IDS.map((provider) => {
							const { label, enabled } = AUTH_PROVIDERS[provider];
							const Icon = PROVIDER_ICONS[provider];
							return (
								<Button
									key={provider}
									variant={enabled ? "default" : "outline"}
									disabled={!enabled || pending !== null}
									onClick={() => signIn(provider)}
									className="h-12 justify-start gap-3 px-4 text-[15px]"
								>
									<Icon className="size-[18px]" />
									<span className="flex-1 text-left">
										Continue with {label}
									</span>
									{!enabled && (
										<span className="text-[13px] font-normal">Coming soon</span>
									)}
								</Button>
							);
						})}
						<p
							className="min-h-5 text-[14px] leading-5 text-destructive"
							aria-live="polite"
						>
							{failed && "Sign-in did not complete. Try again"}
						</p>
					</div>
				</div>

				<p className="text-[13px] leading-5 text-muted-foreground">
					Your passages, words and progress are visible only to your account
				</p>
			</div>

			<div className="flex items-center justify-center border-t bg-muted px-6 py-12 sm:px-12 lg:border-t-0 lg:border-l">
				<ProductPreview />
			</div>
		</div>
	);
}

/** A static picture of the product: a passage, the card of a tapped word, and a quiz in progress. */
function ProductPreview() {
	return (
		<div
			aria-hidden="true"
			className="flex w-full max-w-[560px] flex-col gap-4"
		>
			<div className="rounded-2xl border bg-card p-6 shadow-float sm:p-8">
				<p className="text-[13px] leading-5 text-muted-foreground">
					Hwaseong in April
				</p>
				<p className="mt-3 font-serif text-[19px] leading-8 text-foreground sm:text-[21px] sm:leading-9">
					Every April the cherry trees along the{" "}
					<span className="marked">fortress</span> wall come into bloom. The
					display is{" "}
					<span className="-mx-0.5 rounded-[4px] bg-mark px-0.5">
						ephemeral
					</span>
					, gone within a week, yet crowds still{" "}
					<span className="marked">gather</span> beneath the old stone gates to
					watch the petals fall.
				</p>
			</div>

			<div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
				<div className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-slip">
					<div className="flex flex-col gap-1">
						<p className="font-serif text-[28px] leading-8 font-medium">
							<span className="marked">ephemeral</span>
						</p>
						<p className="text-[14px] leading-5 text-subtle">
							/əˈfɛm.ə.ɹəl/ · adjective
						</p>
					</div>
					<p className="text-[15px] leading-[22px]">
						Lasting for a short period of time.
					</p>
					<div className="flex flex-col gap-1 border-t pt-4">
						<p className="text-[13px] leading-5 text-muted-foreground">
							Origin
						</p>
						<p className="text-[14px] leading-[22px] text-subtle">
							From Ancient Greek ephḗmeros, “lasting but a day”: epí, “on”, and
							hēméra, “day”.
						</p>
					</div>
					<div className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-2 border-t pt-4 text-[14px] leading-5">
						<p className="text-[13px] text-muted-foreground">Synonyms</p>
						<p>fleeting, transitory, momentary</p>
						<p className="text-[13px] text-muted-foreground">Antonyms</p>
						<p>permanent, lasting</p>
					</div>
				</div>

				<div className="hidden flex-col gap-4 rounded-2xl border bg-card p-6 shadow-slip sm:flex">
					<p className="text-[13px] leading-5 text-muted-foreground">
						Rebuild what comes next
					</p>
					<div className="ruled flex min-h-[112px] flex-wrap content-start gap-x-2 gap-y-3 pt-[6px]">
						<span className="slip">The display</span>
						<span className="slip">is ephemeral,</span>
					</div>
					<div className="flex flex-wrap gap-x-2 gap-y-3">
						<span className="slip">yet crowds</span>
						<span className="slip border-dashed bg-transparent text-transparent shadow-none">
							is ephemeral,
						</span>
						<span className="slip">gone within</span>
						<span className="slip">a week,</span>
					</div>
				</div>
			</div>
		</div>
	);
}
