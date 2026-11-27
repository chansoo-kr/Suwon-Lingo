import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LOOKUP_WORD_PATTERN, normalizeWord } from "@/lib/text";
import type { DictionaryEntry, VocabularyWord, WordLookup } from "@/lib/types";
import { authMiddleware } from "@/server/auth-middleware";
import { lookupDictionary } from "@/server/dictionary.server";

const lookupInput = z.object({
	word: z.string().min(1).max(60),
	/** The sentence the word was clicked in. When present, the word is saved with this context. */
	sentenceId: z.uuid().optional(),
});

/**
 * Looks up a word. A word clicked inside a passage is saved to the learner's vocabulary together
 * with the sentence it came from; a word opened from a synonym list is only shown.
 */
export const lookupWord = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => lookupInput.parse(data))
	.handler(async ({ context, data }): Promise<WordLookup> => {
		const { supabase } = context;
		const form = normalizeWord(data.word);
		if (!LOOKUP_WORD_PATTERN.test(form)) return { found: false };

		// Already saved: answer from the learner's own vocabulary, no external request.
		const saved = await supabase
			.from("vocabulary")
			.select("id, entry")
			// `form` only holds letters, apostrophes and hyphens (checked above), so it is safe
			// inside the filter expression.
			.or(`word.eq.${form},forms.cs.{${form}}`)
			.limit(1)
			.maybeSingle();
		if (saved.data) {
			return {
				found: true,
				entry: saved.data.entry as DictionaryEntry,
				savedId: saved.data.id,
			};
		}

		const entry = await lookupDictionary(form);
		if (!entry) return { found: false };
		if (!data.sentenceId) return { found: true, entry, savedId: null };

		// Take the context from the database, not from the client. Row level security makes sure
		// the sentence belongs to the caller.
		const sentence = await supabase
			.from("sentences")
			.select("text, passage_id")
			.eq("id", data.sentenceId)
			.maybeSingle();

		const { data: row, error } = await supabase.rpc("save_word", {
			p_word: entry.word,
			p_form: form,
			p_entry: entry,
			p_context: sentence.data?.text ?? null,
			p_passage_id: sentence.data?.passage_id ?? null,
		});
		if (error || !row) {
			// The lookup still succeeded; the card simply shows the word as not saved.
			return { found: true, entry, savedId: null };
		}
		return {
			found: true,
			entry: row.entry as DictionaryEntry,
			savedId: row.id as string,
		};
	});

const saveInput = z.object({ word: z.string().min(1).max(60) });

/** Saves a word that was opened without a passage context, such as a synonym. */
export const saveWord = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => saveInput.parse(data))
	.handler(async ({ context, data }) => {
		const form = normalizeWord(data.word);
		if (!LOOKUP_WORD_PATTERN.test(form)) throw new Error("Not a word");
		const entry = await lookupDictionary(form);
		if (!entry) throw new Error("This word is not in the dictionary");

		const { data: row, error } = await context.supabase.rpc("save_word", {
			p_word: entry.word,
			p_form: form,
			p_entry: entry,
		});
		if (error || !row) throw new Error("Could not save the word");
		return { savedId: row.id as string };
	});

export const removeWord = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => z.object({ id: z.uuid() }).parse(data))
	.handler(async ({ context, data }) => {
		const { error } = await context.supabase
			.from("vocabulary")
			.delete()
			.eq("id", data.id);
		if (error) throw new Error("Could not remove the word");
		return { ok: true };
	});

/** Every word the learner has saved, newest first. */
export const listVocabulary = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(async ({ context }): Promise<VocabularyWord[]> => {
		const { data, error } = await context.supabase
			.from("vocabulary")
			.select(
				"id, word, forms, entry, context, passage_id, created_at, passages(title)",
			)
			.order("created_at", { ascending: false })
			.limit(1000);
		if (error) throw new Error("Could not load your vocabulary");

		return (data ?? []).map((row) => {
			const passage = row.passages as unknown as { title: string } | null;
			return {
				id: row.id,
				word: row.word,
				forms: row.forms ?? [],
				entry: row.entry as DictionaryEntry,
				context: row.context,
				passageId: row.passage_id,
				passageTitle: passage?.title ?? null,
				createdAt: row.created_at,
			};
		});
	});
