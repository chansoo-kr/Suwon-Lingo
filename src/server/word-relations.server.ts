import type { WordFamily, WordPairs } from "@/lib/types";
import { fetchJson } from "@/server/fetch-json.server";

/**
 * Two ways to connect a word to other words, from free, key-less sources:
 *   - word family (en.wiktionary.org): the root it descends from, words built from it, and words
 *     that share an ancestor
 *   - common partners (api.datamuse.com): the words it is usually used next to
 */

const WIKTIONARY_API = "https://en.wiktionary.org/w/api.php";
const DATAMUSE_API = "https://api.datamuse.com/words";

const MAX_FAMILY_WORDS = 8;
const MAX_PARTNERS = 8;
/** Partners rarer than this (occurrences per million words) are usually noise. */
const MIN_PARTNER_FREQUENCY = 0.5;
/** Family words rarer than this are left out: a learner gains little from "misgather". */
const MIN_FAMILY_FREQUENCY = 0.1;
/** Upper bounds on how many candidates get an individual frequency lookup. */
const MAX_ROOT_CANDIDATES = 20;
const MAX_RELATED_CANDIDATES = 12;
const MAX_DERIVED_LOOKUPS = 10;

/** A single lowercase word, optionally hyphenated. Phrases and names are left out. */
const SINGLE_WORD = /^[a-z]+(?:-[a-z]+)*$/;

function uniqueWords(values: string[], exclude: string): string[] {
	const seen = new Set<string>([exclude]);
	const result: string[] = [];
	for (const value of values) {
		const word = value.trim();
		if (!SINGLE_WORD.test(word) || seen.has(word)) continue;
		seen.add(word);
		result.push(word);
	}
	return result;
}

interface DatamuseWord {
	word?: string;
	tags?: string[];
}

/** Occurrences per million words, from the "f:" tag Datamuse adds with `md=f`. */
function frequencyOf(item: DatamuseWord): number {
	return Number(item.tags?.find((tag) => tag.startsWith("f:"))?.slice(2) ?? 0);
}

async function queryDatamuse(
	params: Record<string, string>,
): Promise<DatamuseWord[]> {
	const query = new URLSearchParams({ ...params, md: "f" });
	return ((await fetchJson(`${DATAMUSE_API}?${query}`)) ??
		[]) as DatamuseWord[];
}

/** How common a single word is. Unknown words and failed lookups count as 0. */
async function fetchFrequency(word: string): Promise<number> {
	try {
		const [match] = await queryDatamuse({ sp: word, max: "1" });
		return match?.word === word ? frequencyOf(match) : 0;
	} catch {
		return 0;
	}
}

/** Keeps the words a learner is likely to meet, most common first. */
function mostCommon(frequencies: Map<string, number>): string[] {
	return [...frequencies]
		.filter(([, frequency]) => frequency >= MIN_FAMILY_FREQUENCY)
		.sort(([, a], [, b]) => b - a)
		.slice(0, MAX_FAMILY_WORDS)
		.map(([word]) => word);
}

async function rankByFrequency(words: string[]): Promise<string[]> {
	const frequencies = await Promise.all(words.map(fetchFrequency));
	return mostCommon(
		new Map(words.map((word, index) => [word, frequencies[index]])),
	);
}

// ---------------------------------------------------------------------------------------------
// Word family
// ---------------------------------------------------------------------------------------------

/**
 * The English part of a Wiktionary page, which can hold entries for many languages. A word with
 * several unrelated origins has numbered etymologies; only the first is used, the same one the
 * card shows as the word's origin.
 */
function englishSection(wikitext: string): string {
	const start = wikitext.search(/^==\s*English\s*==\s*$/m);
	if (start === -1) return "";
	const rest = wikitext.slice(start).replace(/^.*\n/, "");
	const next = rest.search(/^==[^=].*==\s*$/m);
	const english = next === -1 ? rest : rest.slice(0, next);

	const second = english.search(/^===\s*Etymology 2\s*===\s*$/m);
	return second === -1 ? english : english.slice(0, second);
}

