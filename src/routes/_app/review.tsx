import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { PageHeader } from "@/components/app-shell";
import { SentenceQuiz } from "@/components/sentence-quiz";
import { Button } from "@/components/ui/button";
import { getReviewSession } from "@/functions/study";
import { formatDueIn } from "@/lib/format";

export const Route = createFileRoute("/_app/review")({
	// Tiles are shuffled randomly, so the quiz renders in the browser only.
	ssr: "data-only",
	loader: () => getReviewSession(),
	gcTime: 0,
	component: ReviewPage,
});

function ReviewPage() {
	const session = Route.useLoaderData();
	const loadSession = useServerFn(getReviewSession);

	if (session.items.length === 0) {
		return (
			<div className="flex max-w-[640px] flex-col gap-6">
				<PageHeader
					title="Review"
					description={
						session.nextDueAt
							? `Nothing is due. The next sentence comes back ${formatDueIn(session.nextDueAt)}`
							: "Nothing is due yet"
					}
				/>
				<p className="text-[15px] leading-[22px] text-subtle">
					Sentences you have practiced return here on a schedule: after a day,
					then 3, 7, 14 and 30 days as long as you keep rebuilding them from
					memory. A sentence you miss starts over.
				</p>
				<Button asChild size="lg" className="w-fit px-4">
					<Link to="/">Open the library</Link>
				</Button>
			</div>
		);
	}

	return (
		<SentenceQuiz
			initial={session}
			loadNext={() => loadSession()}
			exit={{ to: "/", label: "Back to the library" }}
		/>
	);
}
