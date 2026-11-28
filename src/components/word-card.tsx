import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Check, Highlighter, Volume2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
	getWordRelations,
	lookupWord,
	removeWord,
	saveWord,
} from "@/functions/vocabulary";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useI18n } from "@/lib/i18n/context";
import { canSpeak, speak } from "@/lib/speech";
import { normalizeWord } from "@/lib/text";
import type { DictionaryEntry, WordLookup } from "@/lib/types";

/** What the learner asked to see: a word, optionally with the sentence it was clicked in. */
export interface WordSelection {
	word: string;
	sentenceId?: string;
	sentenceText?: string;
}

interface WordLookupOptions {
	/** Called when a word turns out to be saved, gets saved, or is removed, so marks can follow. */
	onSavedChange?: (form: string, saved: boolean) => void;
}

/**
 * Drives a word card: the current selection, its dictionary lookup, and saving or removing the
 * word. Opening a card never saves anything; only the Save button does. Related words (synonyms,
 * antonyms) open on top of the selection and can be stepped back.
 */
export function useWordLookup({ onSavedChange }: WordLookupOptions = {}) {
	const { t } = useI18n();
	const queryClient = useQueryClient();
	const lookupFn = useServerFn(lookupWord);
	const saveFn = useServerFn(saveWord);
	const removeFn = useServerFn(removeWord);
	const [trail, setTrail] = useState<WordSelection[]>([]);

	const selection = trail.at(-1) ?? null;
	const form = selection ? normalizeWord(selection.word) : "";
	const queryKey = ["word", form] as const;

	const query = useQuery({
		queryKey,
		queryFn: () => lookupFn({ data: { word: selection?.word ?? "" } }),
		enabled: selection !== null && form.length > 0,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});

	const savedId = query.data?.found ? query.data.savedId : null;
	useEffect(() => {
		if (savedId && form) onSavedChange?.(form, true);
	}, [savedId, form, onSavedChange]);

	const setSaved = (id: string | null) => {
		queryClient.setQueryData<WordLookup>(queryKey, (current) =>
			current?.found ? { ...current, savedId: id } : current,
		);
	};

	const save = useMutation({
		mutationFn: () =>
			saveFn({ data: { word: form, sentenceId: selection?.sentenceId } }),
		onSuccess: (result) => {
			setSaved(result.savedId);
			onSavedChange?.(form, true);
		},
		onError: () => toast.error(t.word.saveFailed),
	});

	const remove = useMutation({
		mutationFn: (id: string) => removeFn({ data: { id } }),
		onSuccess: () => {
			setSaved(null);
			// Drop cached lookups so another form of the same word is not shown as saved.
			const currentKey = JSON.stringify(queryKey);
			queryClient.removeQueries({
				queryKey: ["word"],
				predicate: (cached) => JSON.stringify(cached.queryKey) !== currentKey,
			});
			onSavedChange?.(form, false);
		},
		onError: () => toast.error(t.word.removeFailed),
	});

	return {
		selection,
		form,
		query,
		canGoBack: trail.length > 1,
		select: useCallback(
			(next: WordSelection | null) => setTrail(next ? [next] : []),
			[],
		),
		openRelated: useCallback(
			(word: string) => setTrail((current) => [...current, { word }]),
			[],
		),
		goBack: useCallback(() => setTrail((current) => current.slice(0, -1)), []),
		save: () => save.mutate(),
		remove: () => savedId && remove.mutate(savedId),
		isSaving: save.isPending || remove.isPending,
	};
}

export type WordLookupController = ReturnType<typeof useWordLookup>;

function SectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<h3 className="text-[13px] leading-5 text-muted-foreground">{children}</h3>
	);
}

