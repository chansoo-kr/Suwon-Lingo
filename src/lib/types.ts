/** Shared data shapes that cross the server/client boundary. */

export interface CurrentUser {
	id: string;
	name: string;
	email: string | null;
	avatarUrl: string | null;
}

export interface DictionarySense {
	definition: string;
	/** Korean equivalents for this sense, when the dictionary has them. */
	korean: string[];
	example: string | null;
}

export interface DictionaryPart {
	partOfSpeech: string;
	senses: DictionarySense[];
}

/** A dictionary entry as shown on a word card and stored in the vocabulary table. */
export interface DictionaryEntry {
	/** Headword. For an inflected form this is the base word ("run" for "running"). */
	word: string;
	/** Present when the clicked form differs from the headword, e.g. "present participle of run". */
	formNote: string | null;
	ipa: string | null;
	parts: DictionaryPart[];
	etymology: string | null;
	synonyms: string[];
	antonyms: string[];
	sourceUrl: string;
}

export interface PassageSummary {
	id: string;
	title: string;
	excerpt: string;
	createdAt: string;
	sentenceCount: number;
	newCount: number;
	dueCount: number;
	learnedCount: number;
}

export interface PassageSentence {
	id: string;
	paragraph: number;
	position: number;
	text: string;
	box: number;
	reviews: number;
}

export interface PassageDetail {
	id: string;
	title: string;
	createdAt: string;
	sentences: PassageSentence[];
	/** Normalized word forms the learner has saved, used to mark words in the text. */
	savedForms: string[];
}

export interface VocabularyWord {
	id: string;
	word: string;
	forms: string[];
	entry: DictionaryEntry;
	context: string | null;
	passageId: string | null;
	passageTitle: string | null;
	createdAt: string;
}

export type WordLookup =
	| { found: true; entry: DictionaryEntry; savedId: string | null }
	| { found: false };

export type ReviewOutcome = "clean" | "assisted" | "failed";

export interface QuizItem {
	sentenceId: string;
	text: string;
	box: number;
	passageId: string;
	passageTitle: string;
	/** Zero-based position of the sentence inside its passage. */
	position: number;
	/** The sentence that comes right before this one, shown as the cue. */
	previousText: string | null;
}

export interface ReviewResult {
	box: number;
	dueAt: string;
}
