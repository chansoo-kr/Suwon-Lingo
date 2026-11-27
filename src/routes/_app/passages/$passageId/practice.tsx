import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { SentenceQuiz } from "@/components/sentence-quiz";
import { getPracticeSession } from "@/functions/study";

export const Route = createFileRoute("/_app/passages/$passageId/practice")({
	// Tiles are shuffled randomly, so the quiz renders in the browser only; the data still loads
	// on the server.
	ssr: "data-only",
	loader: ({ params }) =>
		getPracticeSession({ data: { passageId: params.passageId } }),
	// Always start from a fresh session rather than a cached one.
	gcTime: 0,
	component: PracticePage,
});

function PracticePage() {
	const session = Route.useLoaderData();
	const { passageId } = Route.useParams();
	const loadSession = useServerFn(getPracticeSession);

	return (
		<SentenceQuiz
			initial={session}
			loadNext={() => loadSession({ data: { passageId } })}
			exit={{
				to: "/passages/$passageId",
				params: { passageId },
				label: "Back to the passage",
			}}
		/>
	);
}
