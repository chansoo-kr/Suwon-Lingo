import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { addSharedPassage, getSharedPassage } from "@/functions/sharing";
import { useI18n } from "@/lib/i18n/context";
import { currentUserQuery } from "@/lib/queries";
import type { SharedPassage } from "@/lib/types";

const DESCRIPTION_LENGTH = 160;

/**
 * The page a share link opens. It needs no account: holding the link is what grants access.
 * The text is shown for reading only; studying it starts once a copy is in the visitor's library.
 */
export const Route = createFileRoute("/share/$token")({
	beforeLoad: async ({ context }) => ({
		// Navigation UX only: adding the passage checks the session again on the server.
		user: await context.queryClient.ensureQueryData(currentUserQuery),
	}),
	loader: ({ params }) => getSharedPassage({ data: { token: params.token } }),
	head: ({ loaderData }) => {
		// The address is the key to the passage, so keep it out of search results.
		const robots = { name: "robots", content: "noindex" };
		if (!loaderData) return { meta: [robots] };

		const text = loaderData.sentences
			.map((sentence) => sentence.text)
			.join(" ");
		const description =
			text.length > DESCRIPTION_LENGTH
				? `${text.slice(0, DESCRIPTION_LENGTH).trimEnd()}…`
				: text;
		return {
			meta: [
				robots,
				{ title: `${loaderData.title} · Suwon Lingo` },
				{ name: "description", content: description },
				// Messengers show these when the link is pasted into a chat.
				{ property: "og:title", content: loaderData.title },
				{ property: "og:description", content: description },
				{ property: "og:site_name", content: "Suwon Lingo" },
				{ property: "og:type", content: "article" },
			],
		};
	},
	component: SharedPassagePage,
	notFoundComponent: LinkGone,
});

function Frame({
	children,
	nav,
}: {
	children: React.ReactNode;
	nav?: React.ReactNode;
}) {
	return (
		<div className="min-h-screen">
			<header className="flex h-14 items-center justify-between border-b px-4 md:px-8">
				<Link to="/" className="rounded-md focus-visible:outline-2">
					<Wordmark />
				</Link>
				{nav}
			</header>
			{children}
		</div>
	);
}

function SharedPassagePage() {
	const { t } = useI18n();
	const passage = Route.useLoaderData();
	const { token } = Route.useParams();
	const { user } = Route.useRouteContext();
	const isOwner = passage.ownPassageId !== null;

	return (
		<Frame
			nav={
				user && (
					<Link
						to="/"
						className="flex h-8 items-center rounded-md px-2 text-[14px] text-subtle transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
					>
						{t.nav.library}
					</Link>
				)
			}
		>
			<main className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 py-6 md:px-8 md:py-12">
				<header className="flex flex-wrap items-end justify-between gap-4">
					<div className="flex min-w-0 flex-col gap-2">
						<p className="text-[14px] leading-5 text-muted-foreground">
							{t.share.eyebrow}
						</p>
						<h1 className="font-serif text-[36px] leading-[1.15] font-medium break-words text-foreground">
							{passage.title}
						</h1>
						<p className="text-[14px] leading-5 text-subtle">
							{t.newPassage.sentences(passage.sentences.length)}
							{isOwner && ` · ${t.share.ownNote}`}
						</p>
					</div>
					<AddAction
						token={token}
						ownPassageId={passage.ownPassageId}
						signedIn={user !== null}
					/>
				</header>

				<div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-12">
					<SharedText sentences={passage.sentences} />
					{!isOwner && (
						<aside className="flex flex-col gap-2 rounded-2xl border bg-card p-6 shadow-slip lg:sticky lg:top-8 lg:w-[360px] lg:shrink-0">
							<h2 className="text-[15px] leading-[22px] font-medium">
								{t.share.studyTitle}
							</h2>
							<p className="text-[14px] leading-[22px] break-keep text-subtle">
								{t.share.studyBefore}
								<span className="marked text-foreground">
									{t.share.studyMarked}
								</span>
								{t.share.studyAfter}
							</p>
						</aside>
					)}
				</div>
			</main>
		</Frame>
	);
}

/** The one action of the page: open it (owner), add a copy (signed in), or sign in first. */
function AddAction({
	token,
	ownPassageId,
	signedIn,
}: {
	token: string;
	ownPassageId: string | null;
	signedIn: boolean;
}) {
	const { t } = useI18n();
	const router = useRouter();
	const addFn = useServerFn(addSharedPassage);
	const [adding, setAdding] = useState(false);

	if (ownPassageId) {
		return (
			<Button asChild size="lg" className="px-4">
				<Link to="/passages/$passageId" params={{ passageId: ownPassageId }}>
					{t.share.open}
				</Link>
			</Button>
		);
	}

	if (!signedIn) {
		return (
			<Button asChild size="lg" className="px-4">
				<Link to="/login" search={{ share: token }}>
					{t.share.signInToAdd}
				</Link>
			</Button>
		);
	}

	const add = async () => {
		setAdding(true);
		try {
			const { id } = await addFn({ data: { token } });
			await router.navigate({
				to: "/passages/$passageId",
				params: { passageId: id },
			});
		} catch {
			toast.error(t.share.addFailed);
			setAdding(false);
		}
	};

	return (
		<Button size="lg" className="px-4" disabled={adding} onClick={add}>
			<Plus strokeWidth={1.5} />
			{t.share.add}
		</Button>
	);
}

/** The passage as a page of text, laid out like the reader but without tappable words. */
function SharedText({ sentences }: { sentences: SharedPassage["sentences"] }) {
	const paragraphs = useMemo(() => {
		const groups = new Map<number, string[]>();
		for (const sentence of sentences) {
			const group = groups.get(sentence.paragraph) ?? [];
			group.push(sentence.text);
			groups.set(sentence.paragraph, group);
		}
		return [...groups.entries()].sort(([a], [b]) => a - b);
	}, [sentences]);

	return (
		<article
			lang="en"
			className="flex min-w-0 max-w-[68ch] flex-1 flex-col gap-6 font-serif text-[21px] leading-9 text-foreground"
		>
			{paragraphs.map(([paragraph, texts]) => (
				<p key={paragraph}>{texts.join(" ")}</p>
			))}
		</article>
	);
}

function LinkGone() {
	const { t } = useI18n();

	return (
		<Frame>
			<div className="mx-auto flex min-h-[60vh] w-full max-w-[480px] flex-col items-start justify-center gap-4 px-4">
				<h1 className="text-[28px] leading-8 font-medium">
					{t.share.goneTitle}
				</h1>
				<p className="text-[15px] leading-[22px] text-subtle">
					{t.share.goneBody}
				</p>
				<Button asChild size="lg" className="px-4">
					<Link to="/">{t.share.goneAction}</Link>
				</Button>
			</div>
		</Frame>
	);
}
