import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, CornerDownLeft, Eye, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { recordReview } from "@/functions/study";
import { formatDueIn, plural } from "@/lib/format";
import { canSpeak, speak, stopSpeaking } from "@/lib/speech";
import { buildTiles, shuffledOrder } from "@/lib/text";
import type { QuizItem, ReviewOutcome, ReviewResult } from "@/lib/types";
import { cn } from "@/lib/utils";

interface QueueEntry {
	item: QuizItem;
	/** A second pass over a sentence that needed help; it is practice only and not recorded. */
	isRetry: boolean;
}

type Phase = "arranging" | "wrong" | "correct" | "revealed";

interface Outcome {
	outcome: ReviewOutcome;
	result: ReviewResult | null;
}

interface QuizSession {
	items: QuizItem[];
	/** Sentences still waiting once this session is done. */
	remaining: number;
}

interface QuizExit {
	to: string;
	params?: Record<string, string>;
	label: string;
}

interface SentenceQuizProps {
	initial: QuizSession;
	/** Fetches the next batch of sentences when the learner chooses to continue. */
	loadNext: () => Promise<QuizSession>;
	exit: QuizExit;
}

interface QuizRoundProps extends QuizSession {
	exit: QuizExit;
	onContinue: () => void;
	isLoadingNext: boolean;
}

const OUTCOME_LABEL: Record<ReviewOutcome, string> = {
	clean: "Rebuilt from memory",
	assisted: "Rebuilt with help",
	failed: "Answer shown",
};

/**
 * Sentence arrangement quiz. The learner rebuilds each sentence from shuffled tiles, with the
 * preceding sentence as the cue. The first attempt at a sentence decides how its next review is
 * scheduled; sentences that needed help come back once more at the end of the session.
 */
export function SentenceQuiz({ initial, loadNext, exit }: SentenceQuizProps) {
	const [session, setSession] = useState(initial);
	const [round, setRound] = useState(0);
	const [isLoadingNext, setIsLoadingNext] = useState(false);

	const continueSession = async () => {
		setIsLoadingNext(true);
		try {
			setSession(await loadNext());
			setRound((current) => current + 1);
		} catch {
			toast.error("Could not load the next sentences");
		} finally {
			setIsLoadingNext(false);
		}
	};

	if (session.items.length === 0) {
		return (
			<div className="mx-auto flex w-full max-w-[760px] flex-col items-start gap-4">
				<h1 className="text-[28px] leading-8 font-medium">
					Nothing left to practice
				</h1>
				<p className="text-[15px] leading-[22px] text-subtle">
					Every sentence here is scheduled for a later review
				</p>
				<Button asChild size="lg" className="px-4">
					<Link to={exit.to} params={exit.params}>
						{exit.label}
					</Link>
				</Button>
			</div>
		);
	}

	return (
		<QuizRound
			// A new round starts from a clean state.
			key={round}
			items={session.items}
			remaining={session.remaining}
			exit={exit}
			onContinue={continueSession}
			isLoadingNext={isLoadingNext}
		/>
	);
}

