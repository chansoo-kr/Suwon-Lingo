import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ArrowLeft,
	ArrowRight,
	Check,
	CornerDownLeft,
	Eye,
	RotateCcw,
	Volume2,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { completeSentence, resetPassage } from "@/functions/study";
import { useI18n } from "@/lib/i18n/context";
import { canSpeak, speak, stopSpeaking } from "@/lib/speech";
import { buildTiles, shuffledOrder, type TileSize } from "@/lib/text";
import type { PracticeData } from "@/lib/types";
import { cn } from "@/lib/utils";

type Phase = "arranging" | "wrong" | "correct" | "revealed";

const TILE_SIZE_KEY = "quiz-tile-size";

function readTileSize(): TileSize {
	try {
		return window.localStorage.getItem(TILE_SIZE_KEY) === "phrases"
			? "phrases"
			: "words";
	} catch {
		return "words";
	}
}

/**
 * Sentence arrangement quiz for one passage. The learner goes through the sentences one at a
 * time and rebuilds each from shuffled tiles, with the preceding sentence as the cue. They can
 * step back and forth freely, redo the sentence on screen, or start the whole passage over.
 */
export function SentenceQuiz({ passage, sentences }: PracticeData) {
	const { t } = useI18n();
	const completeFn = useServerFn(completeSentence);
	const resetFn = useServerFn(resetPassage);

	const [done, setDone] = useState(
		() => new Set(sentences.filter((s) => s.completed).map((s) => s.id)),
	);
	// Resume at the first sentence that is not rebuilt yet.
	const [index, setIndex] = useState(() => {
		const firstOpen = sentences.findIndex((s) => !s.completed);
		return firstOpen === -1 ? 0 : firstOpen;
	});
	const [isFinished, setIsFinished] = useState(
		() => sentences.length > 0 && sentences.every((s) => s.completed),
	);
	const [placed, setPlaced] = useState<number[]>([]);
	const [phase, setPhase] = useState<Phase>("arranging");
	// Bumped to reshuffle the tiles of the sentence on screen.
	const [attempt, setAttempt] = useState(0);
	// True when the sentence just rebuilt was the last one still open.
	const [completedAll, setCompletedAll] = useState(false);
	const [tileSize, setTileSize] = useState<TileSize>(readTileSize);
	const [confirmingReset, setConfirmingReset] = useState(false);
	const [isResetting, setIsResetting] = useState(false);

	const sentence = sentences[index];
	const total = sentences.length;
	const isSettled = phase === "correct" || phase === "revealed";

	const tiles = useMemo(
		() => buildTiles(sentence.text, tileSize),
		[sentence.text, tileSize],
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is the reshuffle trigger
	const bankOrder = useMemo(
		() => shuffledOrder(tiles.length),
		[tiles, attempt],
	);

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

	/** Clears the board for the sentence on screen and shuffles its tiles again. */
	const redo = useCallback(() => {
		stopSpeaking();
		setPlaced([]);
		setPhase("arranging");
		setCompletedAll(false);
		setAttempt((current) => current + 1);
	}, []);

	const goTo = useCallback(
		(next: number) => {
			if (next < 0 || next >= total) return;
			setIndex(next);
			setIsFinished(false);
			redo();
		},
		[total, redo],
	);

	const changeTileSize = (size: TileSize) => {
		setTileSize(size);
		try {
			window.localStorage.setItem(TILE_SIZE_KEY, size);
		} catch {
			// Storage can be unavailable (private mode); the choice then lasts for this visit.
		}
		redo();
	};

	const place = (tile: number) => {
		if (isSettled || placed.includes(tile)) return;
		setPlaced((current) => [...current, tile]);
		setPhase("arranging");
	};

	const unplace = useCallback(
		(slot: number) => {
			if (isSettled) return;
			setPlaced((current) =>
				current.filter((_, position) => position !== slot),
			);
			setPhase("arranging");
		},
		[isSettled],
	);

	const check = useCallback(() => {
		if (!isComplete || phase !== "arranging") return;
		// Compare the text in each slot, so identical tiles are interchangeable.
		const isCorrect = placed.every((tile, slot) => tiles[tile] === tiles[slot]);
		if (!isCorrect) {
			setPhase("wrong");
			return;
		}
		setPhase("correct");
		if (!done.has(sentence.id)) {
			setCompletedAll(done.size + 1 === total);
			setDone((current) => new Set(current).add(sentence.id));
			completeFn({ data: { sentenceId: sentence.id } }).catch(() => {
				toast.error(t.quiz.saveFailed);
			});
		}
	}, [
		isComplete,
		phase,
		placed,
		tiles,
		done,
		total,
		sentence.id,
		completeFn,
		t,
	]);

	const reveal = () => {
		if (!isSettled) setPhase("revealed");
	};

	/**
	 * After a sentence is settled: the end screen once the last open sentence has been rebuilt,
	 * otherwise the next sentence, wrapping around to one that is still open.
	 */
	const advance = useCallback(() => {
		const firstOpen = sentences.findIndex((s) => !done.has(s.id));
		const isLast = index + 1 === total;
		if (completedAll || (isLast && firstOpen === -1)) {
			stopSpeaking();
			setIsFinished(true);
		} else if (!isLast) {
			goTo(index + 1);
		} else {
			goTo(firstOpen);
		}
	}, [index, total, sentences, done, completedAll, goTo]);

	const startOver = async () => {
		setIsResetting(true);
		try {
			await resetFn({ data: { passageId: passage.id } });
			setDone(new Set());
			setConfirmingReset(false);
			goTo(0);
		} catch {
			toast.error(t.quiz.resetFailed);
		} finally {
			setIsResetting(false);
		}
	};

	useEffect(() => {
		if (isFinished) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			// Leave the keyboard to an open dialog or menu.
			if (document.querySelector("[role=alertdialog], [role=menu]")) return;
			const control = (event.target as HTMLElement).closest("button, a");

			if (event.key === "Enter") {
				// Other controls keep their own Enter; tiles hand it to Check.
				if (control && !control.hasAttribute("data-tile")) return;
				event.preventDefault();
				if (isSettled) advance();
				else check();
			} else if (event.key === "Backspace" && placed.length > 0) {
				event.preventDefault();
				unplace(placed.length - 1);
			} else if (event.key === "ArrowLeft") {
				goTo(index - 1);
			} else if (event.key === "ArrowRight") {
				goTo(index + 1);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [
		isFinished,
		isSettled,
		placed.length,
		index,
		advance,
		check,
		unplace,
		goTo,
	]);

	const resetDialog = (
		<AlertDialog open={confirmingReset} onOpenChange={setConfirmingReset}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t.quiz.startOverTitle}</AlertDialogTitle>
					<AlertDialogDescription>
						{t.quiz.startOverBody(total)}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t.quiz.cancel}</AlertDialogCancel>
					<AlertDialogAction
						disabled={isResetting}
						onClick={(event) => {
							// Keep the dialog open until the reset has been saved.
							event.preventDefault();
							void startOver();
						}}
					>
						{t.quiz.startOver}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);

	const passageLink = {
		to: "/passages/$passageId",
		params: { passageId: passage.id },
	} as const;

	if (isFinished) {
		return (
			<div className="mx-auto flex w-full max-w-[760px] animate-rise flex-col gap-8">
				<header className="flex flex-col gap-1">
					<p className="truncate text-[14px] leading-5 text-subtle">
						{passage.title}
					</p>
					<h1 className="flex items-center gap-3 text-[28px] leading-8 font-medium">
						<Check className="size-6 text-positive" strokeWidth={1.5} />
						{t.quiz.doneTitle}
					</h1>
					<p className="text-[15px] leading-[22px] text-subtle">
						{t.quiz.doneBody(total)}
					</p>
				</header>
				<ol className="flex flex-col">
					{sentences.map((item, position) => (
						<li key={item.id} className="border-t last:border-b">
							<button
								type="button"
								onClick={() => goTo(position)}
								className="-mx-3 grid w-[calc(100%+24px)] cursor-pointer grid-cols-[32px_1fr] gap-x-2 rounded-lg px-3 py-3 text-left transition-colors duration-150 hover:bg-muted focus-visible:outline-2"
							>
								<span className="text-[13px] leading-6 text-muted-foreground tabular-nums">
									{position + 1}
								</span>
								<span className="font-serif text-[17px] leading-6 text-foreground">
									{item.text}
								</span>
							</button>
						</li>
					))}
				</ol>
				<footer className="flex flex-wrap items-center gap-2">
					<Button
						size="lg"
						className="px-4"
						onClick={() => setConfirmingReset(true)}
					>
						<RotateCcw strokeWidth={1.5} />
						{t.quiz.startOver}
					</Button>
					<Button asChild size="lg" variant="outline" className="px-4">
						<Link {...passageLink}>{t.quiz.backToPassage}</Link>
					</Button>
				</footer>
				{resetDialog}
			</div>
		);
	}

	const previous = sentences[index - 1];
	const isLastStep =
		completedAll ||
		(index + 1 === total && sentences.every((s) => done.has(s.id)));

	return (
		<div className="mx-auto flex w-full max-w-[760px] flex-col gap-8">
			<header className="flex flex-col gap-4">
				<div className="flex items-center justify-between gap-4">
					<p className="truncate text-[14px] leading-5 text-subtle">
						{passage.title}
					</p>
					<div className="flex shrink-0 items-center gap-1">
						<Button
							variant="ghost"
							size="sm"
							className="text-subtle"
							onClick={() => setConfirmingReset(true)}
						>
							<RotateCcw strokeWidth={1.5} />
							{t.quiz.startOver}
						</Button>
						<Button asChild variant="ghost" size="sm" className="text-subtle">
							<Link {...passageLink}>
								<X strokeWidth={1.5} />
								{t.quiz.end}
							</Link>
						</Button>
					</div>
				</div>
				<div className="flex items-center gap-3">
					<div
						className="h-1 flex-1 overflow-hidden rounded-full bg-muted"
						role="progressbar"
						aria-label={t.quiz.progressLabel}
						aria-valuemin={0}
						aria-valuemax={total}
						aria-valuenow={done.size}
					>
						<div
							className="h-full origin-left rounded-full bg-foreground transition-transform duration-500 ease-out"
							style={{ transform: `scaleX(${done.size / total})` }}
						/>
					</div>
					<span className="flex items-center gap-1.5 text-[13px] leading-5 text-muted-foreground tabular-nums">
						{done.has(sentence.id) && (
							<Check className="size-4 text-positive" strokeWidth={1.5} />
						)}
						{t.quiz.position(index + 1, total)}
					</span>
				</div>
			</header>

			<section
				key={`${sentence.id}:${attempt}`}
				className="flex animate-rise flex-col gap-6"
			>
				<div className="flex flex-col gap-1">
					<p className="text-[13px] leading-5 text-muted-foreground">
						{previous ? t.quiz.cueAfter : t.quiz.cueOpening}
					</p>
					<p
						lang={previous ? "en" : undefined}
						className="font-serif text-[18px] leading-7 break-keep text-subtle"
					>
						{previous?.text ?? t.quiz.openingText(passage.title)}
					</p>
				</div>

				<div className="flex flex-col gap-3">
					<p className="text-[13px] leading-5 text-muted-foreground">
						{isSettled ? t.quiz.theSentence : t.quiz.rebuild}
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
							<p
								lang="en"
								className="font-serif text-[24px] leading-9 text-foreground"
							>
								{sentence.text}
							</p>
						</div>
					) : (
						<div className="ruled flex min-h-[112px] flex-wrap content-start gap-x-2 gap-y-3 rounded-2xl border bg-card px-4 pt-[6px] pb-3">
							{placed.map((tile, slot) => (
								<button
									// A tile sits in at most one slot, so its index identifies it.
									key={tile}
									type="button"
									lang="en"
									data-tile
									onClick={() => unplace(slot)}
									aria-label={t.quiz.removePiece(tiles[tile])}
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
									{t.quiz.placeholder}
								</p>
							)}
						</div>
					)}

					<p
						className={cn(
							"flex min-h-5 items-center gap-2 text-[14px] leading-5",
							phase === "wrong" ? "text-destructive" : "text-subtle",
						)}
						aria-live="polite"
					>
						{phase === "wrong" && t.quiz.wrong(wrongSlots.size)}
						{phase === "correct" && (
							<>
								<Check className="size-4 text-positive" strokeWidth={1.5} />
								{t.quiz.correct}
							</>
						)}
						{phase === "revealed" && t.quiz.revealed}
					</p>
				</div>

				{!isSettled && (
					<div lang="en" className="flex flex-wrap gap-x-2 gap-y-3">
						{bankOrder.map((tile) => {
							const isUsed = placed.includes(tile);
							return (
								<button
									key={tile}
									type="button"
									data-tile
									// Not the `disabled` attribute: a disabled button that still has focus
									// would swallow the keyboard shortcuts.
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
			</section>

			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div className="flex flex-wrap items-center gap-1">
					{canSpeak() && (
						<Button
							variant="ghost"
							size="lg"
							className="text-subtle"
							onClick={() => speak(sentence.text)}
						>
							<Volume2 strokeWidth={1.5} />
							{t.quiz.listen}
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
							{t.quiz.showAnswer}
						</Button>
					)}
					<Button
						variant="ghost"
						size="lg"
						className="text-subtle"
						onClick={redo}
					>
						<RotateCcw strokeWidth={1.5} />
						{t.quiz.redo}
					</Button>
				</div>

				<fieldset className="flex items-center gap-2">
					<legend className="sr-only">{t.quiz.pieces}</legend>
					<span
						aria-hidden="true"
						className="text-[13px] leading-5 text-muted-foreground"
					>
						{t.quiz.pieces}
					</span>
					<div className="flex rounded-lg bg-muted p-0.5">
						{(["words", "phrases"] as const).map((size) => (
							<button
								key={size}
								type="button"
								aria-pressed={tileSize === size}
								onClick={() => changeTileSize(size)}
								className="h-7 cursor-pointer rounded-md px-2.5 text-[13px] text-subtle transition-colors duration-150 hover:text-foreground focus-visible:outline-2 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-slip"
							>
								{t.quiz[size]}
							</button>
						))}
					</div>
				</fieldset>
			</div>

			<footer className="flex items-center justify-between gap-3 border-t pt-4">
				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						size="lg"
						className="px-3"
						disabled={index === 0}
						onClick={() => goTo(index - 1)}
					>
						<ArrowLeft strokeWidth={1.5} />
						{t.quiz.previous}
					</Button>
					<Button
						variant="outline"
						size="lg"
						className="px-3"
						disabled={index + 1 === total}
						onClick={() => goTo(index + 1)}
					>
						{t.quiz.next}
						<ArrowRight strokeWidth={1.5} />
					</Button>
				</div>
				{isSettled ? (
					<Button
						// Remount so focus lands here once the sentence is settled.
						key="advance"
						size="lg"
						className="px-4"
						onClick={advance}
						autoFocus
					>
						{isLastStep ? t.quiz.finish : t.quiz.next}
						<CornerDownLeft strokeWidth={1.5} />
					</Button>
				) : (
					<Button
						key="check"
						size="lg"
						className="px-4"
						disabled={!isComplete || phase === "wrong"}
						onClick={check}
					>
						{t.quiz.check}
						<CornerDownLeft strokeWidth={1.5} />
					</Button>
				)}
			</footer>

			{resetDialog}
		</div>
	);
}
