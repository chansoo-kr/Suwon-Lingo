import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { QuizItem, ReviewResult } from "@/lib/types";
import { authMiddleware } from "@/server/auth-middleware";
import type { SupabaseServerClient } from "@/server/supabase.server";

/** Sentences per session: short enough to finish in one sitting. */
const PRACTICE_SESSION_SIZE = 10;
const REVIEW_SESSION_SIZE = 15;

interface SentenceRow {
	id: string;
	passage_id: string;
	position: number;
	text: string;
	box: number;
	reviews: number;
	due_at: string;
}

const SENTENCE_COLUMNS = "id, passage_id, position, text, box, reviews, due_at";

/** Attaches the passage title and the preceding sentence (the cue) to each quiz sentence. */
async function toQuizItems(
	supabase: SupabaseServerClient,
	rows: SentenceRow[],
): Promise<QuizItem[]> {
	if (rows.length === 0) return [];
	const passageIds = [...new Set(rows.map((row) => row.passage_id))];

	const [passages, neighbours] = await Promise.all([
		supabase.from("passages").select("id, title").in("id", passageIds),
		supabase
			.from("sentences")
			.select("passage_id, position, text")
			.in("passage_id", passageIds)
			.in("position", [
				...new Set(rows.map((row) => row.position - 1).filter((p) => p >= 0)),
			]),
	]);
	if (passages.error || neighbours.error) {
		throw new Error("Could not prepare the practice session");
	}

	const titles = new Map(passages.data.map((row) => [row.id, row.title]));
	const previous = new Map(
		neighbours.data.map((row) => [
			`${row.passage_id}:${row.position}`,
			row.text,
		]),
	);

	return rows.map((row) => ({
		sentenceId: row.id,
		text: row.text,
		box: row.box,
		passageId: row.passage_id,
		passageTitle: titles.get(row.passage_id) ?? "",
		position: row.position,
		previousText: previous.get(`${row.passage_id}:${row.position - 1}`) ?? null,
	}));
}

const passageInput = z.object({ passageId: z.uuid() });

/**
 * Practice for one passage, in reading order. New and due sentences come first; when everything
 * is already scheduled for later, the sentences closest to their review date are offered as
 * extra practice.
 */
export const getPracticeSession = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((data: unknown) => passageInput.parse(data))
	.handler(async ({ context, data }) => {
		const { supabase } = context;
		const [passage, sentences] = await Promise.all([
			supabase
				.from("passages")
				.select("id, title")
				.eq("id", data.passageId)
				.maybeSingle(),
			supabase
				.from("sentences")
				.select(SENTENCE_COLUMNS)
				.eq("passage_id", data.passageId)
				.order("position"),
		]);
		if (passage.error || sentences.error) {
			throw new Error("Could not load the practice session");
		}
		if (!passage.data) throw notFound();

		const all = sentences.data as SentenceRow[];
		const now = Date.now();
		const waiting = all.filter(
			(row) => row.reviews === 0 || new Date(row.due_at).getTime() <= now,
		);
		const isExtraPractice = waiting.length === 0;
		const chosen = isExtraPractice
			? [...all]
					.sort((a, b) => a.due_at.localeCompare(b.due_at))
					.slice(0, PRACTICE_SESSION_SIZE)
					.sort((a, b) => a.position - b.position)
			: waiting.slice(0, PRACTICE_SESSION_SIZE);

		return {
			passage: passage.data,
			items: await toQuizItems(supabase, chosen),
			/** Sentences still waiting after this session. */
			remaining: Math.max(waiting.length - chosen.length, 0),
			isExtraPractice,
		};
	});

/** Sentences from every passage whose review date has arrived, most overdue first. */
export const getReviewSession = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(async ({ context }) => {
		const { supabase } = context;
		const nowIso = new Date().toISOString();
		const [due, upcoming] = await Promise.all([
			supabase
				.from("sentences")
				.select(SENTENCE_COLUMNS, { count: "exact" })
				.gt("reviews", 0)
				.lte("due_at", nowIso)
				.order("due_at")
				.limit(REVIEW_SESSION_SIZE),
			supabase
				.from("sentences")
				.select("due_at")
				.gt("reviews", 0)
				.gt("due_at", nowIso)
				.order("due_at")
				.limit(1),
		]);
		if (due.error || upcoming.error) {
			throw new Error("Could not load your reviews");
		}

		const items = await toQuizItems(supabase, due.data as SentenceRow[]);
		return {
			items,
			remaining: Math.max((due.count ?? items.length) - items.length, 0),
			nextDueAt: upcoming.data[0]?.due_at ?? null,
		};
	});

/** Number of sentences due for review right now, shown in the navigation. */
export const getDueCount = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(async ({ context }) => {
		const { count, error } = await context.supabase
			.from("sentences")
			.select("id", { count: "exact", head: true })
			.gt("reviews", 0)
			.lte("due_at", new Date().toISOString());
		if (error) return 0;
		return count ?? 0;
	});

const reviewInput = z.object({
	sentenceId: z.uuid(),
	outcome: z.enum(["clean", "assisted", "failed"]),
});

/** Records a quiz result; the database moves the sentence between review boxes. */
export const recordReview = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => reviewInput.parse(data))
	.handler(async ({ context, data }): Promise<ReviewResult> => {
		const { data: row, error } = await context.supabase.rpc("record_review", {
			p_sentence_id: data.sentenceId,
			p_outcome: data.outcome,
		});
		if (error || !row) throw new Error("Could not save your result");
		return { box: row.box as number, dueAt: row.due_at as string };
	});
