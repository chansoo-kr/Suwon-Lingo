import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWordLookup, WordPanel } from "@/components/word-card";
import { listVocabulary } from "@/functions/vocabulary";
import { formatDate, plural } from "@/lib/format";
import { normalizeWord } from "@/lib/text";
import type { VocabularyWord, WordLookup } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/vocabulary")({
	loader: () => listVocabulary(),
	component: VocabularyPage,
});

const COLUMNS =
	"md:grid md:grid-cols-[140px_minmax(0,1fr)_104px] md:gap-x-6 2xl:grid-cols-[160px_minmax(0,1fr)_200px_104px]";

function VocabularyPage() {
	const words = Route.useLoaderData();
	const router = useRouter();
	const queryClient = useQueryClient();
	const [search, setSearch] = useState("");

	const controller = useWordLookup({
		onSavedChange: useCallback(
			(_form: string, saved: boolean) => {
				// A removed word disappears from the list; reload it from the server.
				if (!saved) void router.invalidate();
			},
			[router],
		),
	});

	const visible = useMemo(() => {
		const term = search.trim().toLowerCase();
		if (!term) return words;
		return words.filter(
			(item) =>
				item.word.includes(term) ||
				item.forms.some((form) => form.includes(term)) ||
				item.entry.parts.some((part) =>
					part.senses.some((sense) =>
						sense.definition.toLowerCase().includes(term),
					),
				),
		);
	}, [words, search]);

	const open = (item: VocabularyWord) => {
		// The entry is already loaded with the list: hand it to the card without a new request.
		const lookup: WordLookup = {
			found: true,
			entry: item.entry,
			savedId: item.id,
		};
		queryClient.setQueryData(["word", normalizeWord(item.word), null], lookup);
		controller.select({
			word: item.word,
			sentenceText: item.context ?? undefined,
		});
	};

	if (words.length === 0) {
		return (
			<div className="flex max-w-[640px] flex-col gap-6">
				<PageHeader
					title="Vocabulary"
					description="Words you look up while reading are collected here"
				/>
				<p className="text-[15px] leading-[22px] text-subtle">
					Open a passage and tap a word you do not know. It is saved with its
					meaning, its origin and the sentence you found it in.
				</p>
				<Button asChild size="lg" className="w-fit px-4">
					<Link to="/">Open the library</Link>
				</Button>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-8">
			<PageHeader
				title="Vocabulary"
				description={`${plural(words.length, "word")} looked up`}
				actions={
					<div className="relative w-full sm:w-[280px]">
						<Search
							className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
							strokeWidth={1.5}
						/>
						<Input
							type="search"
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							placeholder="Search"
							aria-label="Search your vocabulary"
							className="h-9 pl-9 text-[14px] md:text-[14px]"
						/>
					</div>
				}
			/>

			<div className="flex items-start gap-12">
				<div className="flex min-w-0 flex-1 flex-col">
					<div
						className={`hidden ${COLUMNS} border-b pb-2 text-[13px] leading-5 text-muted-foreground`}
					>
						<span>Word</span>
						<span>Meaning</span>
						<span className="hidden 2xl:block">From</span>
						<span className="text-right">Added</span>
					</div>
					{visible.length === 0 ? (
						<p className="py-6 text-[14px] leading-5 text-subtle">
							No saved word matches “{search.trim()}”
						</p>
					) : (
						<ul className="flex flex-col">
							{visible.map((item) => {
								const first = item.entry.parts[0];
								const isOpen =
									controller.selection !== null &&
									normalizeWord(controller.selection.word) === item.word;
								return (
									<li key={item.id} className="border-b">
										<button
											type="button"
											onClick={() => open(item)}
											aria-pressed={isOpen}
											className={cn(
												"-mx-3 flex w-[calc(100%+24px)] cursor-pointer flex-col gap-1 rounded-lg px-3 py-3 text-left transition-colors duration-150 hover:bg-muted focus-visible:outline-2 md:items-baseline",
												COLUMNS,
												isOpen && "bg-muted",
											)}
										>
											<span className="truncate font-serif text-[19px] leading-7 text-foreground">
												{item.word}
											</span>
											<span className="truncate text-[14px] leading-[22px] text-subtle">
												{first && (
													<span className="text-muted-foreground">
														{first.partOfSpeech}{" "}
													</span>
												)}
												{first?.senses[0]?.definition}
											</span>
											<span className="hidden truncate text-[14px] leading-[22px] text-muted-foreground 2xl:block">
												{item.passageTitle ?? ""}
											</span>
											<time
												dateTime={item.createdAt}
												suppressHydrationWarning
												className="hidden text-right text-[14px] leading-[22px] text-muted-foreground tabular-nums md:block"
											>
												{formatDate(item.createdAt)}
											</time>
										</button>
									</li>
								);
							})}
						</ul>
					)}
				</div>

				<WordPanel
					controller={controller}
					placeholder={
						<div className="flex flex-col gap-2">
							<h2 className="text-[15px] leading-[22px] font-medium">
								Select a word
							</h2>
							<p className="text-[14px] leading-[22px] text-subtle">
								Its full entry opens here, with the sentence you found it in
							</p>
						</div>
					}
				/>
			</div>
		</div>
	);
}
