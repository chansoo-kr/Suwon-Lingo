import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { listPassages } from "@/functions/passages";
import { useI18n } from "@/lib/i18n/context";
import type { PassageSummary } from "@/lib/types";

export const Route = createFileRoute("/_app/")({
	loader: () => listPassages(),
	component: LibraryPage,
});

/** Column template shared by the header row and every passage row, so the columns line up. */
const COLUMNS =
	"md:grid md:grid-cols-[minmax(0,1fr)_96px_136px_104px] md:gap-x-6";

function LibraryPage() {
	const { t } = useI18n();
	const passages = Route.useLoaderData();

	if (passages.length === 0) return <EmptyLibrary />;

	return (
		<div className="flex flex-col gap-8">
			<PageHeader
				title={t.library.title}
				description={t.library.count(passages.length)}
				actions={
					<Button asChild size="lg" className="px-4">
						<Link to="/passages/new">
							<Plus strokeWidth={1.5} />
							{t.nav.newPassage}
						</Link>
					</Button>
				}
			/>

			<div className="flex flex-col">
				<div
					className={`hidden ${COLUMNS} border-b pb-2 text-[13px] leading-5 text-muted-foreground`}
				>
					<span>{t.library.columns.passage}</span>
					<span className="text-right">{t.library.columns.progress}</span>
					<span className="text-right">{t.library.columns.added}</span>
					<span />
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
	const { t, formatDate } = useI18n();
	const isComplete =
		passage.sentenceCount > 0 &&
		passage.completedCount === passage.sentenceCount;

	return (
		<li className="border-b">
			{/* The hover surface is inset from the divider so its rounded corners stay clean. */}
			<div
				className={`relative -mx-3 flex flex-col gap-3 rounded-lg px-3 py-4 transition-colors duration-150 hover:bg-muted ${COLUMNS} md:items-center`}
			>
				<div className="flex min-w-0 flex-col gap-1">
					{/* The link stretches over the whole row; the practice button sits above it. */}
					<Link
						to="/passages/$passageId"
						params={{ passageId: passage.id }}
						className="truncate text-[16px] leading-6 font-medium text-foreground after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
					>
						{passage.title}
					</Link>
					<span
						lang="en"
						className="truncate font-serif text-[15px] leading-[22px] text-subtle"
					>
						{passage.excerpt}
					</span>
				</div>

				<span
					className={`text-[14px] tabular-nums md:text-right ${
						isComplete ? "font-medium text-foreground" : "text-subtle"
					}`}
				>
					<span aria-hidden="true">
						{t.library.progress(passage.completedCount, passage.sentenceCount)}
					</span>
					<span className="sr-only">
						{t.library.progressLabel(
							passage.completedCount,
							passage.sentenceCount,
						)}
					</span>
				</span>
				<time
					dateTime={passage.createdAt}
					suppressHydrationWarning
					className="hidden text-right text-[14px] text-muted-foreground tabular-nums md:block"
				>
					{formatDate(passage.createdAt)}
				</time>
				<Button
					asChild
					variant="outline"
					className="relative h-9 w-fit px-3 md:justify-self-end"
				>
					<Link
						to="/passages/$passageId/practice"
						params={{ passageId: passage.id }}
					>
						{t.library.practice}
					</Link>
				</Button>
			</div>
		</li>
	);
}

function EmptyLibrary() {
	const { t } = useI18n();

	return (
		<div className="flex max-w-[880px] flex-col gap-8">
			<PageHeader
				title={t.library.title}
				description={t.library.emptyDescription}
			/>
			<ol className="grid gap-3 md:grid-cols-3">
				{t.library.steps.map((step, index) => (
					<li
						key={step.title}
						className="flex flex-col gap-2 rounded-xl border bg-card p-5 shadow-slip"
					>
						<span className="text-[13px] leading-5 text-muted-foreground tabular-nums">
							{index + 1}
						</span>
						<h2 className="text-[16px] leading-6 font-medium">{step.title}</h2>
						<p className="text-[14px] leading-[22px] break-keep text-subtle">
							{step.body}
						</p>
					</li>
				))}
			</ol>
			<Button asChild size="lg" className="w-fit px-4">
				<Link to="/passages/new">
					<Plus strokeWidth={1.5} />
					{t.library.addFirst}
				</Link>
			</Button>
		</div>
	);
}
