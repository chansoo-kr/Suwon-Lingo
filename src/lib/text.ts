/**
 * Pure text helpers shared by the server (splitting a passage before it is stored) and the
 * client (live preview, tappable words, quiz tiles).
 */

export const MAX_TITLE_LENGTH = 200;
export const MAX_CONTENT_LENGTH = 20_000;
export const MAX_SENTENCES = 500;
export const MAX_SENTENCE_LENGTH = 2_000;

/** Sentences shorter than this are merged into a neighbour so every quiz has something to arrange. */
const MIN_WORDS_PER_SENTENCE = 3;

export interface SentenceDraft {
	/** Zero-based paragraph index inside the passage. */
	paragraph: number;
	text: string;
}

export function countWords(text: string): number {
	return text.split(/\s+/).filter(Boolean).length;
}

function segmentSentences(paragraph: string): string[] {
	if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
		const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
		return Array.from(segmenter.segment(paragraph), (part) =>
			part.segment.trim(),
		).filter(Boolean);
	}
	// Fallback for runtimes without Intl.Segmenter.
	return paragraph
		.split(/(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/)
		.map((part) => part.trim())
		.filter(Boolean);
}

/** Merges fragments such as "No." into the sentence next to them. */
function mergeShortSentences(sentences: string[]): string[] {
	const merged: string[] = [];
	let carry = "";
	for (const sentence of sentences) {
		const candidate = carry ? `${carry} ${sentence}` : sentence;
		if (countWords(candidate) < MIN_WORDS_PER_SENTENCE) {
			carry = candidate;
		} else {
			merged.push(candidate);
			carry = "";
		}
	}
	if (carry) {
		if (merged.length > 0) {
			merged[merged.length - 1] = `${merged[merged.length - 1]} ${carry}`;
		} else {
			merged.push(carry);
		}
	}
	return merged;
}

/** Splits a passage into sentences, keeping track of the paragraph each one belongs to. */
export function splitIntoSentences(content: string): SentenceDraft[] {
	const paragraphs = content
		.replace(/\r\n?/g, "\n")
		.split(/\n+/)
		.map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
		.filter(Boolean);

	return paragraphs.flatMap((paragraph, index) =>
		mergeShortSentences(segmentSentences(paragraph)).map((text) => ({
			paragraph: index,
			text,
		})),
	);
}

/**
 * Rewrites a text with every sentence on its own line, using the same split as
 * `splitIntoSentences`. Each line then counts as its own paragraph when the passage is stored.
 */
export function sentencePerLine(content: string): string {
	return splitIntoSentences(content)
		.map((sentence) => sentence.text)
		.join("\n");
}

export interface Token {
	text: string;
	/** True for a word that can be looked up, false for spaces and punctuation. */
	isWord: boolean;
}

const WORD_PATTERN = /[\p{L}]+(?:['’-][\p{L}]+)*/gu;

/** Splits a sentence into words and the punctuation or spaces between them. */
export function tokenize(text: string): Token[] {
	const tokens: Token[] = [];
	let cursor = 0;
	for (const match of text.matchAll(WORD_PATTERN)) {
		if (match.index > cursor) {
			tokens.push({ text: text.slice(cursor, match.index), isWord: false });
		}
		tokens.push({ text: match[0], isWord: true });
		cursor = match.index + match[0].length;
	}
	if (cursor < text.length) {
		tokens.push({ text: text.slice(cursor), isWord: false });
	}
	return tokens;
}

/**
 * Normalizes a clicked word into the form used for dictionary lookups and for matching saved
 * words: lowercase, straight apostrophes, no possessive ending.
 */
export function normalizeWord(word: string): string {
	return word
		.toLowerCase()
		.replace(/’/g, "'")
		.replace(/'s$/, "")
		.replace(/^'+|'+$/g, "");
}

/** A normalized word the server is willing to look up. */
export const LOOKUP_WORD_PATTERN = /^[\p{L}]+(?:['-][\p{L}]+)*$/u;

export type TileSize = "words" | "phrases";

/**
 * Cuts a sentence into quiz tiles: one tile per word, or phrase-sized chunks of up to three
 * words for an easier first pass.
 */
export function buildTiles(sentence: string, size: TileSize): string[] {
	const words = sentence.split(/\s+/).filter(Boolean);
	const minimumTiles = Math.min(words.length, 4);
	let chunkSize = size === "phrases" ? 3 : 1;
	while (chunkSize > 1 && Math.ceil(words.length / chunkSize) < minimumTiles) {
		chunkSize -= 1;
	}
	const tiles: string[] = [];
	for (let index = 0; index < words.length; index += chunkSize) {
		tiles.push(words.slice(index, index + chunkSize).join(" "));
	}
	return tiles;
}

/** Returns the indices of `items` in a random order that differs from the original order. */
export function shuffledOrder(length: number): number[] {
	const order = Array.from({ length }, (_, index) => index);
	if (length < 2) return order;
	for (let attempt = 0; attempt < 8; attempt += 1) {
		for (let index = length - 1; index > 0; index -= 1) {
			const swap = Math.floor(Math.random() * (index + 1));
			[order[index], order[swap]] = [order[swap], order[index]];
		}
		if (order.some((value, index) => value !== index)) return order;
	}
	// Extremely unlikely: fall back to a simple rotation.
	return order.map((_, index) => (index + 1) % length);
}
