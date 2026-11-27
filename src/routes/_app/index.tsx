import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { listPassages } from "@/functions/passages";
import { formatDate, plural } from "@/lib/format";
import type { PassageSummary } from "@/lib/types";

export const Route = createFileRoute("/_app/")({
	loader: () => listPassages(),
	component: LibraryPage,
});

/** Column template shared by the header row and every passage row, so the numbers line up. */
const COLUMNS =
	"md:grid md:grid-cols-[minmax(0,1fr)_96px_96px_96px_120px] md:gap-x-6";

function LibraryPage() {
	const passages = Route.useLoaderData();
	const dueTotal = passages.reduce((sum, passage) => sum + passage.dueCount, 0);

	if (passages.length === 0) return <EmptyLibrary />;

	return (
		<div className="flex flex-col gap-8">
			<PageHeader
				title="Library"
				description={plural(passages.length, "passage")}
				actions={
					<Button asChild size="lg" className="px-4">
						<Link to="/passages/new">
							<Plus strokeWidth={1.5} />
							New passage
						</Link>
					</Button>
				}
			/>

			{dueTotal > 0 && (
				<div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card px-5 py-4 shadow-slip">
					<div className="flex flex-col gap-1">
						<p className="text-[15px] leading-[22px] font-medium">
							{plural(dueTotal, "sentence")} due for review
						</p>
						<p className="text-[14px] leading-5 text-subtle">
							Rebuilding them now keeps them from slipping
						</p>
					</div>
					<Button asChild variant="outline" size="lg" className="px-4">
						<Link to="/review">Start review</Link>
					</Button>
				</div>
			)}

			<div className="flex flex-col">
				<div
					className={`hidden ${COLUMNS} border-b pb-2 text-[13px] leading-5 text-muted-foreground`}
				>
					<span>Passage</span>
					<span className="text-right">Sentences</span>
					<span className="text-right">Learned</span>
					<span className="text-right">Due</span>
					<span className="text-right">Added</span>
				</div>
				<ul className="flex flex-col">
					{passages.map((passage) => (
						<PassageRow key={passage.id} passage={passage} />
					))}
				</ul>
			</div>
		</div>
	);
}

function PassageRow({ passage }: { passage: PassageSummary }) {
	return (
		<li className="border-b">
			<Link
				to="/passages/$passageId"
				params={{ passageId: passage.id }}
				className={`-mx-3 flex flex-col gap-2 rounded-lg px-3 py-4 transition-colors duration-150 hover:bg-muted focus-visible:outline-2 ${COLUMNS} md:items-center`}
			>
				<span className="flex min-w-0 flex-col gap-1">
					<span className="truncate text-[16px] leading-6 font-medium text-foreground">
						{passage.title}
					</span>
					<span className="truncate font-serif text-[15px] leading-[22px] text-subtle">
						{passage.excerpt}
					</span>
				</span>

				{/* Narrow screens: one line of meta instead of columns. */}
				<span className="text-[13px] leading-5 text-muted-foreground tabular-nums md:hidden">
					{plural(passage.sentenceCount, "sentence")} · {passage.learnedCount}{" "}
					learned · {passage.dueCount} due
				</span>

				<span className="hidden text-right text-[14px] text-subtle tabular-nums md:block">
					{passage.sentenceCount}
				</span>
				<span className="hidden text-right text-[14px] text-subtle tabular-nums md:block">
					{passage.learnedCount}
				</span>
				<span
					className={`hidden text-right text-[14px] tabular-nums md:block ${
						passage.dueCount > 0
							? "font-medium text-foreground"
							: "text-muted-foreground"
					}`}
				>
					{passage.dueCount}
				</span>
				<time
					dateTime={passage.createdAt}
					suppressHydrationWarning
					className="hidden text-right text-[14px] text-muted-foreground tabular-nums md:block"
				>
					{formatDate(passage.createdAt)}
				</time>
			</Link>
		</li>
	);
}

const STEPS = [
	{
		title: "Add a passage",
		body: "Paste an article, a textbook page or a speech. It is split into sentences for you.",
	},
	{
		title: "Read and tap",
		body: "Tap any word for its meaning, origin, synonyms and antonyms. Words you look up stay marked.",
	},
	{
		title: "Rebuild from memory",
		body: "Arrange each sentence from shuffled pieces. Sentences you miss return sooner, ones you know return later.",
	},
];

function EmptyLibrary() {
	return (
		<div className="flex max-w-[880px] flex-col gap-8">
			<PageHeader
				title="Library"
				description="Your passages will be listed here"
			/>
			<ol className="grid gap-3 md:grid-cols-3">
				{STEPS.map((step, index) => (
					<li
						key={step.title}
						className="flex flex-col gap-2 rounded-xl border bg-card p-5 shadow-slip"
					>
						<span className="text-[13px] leading-5 text-muted-foreground tabular-nums">
							{index + 1}
						</span>
						<h2 className="text-[16px] leading-6 font-medium">{step.title}</h2>
						<p className="text-[14px] leading-[22px] text-subtle">
							{step.body}
						</p>
					</li>
				))}
			</ol>
			<Button asChild size="lg" className="w-fit px-4">
				<Link to="/passages/new">
					<Plus strokeWidth={1.5} />
					Add your first passage
				</Link>
			</Button>
		</div>
	);
}
