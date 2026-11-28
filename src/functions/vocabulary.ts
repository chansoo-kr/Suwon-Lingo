import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LOOKUP_WORD_PATTERN, normalizeWord } from "@/lib/text";
import type {
	DictionaryEntry,
	PairWord,
	VocabularyWord,
	WordLookup,
	WordRelationsResult,
} from "@/lib/types";
import { authMiddleware } from "@/server/auth-middleware";
import { lookupDictionary } from "@/server/dictionary.server";
import {
	fetchWordPairs,
	lookupRelations,
	type WordRelations,
} from "@/server/word-relations.server";

/** Adds whichever relations were found to an entry, leaving the rest of it untouched. */
function withRelations(
	entry: DictionaryEntry,
	relations: WordRelations,
): DictionaryEntry {
	return {
		...entry,
		...(relations.family ? { family: relations.family } : {}),
		...(relations.pairs ? { pairs: relations.pairs } : {}),
	};
}

function primaryPartOfSpeech(entry: DictionaryEntry): string {
	return entry.parts[0]?.partOfSpeech ?? "";
}

const lookupInput = z.object({ word: z.string().min(1).max(60) });

/**
 * Looks up a word and reports whether it is already in the learner's vocabulary. Looking a word
 * up never saves it: the learner decides that with `saveWord`.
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
		return { found: true, entry, savedId: null };
	});

const saveInput = z.object({
	word: z.string().min(1).max(60),
	/** The sentence the word was tapped in, stored with the word as its context. */
	sentenceId: z.uuid().optional(),
});

/** Adds a word to the learner's vocabulary, which also marks it in their passages. */
export const saveWord = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => saveInput.parse(data))
	.handler(async ({ context, data }) => {
		const form = normalizeWord(data.word);
		if (!LOOKUP_WORD_PATTERN.test(form)) throw new Error("Not a word");
		const entry = await lookupDictionary(form);
		if (!entry) throw new Error("This word is not in the dictionary");

		// Take the context from the database, not from the client. Row level security makes sure
		// the sentence belongs to the caller.
		const sentence = data.sentenceId
			? await context.supabase
					.from("sentences")
					.select("text, passage_id")
					.eq("id", data.sentenceId)
					.maybeSingle()
			: null;

		// The card has usually loaded the word family and partners already, so this is a cache hit.
		const relations = await lookupRelations(
			entry.word,
			primaryPartOfSpeech(entry),
		);

		const { data: row, error } = await context.supabase.rpc("save_word", {
			p_word: entry.word,
			p_form: form,
			p_entry: withRelations(entry, relations),
			p_context: sentence?.data?.text ?? null,
			p_passage_id: sentence?.data?.passage_id ?? null,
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

/**
 * Word family and common partners of a headword, for its card. They come from slower sources
 * than the definitions, so the card asks for them separately. For a saved word they are read
 * from the vocabulary, and stored there once fetched.
 */
export const getWordRelations = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => lookupInput.parse(data))
	.handler(async ({ context, data }): Promise<WordRelationsResult> => {
		const { supabase } = context;
		const word = normalizeWord(data.word);
		if (!LOOKUP_WORD_PATTERN.test(word)) return { family: null, pairs: null };

		const saved = await supabase
			.from("vocabulary")
			.select("id, entry")
			.eq("word", word)
			.maybeSingle();
		const savedEntry = (saved.data?.entry ?? null) as DictionaryEntry | null;
		if (savedEntry?.family && savedEntry.pairs) {
			return { family: savedEntry.family, pairs: savedEntry.pairs };
		}

		const entry = savedEntry ?? (await lookupDictionary(word));
		if (!entry) return { family: null, pairs: null };
		const relations = await lookupRelations(
			entry.word,
			primaryPartOfSpeech(entry),
		);

		if (saved.data && savedEntry && (relations.family || relations.pairs)) {
			// Best effort: the card still shows the result if storing it fails.
			await supabase
				.from("vocabulary")
				.update({ entry: withRelations(savedEntry, relations) })
				.eq("id", saved.data.id);
		}
		return {
			family: relations.family ?? savedEntry?.family ?? null,
			pairs: relations.pairs ?? savedEntry?.pairs ?? null,
		};
	});

/** How many words saved before partners existed get completed per visit to the exercise. */
const MAX_PAIR_BACKFILL = 12;

/**
 * Saved words that have common partners, for the pair matching exercise. Words saved before
 * partners were recorded are completed here, a few per visit.
 */
export const getPairPractice = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.handler(async ({ context }): Promise<PairWord[]> => {
		const { supabase } = context;
		const { data, error } = await supabase
			.from("vocabulary")
			.select("id, word, entry")
			.order("created_at", { ascending: false })
			.limit(300);
		if (error) throw new Error("Could not load your vocabulary");

		const rows = (data ?? []).map((row) => ({
			id: row.id as string,
			word: row.word as string,
			entry: row.entry as DictionaryEntry,
		}));

		await Promise.all(
			rows
				.filter((row) => !row.entry.pairs)
				.slice(0, MAX_PAIR_BACKFILL)
				.map(async (row) => {
					try {
						const pairs = await fetchWordPairs(
							row.word,
							primaryPartOfSpeech(row.entry),
						);
						row.entry = { ...row.entry, pairs };
						await supabase
							.from("vocabulary")
							.update({ entry: row.entry })
							.eq("id", row.id);
					} catch {
						// Left for the next visit.
					}
				}),
		);

		return rows.flatMap((row) => {
			const pairs = row.entry.pairs;
			return pairs && pairs.before.length + pairs.after.length > 0
				? [{ word: row.word, pairs }]
				: [];
		});
	});
