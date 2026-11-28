import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { getPairPractice } from "@/functions/vocabulary";
import { useI18n } from "@/lib/i18n/context";
import { shuffledOrder } from "@/lib/text";
import type { PairWord } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/pairs")({
	// Rounds are drawn at random, so the exercise renders in the browser only.
	ssr: "data-only",
	loader: () => getPairPractice(),
	gcTime: 0,
	component: PairsPage,
});

const MIN_WORDS = 4;
/** A round holds three to five pairs: enough to choose between, few enough to scan. */
const MAX_ROUND_SIZE = 5;
const MAX_ROUNDS = 5;

interface Pair {
	word: string;
	partner: string;
	/** Where the partner goes relative to the word. */
	side: "before" | "after";
}

function shuffle<T>(items: T[]): T[] {
	return shuffledOrder(items.length).map((index) => items[index]);
}

function phraseOf(pair: Pair): string {
	return pair.side === "before"
		? `${pair.partner} ${pair.word}`
		: `${pair.word} ${pair.partner}`;
}

/**
 * Draws rounds of saved words with one partner each. Within a round a partner is only used when
 * it is not a known partner of any other word in that round, so every tile has one right place.
 */
function buildRounds(words: PairWord[]): Pair[][] {
	const pool = shuffle(words).slice(0, MAX_ROUND_SIZE * MAX_ROUNDS);
	// Spread the words evenly so no round is left with a pair or two.
	const roundCount = Math.ceil(pool.length / MAX_ROUND_SIZE);
	const roundSize = Math.ceil(pool.length / roundCount);
	const rounds: Pair[][] = [];

	for (let start = 0; start < pool.length; start += roundSize) {
		const group = pool.slice(start, start + roundSize);
		const groupWords = new Set(group.map((item) => item.word));
		const used = new Set<string>();
		const round: Pair[] = [];

		for (const item of group) {
			const others = new Set(
				group
					.filter((other) => other !== item)
					.flatMap((other) => [...other.pairs.before, ...other.pairs.after]),
			);
			const options = shuffle([
				...item.pairs.after.map((partner) => ({
					partner,
					side: "after" as const,
				})),
				...item.pairs.before.map((partner) => ({
					partner,
					side: "before" as const,
				})),
			]).filter(
				(option) =>
					!others.has(option.partner) &&
					!groupWords.has(option.partner) &&
					!used.has(option.partner),
			);
			const choice = options[0];
			if (!choice) continue;
			used.add(choice.partner);
			round.push({ word: item.word, ...choice });
		}
		// Two tiles are no exercise; such a leftover group is skipped.
		if (round.length >= 3) rounds.push(round);
	}
	return rounds;
}

function PairsPage() {
	const words = Route.useLoaderData();
	// A new game draws new rounds.
	const [game, setGame] = useState(0);

	if (words.length < MIN_WORDS) return <NotEnoughWords />;

	return (
		<PairGame
			key={game}
			words={words}
			onRestart={() => setGame((current) => current + 1)}
		/>
	);
}

function NotEnoughWords() {
	const { t } = useI18n();
	return (
		<div className="flex max-w-[640px] flex-col gap-6">
			<BackLink />
			<PageHeader title={t.pairs.title} description={t.pairs.emptyTitle} />
			<p className="text-[15px] leading-[22px] break-keep text-subtle">
				{t.pairs.emptyBody(MIN_WORDS)}
			</p>
		</div>
	);
}

function BackLink() {
	const { t } = useI18n();
	return (
		<Link
			to="/vocabulary"
			className="-ml-1 flex h-7 w-fit items-center gap-1.5 rounded-md px-1 text-[14px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
		>
			<ArrowLeft className="size-4" strokeWidth={1.5} />
			{t.vocabulary.title}
		</Link>
	);
}