function RelatedWords({
	label,
	words,
	onOpen,
}: {
	label: string;
	words: string[];
	onOpen: (word: string) => void;
}) {
	if (words.length === 0) return null;
	return (
		<div className="grid grid-cols-[80px_1fr] gap-x-3">
			<SectionLabel>{label}</SectionLabel>
			<ul className="flex flex-wrap gap-x-3 gap-y-1">
				{words.map((word) => (
					<li key={word}>
						<button
							type="button"
							onClick={() => onOpen(word)}
							className="cursor-pointer rounded-sm text-[14px] leading-5 text-foreground underline decoration-border decoration-1 underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
						>
							{word}
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}

const WORD_LINK =
	"cursor-pointer rounded-sm text-[14px] leading-5 text-foreground underline decoration-border decoration-1 underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2";

/** One side of a word's common partners: the pattern ("ephemeral …") and the words that fill it. */
function PartnerLine({
	pattern,
	words,
	onOpen,
}: {
	pattern: string;
	words: string[];
	onOpen: (word: string) => void;
}) {
	if (words.length === 0) return null;
	return (
		<div lang="en" className="flex flex-col gap-1">
			<p className="font-serif text-[16px] leading-6 text-subtle">{pattern}</p>
			<ul className="flex flex-wrap gap-x-3 gap-y-1">
				{words.map((word) => (
					<li key={word}>
						<button
							type="button"
							onClick={() => onOpen(word)}
							className={WORD_LINK}
						>
							{word}
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}

/**
 * The words a headword connects to: the ones it is commonly used with, and its family (shared
 * root, words built from it, relatives). These come from slower sources than the definitions,
 * so they load on their own and the rest of the card does not wait for them.
 */
function WordRelations({
	word,
	onOpen,
}: {
	word: string;
	onOpen: (word: string) => void;
}) {
	const { t } = useI18n();
	const relationsFn = useServerFn(getWordRelations);
	const query = useQuery({
		queryKey: ["word-relations", word],
		queryFn: () => relationsFn({ data: { word } }),
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});

	if (query.isPending) {
		return (
			<section className="flex flex-col gap-2 border-t pt-4" aria-busy="true">
				<Skeleton className="h-5 w-24" />
				<Skeleton className="h-5 w-full" />
				<Skeleton className="h-5 w-3/5" />
			</section>
		);
	}

	const pairs = query.data?.pairs;
	const family = query.data?.family;
	const hasPairs = pairs && pairs.before.length + pairs.after.length > 0;
	const hasFamily =
		family &&
		(family.root !== null ||
			family.derived.length > 0 ||
			family.related.length > 0);

	return (
		<>
			{hasPairs && (
				<section className="flex flex-col gap-3 border-t pt-4">
					<SectionLabel>{t.word.usedWith}</SectionLabel>
					<PartnerLine
						pattern={`${word} …`}
						words={pairs.after}
						onOpen={onOpen}
					/>
					<PartnerLine
						pattern={`… ${word}`}
						words={pairs.before}
						onOpen={onOpen}
					/>
				</section>
			)}
			{hasFamily && (
				<section className="flex flex-col gap-3 border-t pt-4">
					<div className="flex flex-col gap-1">
						<SectionLabel>{t.word.family}</SectionLabel>
						{family.root && (
							<p className="text-[14px] leading-[22px] break-keep text-subtle">
								{t.word.rootNote(family.root.form, family.root.meaning)}
							</p>
						)}
					</div>
					<RelatedWords
						label={t.word.sameRoot}
						words={family.root?.words ?? []}
						onOpen={onOpen}
					/>
					<RelatedWords
						label={t.word.derived}
						words={family.derived}
						onOpen={onOpen}
					/>
					<RelatedWords
						label={t.word.related}
						words={family.related}
						onOpen={onOpen}
					/>
				</section>
			)}
		</>
	);
}

function EntryBody({
	entry,
	controller,
}: {
	entry: DictionaryEntry;
	controller: WordLookupController;
}) {
	const { t } = useI18n();
	const { selection, form, query, canGoBack } = controller;
	const savedId = query.data?.found ? query.data.savedId : null;
	const speakable = canSpeak();

	return (
		<div className="flex flex-col gap-5">
			<header className="flex flex-col gap-2">
				{canGoBack && (
					<button
						type="button"
						onClick={controller.goBack}
						className="-ml-1 flex h-7 w-fit cursor-pointer items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
					>
						<ArrowLeft className="size-4" strokeWidth={1.5} />
						{t.word.back}
					</button>
				)}
				<div className="flex items-start justify-between gap-3">
					<h2 className="font-serif text-[32px] leading-9 font-medium break-words text-foreground">
						<span className={savedId ? "marked" : undefined}>{entry.word}</span>
					</h2>
					{speakable && (
						<Button
							variant="outline"
							size="icon"
							aria-label={t.word.listenTo(entry.word)}
							onClick={() => speak(entry.word, { rate: 0.85 })}
						>
							<Volume2 strokeWidth={1.5} />
						</Button>
					)}
				</div>
				{(entry.ipa || entry.formNote) && (
					<p className="text-[14px] leading-5 text-subtle">
						{entry.ipa}
						{entry.ipa && entry.formNote && (
							<span className="text-muted-foreground"> · </span>
						)}
						{entry.formNote && (
							<span>
								{form}: {entry.formNote}
							</span>
						)}
					</p>
				)}
				<div className="pt-2">
					{savedId ? (
						<Button
							variant="outline"
							size="lg"
							aria-pressed="true"
							disabled={controller.isSaving}
							onClick={controller.remove}
							className="border-transparent bg-mark-soft px-3 hover:bg-mark"
						>
							<Check strokeWidth={1.5} />
							{t.word.saved}
						</Button>
					) : (
						<Button
							variant="outline"
							size="lg"
							aria-pressed="false"
							disabled={controller.isSaving}
							onClick={controller.save}
							className="px-3"
						>
							<Highlighter strokeWidth={1.5} />
							{t.word.save}
						</Button>
					)}
				</div>
			</header>

			<div className="flex flex-col gap-4">
				{entry.parts.map((part) => (
					<section key={part.partOfSpeech} className="flex flex-col gap-2">
						<SectionLabel>
							{t.word.partOfSpeech(part.partOfSpeech)}
						</SectionLabel>
						<ol className="flex flex-col gap-3">
							{part.senses.map((sense, index) => (
								<li
									key={sense.definition}
									className="grid grid-cols-[16px_1fr] gap-x-2 text-[15px] leading-[22px]"
								>
									<span className="text-muted-foreground tabular-nums">
										{index + 1}
									</span>
									<div className="flex flex-col gap-1">
										<p lang="en" className="text-foreground">
											{sense.definition}
										</p>
										{sense.korean.length > 0 && (
											<p
												lang="ko"
												className="text-[14px] leading-5 text-subtle"
											>
												{sense.korean.join(", ")}
											</p>
										)}
										{sense.example && (
											<p className="font-serif text-[15px] leading-[22px] text-muted-foreground">
												{sense.example}
											</p>
										)}
									</div>
								</li>
							))}
						</ol>
					</section>
				))}
			</div>

			{entry.etymology && (
				<section className="flex flex-col gap-2 border-t pt-4">
					<SectionLabel>{t.word.origin}</SectionLabel>
					<p className="text-[14px] leading-[22px] text-subtle">
						{entry.etymology}
					</p>
				</section>
			)}

			{(entry.synonyms.length > 0 || entry.antonyms.length > 0) && (
				<section className="flex flex-col gap-3 border-t pt-4">
					<RelatedWords
						label={t.word.synonyms}
						words={entry.synonyms}
						onOpen={controller.openRelated}
					/>
					<RelatedWords
						label={t.word.antonyms}
						words={entry.antonyms}
						onOpen={controller.openRelated}
					/>
				</section>
			)}

			<WordRelations word={entry.word} onOpen={controller.openRelated} />

			{selection?.sentenceText && (
				<section className="flex flex-col gap-2 border-t pt-4">
					<div className="flex items-center justify-between gap-3">
						<SectionLabel>{t.word.inPassage}</SectionLabel>
						{speakable && (
							<button
								type="button"
								onClick={() => speak(selection.sentenceText ?? "")}
								className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
							>
								<Volume2 className="size-4" strokeWidth={1.5} />
								{t.word.listen}
							</button>
						)}
					</div>
					<p className="font-serif text-[16px] leading-6 text-subtle">
						{selection.sentenceText}
					</p>
				</section>
			)}

			<footer className="flex items-center border-t pt-4">
				<a
					href={entry.sourceUrl}
					target="_blank"
					rel="noreferrer"
					className="rounded-sm text-[13px] leading-5 text-muted-foreground underline decoration-border underline-offset-4 transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
				>
					Wiktionary
				</a>
			</footer>
		</div>
	);
}

function CardSkeleton() {
	return (
		<div className="flex flex-col gap-5" aria-busy="true">
			<div className="flex flex-col gap-2">
				<Skeleton className="h-9 w-40" />
				<Skeleton className="h-5 w-28" />
			</div>
			<div className="flex flex-col gap-2">
				<Skeleton className="h-5 w-20" />
				<Skeleton className="h-5 w-full" />
				<Skeleton className="h-5 w-4/5" />
			</div>
			<div className="flex flex-col gap-2 border-t pt-4">
				<Skeleton className="h-5 w-16" />
				<Skeleton className="h-5 w-full" />
				<Skeleton className="h-5 w-3/5" />
			</div>
		</div>
	);
}

/** The card content for the current selection, in any of its states. */
export function WordCard({
	controller,
	placeholder,
}: {
	controller: WordLookupController;
	placeholder: React.ReactNode;
}) {
	const { t } = useI18n();
	const { selection, form, query } = controller;

	if (!selection) return <>{placeholder}</>;
	if (query.isPending) return <CardSkeleton />;

	if (query.isError || !query.data?.found) {
		return (
			<div className="flex flex-col gap-3">
				{controller.canGoBack && (
					<button
						type="button"
						onClick={controller.goBack}
						className="-ml-1 flex h-7 w-fit cursor-pointer items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
					>
						<ArrowLeft className="size-4" strokeWidth={1.5} />
						{t.word.back}
					</button>
				)}
				<h2 className="font-serif text-[32px] leading-9 font-medium break-words">
					{form || selection.word}
				</h2>
				<p className="text-[14px] leading-[22px] text-subtle">
					{query.isError ? t.word.lookupFailed : t.word.notFound}
				</p>
				{query.isError && (
					<Button
						variant="outline"
						size="sm"
						className="w-fit"
						onClick={() => query.refetch()}
					>
						{t.word.tryAgain}
					</Button>
				)}
			</div>
		);
	}

	return <EntryBody entry={query.data.entry} controller={controller} />;
}

/**
 * Hosts the word card: a sticky side panel on wide screens, a bottom sheet on narrow ones.
 */
export function WordPanel({
	controller,
	placeholder,
}: {
	controller: WordLookupController;
	placeholder: React.ReactNode;
}) {
	const { t } = useI18n();
	const isWide = useMediaQuery("(min-width: 1024px)");
	const { selection } = controller;

	return (
		<>
			<aside className="sticky top-8 hidden max-h-[calc(100vh-64px)] w-[360px] shrink-0 overflow-y-auto rounded-2xl border bg-card p-6 shadow-slip lg:block">
				<WordCard controller={controller} placeholder={placeholder} />
			</aside>

			<Sheet
				open={!isWide && selection !== null}
				onOpenChange={(open) => !open && controller.select(null)}
			>
				<SheetContent
					side="bottom"
					className="max-h-[80vh] gap-0 overflow-y-auto rounded-t-2xl p-6 pt-12"
				>
					<SheetTitle className="sr-only">{t.word.sheetTitle}</SheetTitle>
					<SheetDescription className="sr-only">
						{t.word.sheetDescription}
					</SheetDescription>
					<WordCard controller={controller} placeholder={null} />
				</SheetContent>
			</Sheet>
		</>
	);
}