/** Every term listed under a heading such as "Derived terms", across all etymologies. */
function termsUnder(section: string, heading: string): string[] {
	const pattern = new RegExp(
		`^={3,5}\\s*${heading}\\s*={3,5}\\s*\\n([\\s\\S]*?)(?=^=|(?![\\s\\S]))`,
		"gm",
	);
	const terms: string[] = [];
	for (const match of section.matchAll(pattern)) {
		const body = match[1]
			.replace(/<!--[\s\S]*?-->/g, "")
			// Unwrap link templates first so list templates no longer contain nested braces.
			.replace(/\{\{l\|en\|([^|}]+)[^}]*\}\}/g, "$1")
			.replace(/\[\[([^|\]]+)(?:\|[^\]]*)?\]\]/g, "$1");

		// Column templates: {{col|en|first|second|...}}, {{der3|en|...}}, {{rel2|en|...}}
		for (const list of body.matchAll(
			/\{\{(?:col|der|rel)[\w-]*\|en\|([^{}]*)\}\}/g,
		)) {
			for (const argument of list[1].split("|")) {
				if (argument.includes("=")) continue;
				terms.push(...argument.split(","));
			}
		}
		// Plain bullet lists: "* term"
		for (const item of body.matchAll(/^\*+\s*([^{}\n]+)$/gm)) {
			terms.push(...item[1].split(","));
		}
	}
	return terms;
}

interface RootReference {
	form: string;
	meaning: string | null;
	category: string;
}

/** The Proto-Indo-European root named in the etymology, when the entry records one. */
function findRoot(section: string): RootReference | null {
	const template = section.match(/\{\{root\|en\|ine-pro\|([^}]+)\}\}/);
	if (!template) return null;
	const args = template[1].split("|");
	const form = args.find((argument) => argument.startsWith("*"));
	if (!form) return null;

	// Roots with the same spelling are told apart by an id, which is part of the category name.
	const id = args
		.find((argument) => argument.startsWith("id="))
		?.slice("id=".length);
	const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const gloss = section.match(
		new RegExp(
			`\\{\\{(?:der|inh)\\|en\\|ine-pro\\|${escaped}\\|[^|}]*\\|([^|}=]+)`,
		),
	);

	return {
		form,
		meaning: gloss ? gloss[1].trim() : null,
		category: `Category:English terms derived from the Proto-Indo-European root ${form}${id ? ` (${id})` : ""}`,
	};
}

async function fetchRootWords(
	root: RootReference,
	word: string,
): Promise<string[]> {
	const params = new URLSearchParams({
		action: "query",
		list: "categorymembers",
		cmtitle: root.category,
		cmnamespace: "0",
		cmlimit: "200",
		format: "json",
		formatversion: "2",
	});
	const data = (await fetchJson(`${WIKTIONARY_API}?${params}`)) as {
		query?: { categorymembers?: { title?: string }[] };
	} | null;
	const titles = (data?.query?.categorymembers ?? []).map(
		(member) => member.title ?? "",
	);
	// Short words are more often everyday words, so they get the frequency lookups first.
	const candidates = uniqueWords(titles, word)
		.sort((a, b) => a.length - b.length || a.localeCompare(b))
		.slice(0, MAX_ROOT_CANDIDATES);
	return rankByFrequency(candidates);
}

/**
 * Ranks the words built from a headword. Most of them contain the headword, so one wildcard
 * query returns their frequencies together; the few that do not are looked up one by one.
 */
async function rankDerived(
	candidates: string[],
	word: string,
): Promise<string[]> {
	if (candidates.length === 0) return [];
	const containing = await queryDatamuse({
		sp: `*${word}*`,
		max: "1000",
	}).catch(() => [] as DatamuseWord[]);
	const known = new Map(
		containing.map((item) => [item.word ?? "", frequencyOf(item)]),
	);

	const frequencies = new Map<string, number>();
	const unknown: string[] = [];
	for (const candidate of candidates) {
		const frequency = known.get(candidate);
		if (frequency === undefined) unknown.push(candidate);
		else frequencies.set(candidate, frequency);
	}
	const looked = unknown.slice(0, MAX_DERIVED_LOOKUPS);
	const lookedFrequencies = await Promise.all(looked.map(fetchFrequency));
	looked.forEach((candidate, index) => {
		frequencies.set(candidate, lookedFrequencies[index]);
	});
	return mostCommon(frequencies);
}

/**
 * The word family of a headword. Returns empty lists when Wiktionary records none; throws when
 * Wiktionary cannot be reached, so the caller can tell "none" from "unknown".
 */
