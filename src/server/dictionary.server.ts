import type {
	DictionaryEntry,
	DictionaryPart,
	DictionarySense,
} from "@/lib/types";

/**
 * Word data from two free, key-less sources, both built on Wiktionary:
 *   - freedictionaryapi.com: definitions, pronunciation, synonyms, antonyms, Korean translations
 *   - en.wiktionary.org: the etymology section, which the dictionary API does not return
 * Only the looked-up word is sent to these services.
 */

const DICTIONARY_API = "https://freedictionaryapi.com/api/v1/entries/en/";
const WIKTIONARY_API = "https://en.wiktionary.org/w/api.php";
const USER_AGENT = "passage-reader/0.1 (dictionary lookup)";
const REQUEST_TIMEOUT_MS = 8_000;

const MAX_PARTS = 4;
const MAX_SENSES_PER_PART = 3;
const MAX_RELATED_WORDS = 8;
const MAX_ETYMOLOGY_LENGTH = 520;
const MAX_EXAMPLE_LENGTH = 140;

interface RawSense {
	definition?: string;
	tags?: string[];
	examples?: string[];
	synonyms?: string[];
	antonyms?: string[];
	translations?: { language?: { code?: string }; word?: string }[];
}

interface RawEntry {
	partOfSpeech?: string;
	pronunciations?: { type?: string; text?: string; tags?: string[] }[];
	senses?: RawSense[];
	synonyms?: string[];
	antonyms?: string[];
}

/** Small in-process cache so repeated clicks do not hit the dictionary again. */
const cache = new Map<string, DictionaryEntry | null>();
const CACHE_LIMIT = 500;

function remember(key: string, value: DictionaryEntry | null) {
	if (cache.size >= CACHE_LIMIT) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(key, value);
}

