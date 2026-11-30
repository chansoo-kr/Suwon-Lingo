import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	MAX_CONTENT_LENGTH,
	MAX_SENTENCE_LENGTH,
	MAX_SENTENCES,
	MAX_TITLE_LENGTH,
	type SentenceDraft,
	splitIntoSentences,
} from "@/lib/text";
import type { PassageDetail, PassageSource, PassageSummary } from "@/lib/types";
import { authMiddleware } from "@/server/auth-middleware";

const idInput = z.object({ id: z.uuid() });

/** Every passage of the signed-in user with its practice progress, newest first. */
export const listPassages = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(async ({ context }): Promise<PassageSummary[]> => {
		const { data, error } = await context.supabase
			.from("passage_overview")
			.select("id, title, excerpt, created_at, sentence_count, completed_count")
			.order("created_at", { ascending: false });
		if (error) throw new Error("Could not load your passages");

		return (data ?? []).map((row) => ({
			id: row.id,
			title: row.title,
			excerpt: row.excerpt,
			createdAt: row.created_at,
			sentenceCount: row.sentence_count,
			completedCount: row.completed_count,
		}));
	});

/** One passage with its sentences and the word forms the learner has saved. */
export const getPassage = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((data: unknown) => idInput.parse(data))
	.handler(async ({ context, data }): Promise<PassageDetail> => {
		const { supabase } = context;
		const [passage, sentences, vocabulary] = await Promise.all([
			supabase
				.from("passages")
				.select("id, title, created_at, share_token")
				.eq("id", data.id)
				.maybeSingle(),
			supabase
				.from("sentences")
				.select("id, paragraph, position, text, completed_at")
				.eq("passage_id", data.id)
				.order("position"),
			supabase.from("vocabulary").select("forms"),
		]);
		if (passage.error || sentences.error || vocabulary.error) {
			throw new Error("Could not load this passage");
		}
		// Row level security hides other users' passages, so "not yours" is "not found".
		if (!passage.data) throw notFound();

		return {
			id: passage.data.id,
			title: passage.data.title,
			createdAt: passage.data.created_at,
			sentences: (sentences.data ?? []).map((row) => ({
				id: row.id,
				paragraph: row.paragraph,
				position: row.position,
				text: row.text,
				completed: row.completed_at !== null,
			})),
			savedForms: (vocabulary.data ?? []).flatMap((row) => row.forms ?? []),
			shareToken: passage.data.share_token,
		};
	});

/** The title and text of a passage as they were entered, for the edit form. */
export const getPassageSource = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator((data: unknown) => idInput.parse(data))
	.handler(async ({ context, data }): Promise<PassageSource> => {
		const { data: passage, error } = await context.supabase
			.from("passages")
			.select("id, title, content, share_token")
			.eq("id", data.id)
			.maybeSingle();
		if (error) throw new Error("Could not load this passage");
		// Row level security hides other users' passages, so "not yours" is "not found".
		if (!passage) throw notFound();

		return {
			id: passage.id,
			title: passage.title,
			content: passage.content,
			shared: passage.share_token !== null,
		};
	});

const textInput = {
	title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
	content: z.string().trim().min(1).max(MAX_CONTENT_LENGTH),
};
const createInput = z.object(textInput);
const updateInput = z.object({ id: z.uuid(), ...textInput });

/** Splits a passage's text into sentences and rejects what cannot be stored or practiced. */
function sentencesOf(content: string): SentenceDraft[] {
	const sentences = splitIntoSentences(content);
	if (sentences.length === 0) {
		throw new Error("The passage has no sentences");
	}
	if (sentences.length > MAX_SENTENCES) {
		throw new Error(
			`A passage can hold up to ${MAX_SENTENCES} sentences. Split it into parts.`,
		);
	}
	if (
		sentences.some((sentence) => sentence.text.length > MAX_SENTENCE_LENGTH)
	) {
		throw new Error("One of the sentences is too long to practice");
	}
	return sentences;
}

/** Splits a new passage into sentences and stores both in one transaction. */
export const createPassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => createInput.parse(data))
	.handler(async ({ context, data }) => {
		const sentences = sentencesOf(data.content);

		const { data: id, error } = await context.supabase.rpc("create_passage", {
			p_title: data.title,
			p_content: data.content,
			p_sentences: sentences,
		});
		if (error || !id) throw new Error("Could not save the passage");
		return { id: id as string };
	});

/**
 * Replaces a passage's title and text and splits the text again. Sentences whose text did not
 * change keep their progress; the database function decides that in the same transaction.
 */
export const updatePassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => updateInput.parse(data))
	.handler(async ({ context, data }) => {
		const sentences = sentencesOf(data.content);

		// Row level security limits this to the caller's own passages.
		const { error } = await context.supabase.rpc("update_passage", {
			p_passage_id: data.id,
			p_title: data.title,
			p_content: data.content,
			p_sentences: sentences,
		});
		if (error) throw new Error("Could not save the changes");
		return { ok: true };
	});

export const deletePassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => idInput.parse(data))
	.handler(async ({ context, data }) => {
		const { error } = await context.supabase
			.from("passages")
			.delete()
			.eq("id", data.id);
		if (error) throw new Error("Could not delete the passage");
		return { ok: true };
	});