function PairGame({
	words,
	onRestart,
}: {
	words: PairWord[];
	onRestart: () => void;
}) {
	const { t } = useI18n();
	const rounds = useMemo(() => buildRounds(words), [words]);
	const [roundIndex, setRoundIndex] = useState(0);
	const [matched, setMatched] = useState<string[]>([]);
	const [selectedWord, setSelectedWord] = useState<string | null>(null);
	const [selectedPartner, setSelectedPartner] = useState<string | null>(null);
	const [wrongPartner, setWrongPartner] = useState<string | null>(null);

	const round = rounds[roundIndex];
	// The partner column is shuffled once per round.
	const partnerOrder = useMemo(() => (round ? shuffle(round) : []), [round]);

	const totalPairs = rounds.reduce((sum, item) => sum + item.length, 0);

	// The saved words share too many partners to draw even one round from them.
	if (rounds.length === 0) return <NotEnoughWords />;

	if (!round) {
		return (
			<div className="mx-auto flex w-full max-w-[760px] animate-rise flex-col gap-8">
				<header className="flex flex-col gap-1">
					<h1 className="flex items-center gap-3 text-[28px] leading-8 font-medium">
						<Check className="size-6 text-positive" strokeWidth={1.5} />
						{t.pairs.doneTitle}
					</h1>
					<p className="text-[15px] leading-[22px] text-subtle">
						{t.pairs.doneBody(totalPairs)}
					</p>
				</header>
				<ul lang="en" className="flex flex-col">
					{rounds.flat().map((pair) => (
						<li
							key={pair.word}
							className="border-t py-3 font-serif text-[19px] leading-7 last:border-b"
						>
							{phraseOf(pair)}
						</li>
					))}
				</ul>
				<footer className="flex flex-wrap items-center gap-2">
					<Button size="lg" className="px-4" onClick={onRestart}>
						{t.pairs.again}
					</Button>
					<Button asChild size="lg" variant="outline" className="px-4">
						<Link to="/vocabulary">{t.pairs.backToVocabulary}</Link>
					</Button>
				</footer>
			</div>
		);
	}

	const isRoundDone = matched.length === round.length;

	/** Checks a word and partner once both are chosen, in whichever order they were tapped. */
	const tryMatch = (word: string | null, partner: string | null) => {
		setWrongPartner(null);
		if (!word || !partner) {
			setSelectedWord(word);
			setSelectedPartner(partner);
			return;
		}
		const pair = round.find((item) => item.word === word);
		if (pair?.partner === partner) {
			setMatched((current) => [...current, word]);
		} else {
			setWrongPartner(partner);
		}
		setSelectedWord(null);
		setSelectedPartner(null);
	};

	const nextRound = () => {
		setRoundIndex((current) => current + 1);
		setMatched([]);
		setSelectedWord(null);
		setSelectedPartner(null);
		setWrongPartner(null);
	};

	return (
		<div className="mx-auto flex w-full max-w-[760px] flex-col gap-8">
			<header className="flex flex-col gap-4">
				<BackLink />
				<div className="flex flex-wrap items-end justify-between gap-4">
					<div className="flex flex-col gap-1">
						<h1 className="text-[28px] leading-8 font-medium">
							{t.pairs.title}
						</h1>
						<p className="text-[14px] leading-5 break-keep text-subtle">
							{t.pairs.instruction}
						</p>
					</div>
					<span className="text-[13px] leading-5 text-muted-foreground tabular-nums">
						{t.pairs.round(roundIndex + 1, rounds.length)}
					</span>
				</div>
			</header>

			<section
				key={roundIndex}
				className="grid animate-rise grid-cols-2 gap-x-6 gap-y-3 sm:gap-x-12"
			>
				<h2 className="text-[13px] leading-5 text-muted-foreground">
					{t.pairs.yourWords}
				</h2>
				<h2 className="text-[13px] leading-5 text-muted-foreground">
					{t.pairs.partners}
				</h2>

				<ul lang="en" className="flex flex-col gap-3">
					{round.map((pair) => {
						const isMatched = matched.includes(pair.word);
						return (
							<li key={pair.word}>
								<button
									type="button"
									disabled={isMatched}
									aria-pressed={selectedWord === pair.word}
									onClick={() =>
										tryMatch(
											selectedWord === pair.word ? null : pair.word,
											selectedPartner,
										)
									}
									className={cn(
										"slip w-full cursor-pointer justify-start focus-visible:outline-2 focus-visible:outline-offset-2",
										selectedWord === pair.word &&
											"border-foreground/40 bg-muted",
										isMatched &&
											"cursor-default border-positive/25 bg-positive-soft shadow-none hover:bg-positive-soft",
									)}
								>
									{pair.word}
								</button>
							</li>
						);
					})}
				</ul>

				<ul lang="en" className="flex flex-col gap-3">
					{partnerOrder.map((pair) => {
						const isMatched = matched.includes(pair.word);
						return (
							<li key={pair.partner}>
								<button
									type="button"
									disabled={isMatched}
									aria-pressed={selectedPartner === pair.partner}
									onClick={() =>
										tryMatch(
											selectedWord,
											selectedPartner === pair.partner ? null : pair.partner,
										)
									}
									className={cn(
										"slip w-full cursor-pointer justify-start focus-visible:outline-2 focus-visible:outline-offset-2",
										selectedPartner === pair.partner &&
											"border-foreground/40 bg-muted",
										wrongPartner === pair.partner &&
											"border-destructive/40 bg-destructive-soft hover:bg-destructive-soft",
										isMatched &&
											"cursor-default border-positive/25 bg-positive-soft shadow-none hover:bg-positive-soft",
									)}
								>
									{/* The blank shows on which side of the partner the word belongs. */}
									{pair.side === "before"
										? `${pair.partner} …`
										: `… ${pair.partner}`}
								</button>
							</li>
						);
					})}
				</ul>
			</section>

			<p
				className="min-h-5 text-[14px] leading-5 text-destructive"
				aria-live="polite"
			>
				{wrongPartner && t.pairs.wrong}
			</p>

			{matched.length > 0 && (
				<section className="flex flex-col gap-2 border-t pt-4">
					<h2 className="text-[13px] leading-5 text-muted-foreground">
						{t.pairs.matched}
					</h2>
					<ul lang="en" className="flex flex-wrap gap-x-6 gap-y-1">
						{round
							.filter((pair) => matched.includes(pair.word))
							.map((pair) => (
								<li
									key={pair.word}
									className="font-serif text-[19px] leading-7 text-foreground"
								>
									{phraseOf(pair)}
								</li>
							))}
					</ul>
				</section>
			)}

			{isRoundDone && (
				<footer className="flex justify-end border-t pt-4">
					<Button size="lg" className="px-4" onClick={nextRound} autoFocus>
						{roundIndex + 1 === rounds.length
							? t.pairs.finish
							: t.pairs.nextRound}
					</Button>
				</footer>
			)}
		</div>
	);
}