function QuizRound({
	items,
	remaining,
	exit,
	onContinue,
	isLoadingNext,
}: QuizRoundProps) {
	const router = useRouter();
	const recordFn = useServerFn(recordReview);

	const [queue, setQueue] = useState<QueueEntry[]>(() =>
		items.map((item) => ({ item, isRetry: false })),
	);
	const [index, setIndex] = useState(0);
	const [placed, setPlaced] = useState<number[]>([]);
	const [phase, setPhase] = useState<Phase>("arranging");
	const [hadMistake, setHadMistake] = useState(false);
	const [usedHint, setUsedHint] = useState(false);
	const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});

	const entry = queue[index] ?? null;
	const isFinished = entry === null;

	// Tiles and their shuffled order are fixed for as long as a sentence is on screen.
	const tiles = useMemo(
		() =>
			entry
				? buildTiles(entry.item.text, entry.isRetry ? 5 : entry.item.box)
				: [],
		[entry],
	);
	const bankOrder = useMemo(() => shuffledOrder(tiles.length), [tiles]);

	const isComplete = placed.length === tiles.length;
	const wrongSlots = useMemo(
		() =>
			phase === "wrong"
				? new Set(
						placed.flatMap((tile, slot) =>
							tiles[tile] === tiles[slot] ? [] : [slot],
						),
					)
				: new Set<number>(),
		[phase, placed, tiles],
	);

	const record = useCallback(
		async (current: QueueEntry, outcome: ReviewOutcome) => {
			if (current.isRetry) return;
			const sentenceId = current.item.sentenceId;
			setOutcomes((previous) => ({
				...previous,
				[sentenceId]: { outcome, result: null },
			}));
			try {
				const result = await recordFn({ data: { sentenceId, outcome } });
				setOutcomes((previous) => ({
					...previous,
					[sentenceId]: { outcome, result },
				}));
			} catch {
				toast.error(
					"Could not save this result. Your progress here was not recorded.",
				);
			}
		},
		[recordFn],
	);

	const place = (tile: number) => {
		if (phase === "correct" || phase === "revealed" || placed.includes(tile))
			return;
		setPlaced((current) => [...current, tile]);
		setPhase("arranging");
	};

	const unplace = useCallback(
		(slot: number) => {
			if (phase === "correct" || phase === "revealed") return;
			setPlaced((current) =>
				current.filter((_, position) => position !== slot),
			);
			setPhase("arranging");
		},
		[phase],
	);

	const check = useCallback(() => {
		if (!entry || !isComplete || phase !== "arranging") return;
		// Compare the text in each slot, so identical tiles are interchangeable.
		const isCorrect = placed.every((tile, slot) => tiles[tile] === tiles[slot]);
		if (isCorrect) {
			setPhase("correct");
			void record(entry, hadMistake || usedHint ? "assisted" : "clean");
		} else {
			setPhase("wrong");
			setHadMistake(true);
		}
	}, [entry, isComplete, phase, placed, tiles, record, hadMistake, usedHint]);

	const reveal = () => {
		if (!entry || phase === "correct" || phase === "revealed") return;
		setPhase("revealed");
		void record(entry, "failed");
	};

	const listen = () => {
		if (!entry) return;
		if (phase === "arranging" || phase === "wrong") setUsedHint(true);
		speak(entry.item.text);
	};

	const next = useCallback(() => {
		if (!entry) return;
		const neededHelp = phase === "revealed" || hadMistake || usedHint;
		if (neededHelp && !entry.isRetry) {
			setQueue((current) => [...current, { item: entry.item, isRetry: true }]);
		}
		stopSpeaking();
		setIndex((current) => current + 1);
		setPlaced([]);
		setPhase("arranging");
		setHadMistake(false);
		setUsedHint(false);
	}, [entry, phase, hadMistake, usedHint]);

	useEffect(() => {
		if (isFinished) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			const control = (event.target as HTMLElement).closest("button, a");
			if (event.key === "Enter") {
				// Other controls (Listen, Show answer, End session) keep their own Enter.
				if (control && !control.hasAttribute("data-tile")) return;
				event.preventDefault();
				if (phase === "correct" || phase === "revealed") next();
				else check();
			} else if (event.key === "Backspace" && placed.length > 0) {
				event.preventDefault();
				unplace(placed.length - 1);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [isFinished, phase, placed.length, next, check, unplace]);

	// Counters in the navigation and library depend on what was just practiced.
	useEffect(() => {
		if (isFinished) void router.invalidate();
	}, [isFinished, router]);

	if (isFinished) {
		return (
			<Summary
				items={items}
				outcomes={outcomes}
				remaining={remaining}
				exit={exit}
				onContinue={onContinue}
				isLoadingNext={isLoadingNext}
			/>
		);
	}

	const { item, isRetry } = entry;
	const firstPassTotal = items.length;
	const firstPassDone = Math.min(index, firstPassTotal);
	const isSettled = phase === "correct" || phase === "revealed";
	const outcome = outcomes[item.sentenceId];
	const willRetry =
		!isRetry && (phase === "revealed" || hadMistake || usedHint);
	const isLastStep = index + 1 === queue.length && !willRetry;

	return (
		<div className="mx-auto flex w-full max-w-[760px] flex-col gap-8">
			<header className="flex flex-col gap-4">
				<div className="flex items-center justify-between gap-4">
					<p className="truncate text-[14px] leading-5 text-subtle">
						{item.passageTitle}
						<span className="text-muted-foreground">
							{" "}
							· sentence {item.position + 1}
						</span>
					</p>
					<Button asChild variant="ghost" size="sm" className="text-subtle">
						<Link to={exit.to} params={exit.params}>
							<X strokeWidth={1.5} />
							End session
						</Link>
					</Button>
				</div>
				<div className="flex items-center gap-3">
					<div
						className="h-1 flex-1 overflow-hidden rounded-full bg-muted"
						role="progressbar"
						aria-label="Session progress"
						aria-valuemin={0}
						aria-valuemax={firstPassTotal}
						aria-valuenow={firstPassDone}
					>
						<div
							className="h-full origin-left rounded-full bg-foreground transition-transform duration-500 ease-out"
							style={{ transform: `scaleX(${firstPassDone / firstPassTotal})` }}
						/>
					</div>
					<span className="text-[13px] leading-5 text-muted-foreground tabular-nums">
						{isRetry
							? "Second try"
							: `${firstPassDone + 1} of ${firstPassTotal}`}
					</span>
				</div>
			</header>

			<section
				key={`${item.sentenceId}:${isRetry}`}
				className="flex animate-rise flex-col gap-6"
			>
				<div className="flex flex-col gap-1">
					<p className="text-[13px] leading-5 text-muted-foreground">
						{item.previousText ? "After this sentence" : "Opening sentence"}
					</p>
					<p className="font-serif text-[18px] leading-7 text-subtle">
						{item.previousText ??
							`The passage “${item.passageTitle}” begins here`}
					</p>
				</div>

				<div className="flex flex-col gap-3">
					<p className="text-[13px] leading-5 text-muted-foreground">
						{isSettled ? "The sentence" : "Rebuild what comes next"}
					</p>

					{isSettled ? (
						<div
							className={cn(
								"rounded-2xl border p-6",
								phase === "correct"
									? "border-positive/25 bg-positive-soft"
									: "bg-card",
							)}
						>
							<p className="font-serif text-[24px] leading-9 text-foreground">
								{item.text}
							</p>
						</div>
					) : (
						<div className="ruled flex min-h-[112px] flex-wrap content-start gap-x-2 gap-y-3 rounded-2xl border bg-card px-4 pt-[6px] pb-3">
							{placed.map((tile, slot) => (
								<button
									// A tile sits in at most one slot, so its index identifies it.
									key={tile}
									type="button"
									data-tile
									onClick={() => unplace(slot)}
									aria-label={`Remove “${tiles[tile]}”`}
									className={cn(
										"slip cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2",
										wrongSlots.has(slot) &&
											"border-destructive/40 bg-destructive-soft hover:bg-destructive-soft",
									)}
								>
									{tiles[tile]}
								</button>
							))}
							{placed.length === 0 && (
								<p className="flex h-11 items-center text-[15px] text-muted-foreground">
									Tap the pieces below in order
								</p>
							)}
						</div>
					)}

					{!isSettled && (
						<p
							className="min-h-5 text-[14px] leading-5 text-destructive"
							aria-live="polite"
						>
							{phase === "wrong" &&
								`${plural(wrongSlots.size, "piece")} out of place. Tap a marked piece to move it back.`}
						</p>
					)}
				</div>

				{!isSettled && (
					<div className="flex flex-wrap gap-x-2 gap-y-3">
						{bankOrder.map((tile) => {
							const isUsed = placed.includes(tile);
							return (
								<button
									key={tile}
									type="button"
									data-tile
									// Not the `disabled` attribute: a disabled button that still has focus
									// would swallow the Enter and Backspace shortcuts.
									aria-disabled={isUsed}
									tabIndex={isUsed ? -1 : 0}
									onClick={() => place(tile)}
									className={cn(
										"slip cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2",
										// A used tile leaves its outline behind so the bank does not reflow.
										isUsed &&
											"cursor-default border-dashed bg-transparent text-transparent shadow-none hover:bg-transparent",
									)}
								>
									{tiles[tile]}
								</button>
							);
						})}
					</div>
				)}

				{isSettled && (
					<p
						className="flex items-center gap-2 text-[14px] leading-5 text-subtle"
						aria-live="polite"
					>
						{phase === "correct" && (
							<Check className="size-4 text-positive" strokeWidth={1.5} />
						)}
						{isRetry
							? phase === "correct"
								? "Rebuilt on the second try"
								: "Read it once more, it returns in your next review"
							: outcome
								? `${OUTCOME_LABEL[outcome.outcome]}${
										outcome.result
											? ` · next review ${formatDueIn(outcome.result.dueAt)}`
											: ""
									}`
								: null}
					</p>
				)}
			</section>

			<footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
				<div className="flex items-center gap-1">
					{canSpeak() && (
						<Button
							variant="ghost"
							size="lg"
							className="text-subtle"
							onClick={listen}
						>
							<Volume2 strokeWidth={1.5} />
							Listen
						</Button>
					)}
					{!isSettled && (
						<Button
							variant="ghost"
							size="lg"
							className="text-subtle"
							onClick={reveal}
						>
							<Eye strokeWidth={1.5} />
							Show answer
						</Button>
					)}
				</div>
				{isSettled ? (
					<Button size="lg" className="px-4" onClick={next} autoFocus>
						{isLastStep ? "Finish" : "Next"}
						<CornerDownLeft strokeWidth={1.5} />
					</Button>
				) : (
					<Button
						size="lg"
						className="px-4"
						disabled={!isComplete || phase === "wrong"}
						onClick={check}
					>
						Check
						<CornerDownLeft strokeWidth={1.5} />
					</Button>
				)}
			</footer>
		</div>
	);
}

function Summary({
	items,
	outcomes,
	remaining,
	exit,
	onContinue,
	isLoadingNext,
}: {
	items: QuizItem[];
	outcomes: Record<string, Outcome>;
	remaining: number;
	exit: QuizExit;
	onContinue: () => void;
	isLoadingNext: boolean;
}) {
	const counts = { clean: 0, assisted: 0, failed: 0 };
	for (const item of items) {
		const outcome = outcomes[item.sentenceId]?.outcome;
		if (outcome) counts[outcome] += 1;
	}

	return (
		<div className="mx-auto flex w-full max-w-[760px] animate-rise flex-col gap-8">
			<header className="flex flex-col gap-1">
				<h1 className="text-[28px] leading-8 font-medium">Session complete</h1>
				<p className="text-[14px] leading-5 text-subtle">
					{plural(items.length, "sentence")} practiced
					{remaining > 0 &&
						` · ${remaining.toLocaleString("en-US")} more waiting`}
				</p>
			</header>

			<dl className="grid grid-cols-3 gap-3">
				{(
					[
						["clean", "From memory"],
						["assisted", "With help"],
						["failed", "Answer shown"],
					] as const
				).map(([key, label]) => (
					<div
						key={key}
						className="flex flex-col gap-2 rounded-xl border bg-card p-4"
					>
						<dt className="text-[13px] leading-5 text-muted-foreground">
							{label}
						</dt>
						<dd className="text-[28px] leading-none font-medium tabular-nums">
							{counts[key]}
						</dd>
					</div>
				))}
			</dl>

			<ol className="flex flex-col">
				{items.map((item) => {
					const outcome = outcomes[item.sentenceId];
					return (
						<li
							key={item.sentenceId}
							className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 border-t py-3 last:border-b"
						>
							<p className="font-serif text-[17px] leading-6 text-foreground">
								{item.text}
							</p>
							<p className="text-right text-[13px] leading-5 text-muted-foreground tabular-nums">
								{outcome?.result
									? `Review ${formatDueIn(outcome.result.dueAt)}`
									: "Not recorded"}
							</p>
						</li>
					);
				})}
			</ol>

			<footer className="flex items-center gap-2">
				{remaining > 0 && (
					<Button
						size="lg"
						className="px-4"
						disabled={isLoadingNext}
						onClick={onContinue}
					>
						Continue with the next sentences
					</Button>
				)}
				<Button
					asChild
					size="lg"
					variant={remaining > 0 ? "outline" : "default"}
					className="px-4"
				>
					<Link to={exit.to} params={exit.params}>
						{exit.label}
					</Link>
				</Button>
			</footer>
		</div>
	);
}