async function fetchJson(url: string): Promise<unknown | null> {
	const response = await fetch(url, {
		headers: { accept: "application/json", "user-agent": USER_AGENT },
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (response.status === 404) return null;
	if (!response.ok) {
		throw new Error(`Dictionary request failed with status ${response.status}`);
	}
	return response.json();
}

async function fetchEntries(word: string): Promise<RawEntry[]> {
	const data = (await fetchJson(
		`${DICTIONARY_API}${encodeURIComponent(word)}?translations=true`,
	)) as { entries?: RawEntry[] } | null;
	return data?.entries ?? [];
}

function isFormOf(sense: RawSense): boolean {
	return (sense.tags ?? []).includes("form of");
}

/** "present participle and gerund of run" -> "run" */
function baseWordOf(definition: string): string | null {
	const match = definition.match(/\bof ([\p{L}][\p{L}'-]*)\s*(?:[:;,(.]|$)/u);
	return match ? match[1].toLowerCase() : null;
}

function unique(values: string[], exclude: string): string[] {
	const seen = new Set<string>([exclude.toLowerCase()]);
	const result: string[] = [];
	for (const value of values) {
		const cleaned = value.trim();
		const key = cleaned.toLowerCase();
		if (!cleaned || seen.has(key)) continue;
		seen.add(key);
		result.push(cleaned);
	}
	return result;
}

function pickIpa(entries: RawEntry[]): string | null {
	const all = entries
		.flatMap((entry) => entry.pronunciations ?? [])
		.filter((item) => item.type === "ipa" && item.text);
	const american = all.find((item) =>
		(item.tags ?? []).some((tag) => /\b(US|General American)\b/.test(tag)),
	);
	return (american ?? all[0])?.text ?? null;
}

function pickExample(sense: RawSense): string | null {
	const example = (sense.examples ?? []).find(
		(text) => text.length <= MAX_EXAMPLE_LENGTH && !/^\d{3,4}\b/.test(text),
	);
	return example ? example.replace(/\s+/g, " ").trim() : null;
}

function toSense(sense: RawSense): DictionarySense | null {
	const definition = sense.definition?.replace(/\s+/g, " ").trim();
	if (!definition) return null;
	const korean = unique(
		(sense.translations ?? [])
			.filter((item) => item.language?.code === "ko" && item.word)
			.map((item) => item.word as string),
		"",
	).slice(0, 3);
	return { definition, korean, example: pickExample(sense) };
}

function toParts(entries: RawEntry[]): DictionaryPart[] {
	const parts: DictionaryPart[] = [];
	for (const entry of entries) {
		const partOfSpeech = entry.partOfSpeech?.trim() || "word";
		const senses = (entry.senses ?? [])
			.filter((sense) => !isFormOf(sense))
			.map(toSense)
			.filter((sense): sense is DictionarySense => sense !== null);
		if (senses.length === 0) continue;

		// Words with several etymologies repeat a part of speech; show it once.
		const existing = parts.find((part) => part.partOfSpeech === partOfSpeech);
		if (existing) {
			existing.senses.push(...senses);
		} else {
			parts.push({ partOfSpeech, senses });
		}
	}
	return parts.slice(0, MAX_PARTS).map((part) => ({
		...part,
		senses: part.senses.slice(0, MAX_SENSES_PER_PART),
	}));
}

function collectRelated(
	entries: RawEntry[],
	key: "synonyms" | "antonyms",
	headword: string,
): string[] {
	const fromSenses = entries.flatMap((entry) =>
		(entry.senses ?? []).flatMap((sense) => sense[key] ?? []),
	);
	const fromEntries = entries.flatMap((entry) => entry[key] ?? []);
	return unique([...fromSenses, ...fromEntries], headword).slice(
		0,
		MAX_RELATED_WORDS,
	);
}

/** Cuts at the last sentence end that fits, so the text never stops mid-sentence when possible. */
function clip(text: string, limit: number): string {
	if (text.length <= limit) return text;
	const cut = text.slice(0, limit);
	const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
	return lastStop > limit * 0.5
		? cut.slice(0, lastStop + 1)
		: `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

async function fetchEtymology(word: string): Promise<string | null> {
	const params = new URLSearchParams({
		action: "query",
		prop: "extracts",
		explaintext: "1",
		redirects: "1",
		format: "json",
		formatversion: "2",
		titles: word,
	});
	const data = (await fetchJson(`${WIKTIONARY_API}?${params}`)) as {
		query?: { pages?: { extract?: string }[] };
	} | null;
	const extract = data?.query?.pages?.[0]?.extract;
	if (!extract) return null;

	// Keep only the English section, then the first etymology block inside it.
	const english = extract
		.split(/^== English ==$/m)[1]
		?.split(/^== [^=].* ==$/m)[0];
	if (!english) return null;
	const block = english.match(
		/^=== Etymology(?: \d+)? ===\n+([\s\S]*?)(?=\n+===|\n{3,}|$)/m,
	);
	const text = block?.[1]?.replace(/\s+/g, " ").trim();
	return text ? clip(text, MAX_ETYMOLOGY_LENGTH) : null;
}

/**
 * Looks up a normalized word form. Inflected forms resolve to their base word, so "running"
 * returns the entry for "run" with a note about the form. Returns null for unknown words.
 */
export async function lookupDictionary(
	form: string,
): Promise<DictionaryEntry | null> {
	const cached = cache.get(form);
	if (cached !== undefined) return cached;

	let headword = form;
	let formNote: string | null = null;
	let entries = await fetchEntries(form);

	const firstSense = entries[0]?.senses?.[0];
	if (firstSense && isFormOf(firstSense) && firstSense.definition) {
		const base = baseWordOf(firstSense.definition);
		if (base && base !== form) {
			const baseEntries = await fetchEntries(base);
			if (baseEntries.length > 0) {
				headword = base;
				formNote = firstSense.definition.replace(/\s+/g, " ").trim();
				entries = baseEntries;
			}
		}
	}

	const parts = toParts(entries);
	if (parts.length === 0) {
		remember(form, null);
		return null;
	}

	// Etymology is a bonus: a failure there must not lose the definitions.
	const etymology = await fetchEtymology(headword).catch(() => null);

	const entry: DictionaryEntry = {
		word: headword,
		formNote,
		ipa: pickIpa(entries),
		parts,
		etymology,
		synonyms: collectRelated(entries, "synonyms", headword),
		antonyms: collectRelated(entries, "antonyms", headword),
		sourceUrl: `https://en.wiktionary.org/wiki/${encodeURIComponent(headword)}`,
	};
	remember(form, entry);
	return entry;
}
