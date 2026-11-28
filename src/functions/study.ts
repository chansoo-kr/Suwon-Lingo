import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PracticeData } from "@/lib/types";
import { authMiddleware } from "@/server/auth-middleware";

const passageInput = z.object({ passageId: z.uuid() });

/** Every sentence of a passage in reading order, with whether it has been rebuilt yet. */
export const getPractice = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((data: unknown) => passageInput.parse(data))
	.handler(async ({ context, data }): Promise<PracticeData> => {
		const { supabase } = context;
		const [passage, sentences] = await Promise.all([
			supabase
				.from("passages")
				.select("id, title")
				.eq("id", data.passageId)
				.maybeSingle(),
			supabase
				.from("sentences")
				.select("id, position, text, completed_at")
				.eq("passage_id", data.passageId)
				.order("position"),
		]);
		if (passage.error || sentences.error) {
			throw new Error("Could not load the practice");
		}
		// Row level security hides other users' passages, so "not yours" is "not found".
		if (!passage.data) throw notFound();

		return {
			passage: passage.data,
			sentences: sentences.data.map((row) => ({
				id: row.id,
				position: row.position,
				text: row.text,
				completed: row.completed_at !== null,
			})),
		};
	});

/** Marks a sentence as rebuilt. */
export const completeSentence = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => z.object({ sentenceId: z.uuid() }).parse(data))
	.handler(async ({ context, data }) => {
		// Row level security limits the update to the caller's own sentences.
		const { data: rows, error } = await context.supabase
			.from("sentences")
			.update({ completed_at: new Date().toISOString() })
			.eq("id", data.sentenceId)
			.select("id");
		if (error || rows.length === 0)
			throw new Error("Could not save your progress");
		return { ok: true };
	});

/** Starts a passage over: every sentence counts as not rebuilt again. */
export const resetPassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => passageInput.parse(data))
	.handler(async ({ context, data }) => {
		const { error } = await context.supabase
			.from("sentences")
			.update({ completed_at: null })
			.eq("passage_id", data.passageId);
		if (error) throw new Error("Could not start the passage over");
		return { ok: true };
	});
