import { createFileRoute, notFound } from "@tanstack/react-router";
import { SentenceQuiz } from "@/components/sentence-quiz";
import { getPractice } from "@/functions/study";

export const Route = createFileRoute("/_app/passages/$passageId/practice")({
	// Tiles are shuffled randomly, so the quiz renders in the browser only; the data still loads
	// on the server.
	ssr: "data-only",
	loader: async ({ params }) => {
		const practice = await getPractice({
			data: { passageId: params.passageId },
		});
		if (practice.sentences.length === 0) throw notFound();
		return practice;
	},
	// Always open with the current progress rather than a cached copy.
	gcTime: 0,
	component: PracticePage,
});

function PracticePage() {
	const practice = Route.useLoaderData();

	// A different passage gets a fresh quiz.
	return <SentenceQuiz key={practice.passage.id} {...practice} />;
}