export async function fetchWordFamily(word: string): Promise<WordFamily> {
	const params = new URLSearchParams({
		action: "parse",
		page: word,
		prop: "wikitext",
		redirects: "1",
		format: "json",
		formatversion: "2",
	});
	const data = (await fetchJson(`${WIKTIONARY_API}?${params}`)) as {
		parse?: { wikitext?: string };
	} | null;
	const section = englishSection(data?.parse?.wikitext ?? "");

	const root = findRoot(section);
	const derivedCandidates = uniqueWords(
		termsUnder(section, "Derived terms"),
		word,
	);
	const relatedCandidates = uniqueWords(
		termsUnder(section, "Related terms"),
		word,
	)
		.filter((term) => !derivedCandidates.includes(term))
		.slice(0, MAX_RELATED_CANDIDATES);

	const [rootWords, derived, related] = await Promise.all([
		root ? fetchRootWords(root, word) : [],
		rankDerived(derivedCandidates, word),
		rankByFrequency(relatedCandidates),
	]);

	// A word listed as built from this one is not repeated under the shared root.
	const sharedRoot = rootWords.filter(
		(term) => !derived.includes(term) && !related.includes(term),
	);
	return {
		root:
			root && sharedRoot.length > 0
				? { form: root.form, meaning: root.meaning, words: sharedRoot }
				: null,
		derived,
		related,
	};
}

// ---------------------------------------------------------------------------------------------
// Common partners
// ---------------------------------------------------------------------------------------------

/** Words that sit next to almost anything and so say nothing about a particular word. */
const FUNCTION_WORDS = new Set(
	`a an the and or but nor so yet for of in on at to by with from into onto upon about as than
	that this these those there here it its he she they we you i him her them us me my your his
	their our who whom whose which what when where why how is are was were be been being am do
	does did done have has had having will would shall should can could may might must not no
	more most less least very much many some any all each every both either neither other own
	such same just only also too then now up out off over under again if while because though
	first last next one two best myself yourself himself herself itself ourselves themselves
	something anything everything nothing someone anyone everyone said`.split(
		/\s+/,
	),
);

type PartnerRelation = "rel_jja" | "rel_jjb" | "rel_bga" | "rel_bgb";

async function fetchPartners(
	word: string,
	relation: PartnerRelation,
): Promise<string[]> {
	const results = await queryDatamuse({ [relation]: word, max: "50" });
	const partners = results
		.filter(
			(item) =>
				frequencyOf(item) >= MIN_PARTNER_FREQUENCY &&
				!FUNCTION_WORDS.has(item.word ?? ""),
		)
		.map((item) => item.word ?? "");
	return uniqueWords(partners, word).slice(0, MAX_PARTNERS);
}

/**
 * The words a headword is commonly used next to. Which side is worth showing depends on what
 * kind of word it is: an adjective is shown with the nouns it describes, a noun with the
 * adjectives that describe it, a verb with what follows it in running text ("run away",
 * "take place").
 */
export async function fetchWordPairs(
	word: string,
	partOfSpeech: string,
): Promise<WordPairs> {
	switch (partOfSpeech.toLowerCase()) {
		case "adjective":
			return { before: [], after: await fetchPartners(word, "rel_jja") };
		case "verb":
			return { before: [], after: await fetchPartners(word, "rel_bga") };
		case "noun":
			return { before: await fetchPartners(word, "rel_jjb"), after: [] };
		default: {
			const [before, after] = await Promise.all([
				fetchPartners(word, "rel_bgb"),
				fetchPartners(word, "rel_bga"),
			]);
			return { before, after };
		}
	}
}

// ---------------------------------------------------------------------------------------------
// Combined lookup
// ---------------------------------------------------------------------------------------------

export interface WordRelations {
	/** Undefined when the source could not be reached, so the lookup is tried again later. */
	family?: WordFamily;
	pairs?: WordPairs;
}

/**
 * Small in-process cache so reopening a card does not ask the sources again. It holds promises,
 * so a request that is still running is shared instead of started twice.
 */
const cache = new Map<string, Promise<WordRelations>>();
const CACHE_LIMIT = 500;

/** Word family and common partners of a headword, each fetched independently. */
export function lookupRelations(
	word: string,
	partOfSpeech: string,
): Promise<WordRelations> {
	const cached = cache.get(word);
	if (cached) return cached;

	const request = Promise.all([
		fetchWordFamily(word).catch(() => undefined),
		fetchWordPairs(word, partOfSpeech).catch(() => undefined),
	]).then(([family, pairs]): WordRelations => {
		// Only a complete result is kept, so a partial one is retried on the next lookup.
		if (!family || !pairs) cache.delete(word);
		return { family, pairs };
	});

	if (cache.size >= CACHE_LIMIT) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	cache.set(word, request);
	return request;
}
