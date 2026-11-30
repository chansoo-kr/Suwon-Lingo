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

/** Words that share this word's history, used to learn several words from one. */
export interface WordFamily {
	/** The reconstructed root this word descends from, with other English words from it. */
	root: { form: string; meaning: string | null; words: string[] } | null;
	/** Words built from this word, such as "gatherer" from "gather". */
	derived: string[];
	/** Words that share an ancestor with this word, such as "ephemera" for "ephemeral". */
	related: string[];
}

/** Words this word is commonly used next to. */
export interface WordPairs {
	/** Words that usually come right before it: "strong" for "fortress". */
	before: string[];
	/** Words that usually come right after it: "nature" for "ephemeral". */
	after: string[];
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
	/**
	 * Word family and common partners. They load separately from the definitions, so they are
	 * missing until the card has fetched them (and on words saved before they existed); a saved
	 * word is completed the next time its card opens.
	 */
	family?: WordFamily;
	pairs?: WordPairs;
	sourceUrl: string;
}

export interface PassageSummary {
	id: string;
	title: string;
	excerpt: string;
	createdAt: string;
	sentenceCount: number;
	/** Sentences the learner has rebuilt since the passage was added or last started over. */
	completedCount: number;
}

export interface PassageSentence {
	id: string;
	paragraph: number;
	position: number;
	text: string;
	/** True once the learner has rebuilt this sentence in the arrangement quiz. */
	completed: boolean;
}

export interface PassageDetail {
	id: string;
	title: string;
	createdAt: string;
	sentences: PassageSentence[];
	/** Normalized word forms the learner has saved, used to mark words in the text. */
	savedForms: string[];
	/** Token of the passage's share link, or null while it is not shared. */
	shareToken: string | null;
}

/** A passage as its owner entered it, for the edit form. */
export interface PassageSource {
	id: string;
	title: string;
	content: string;
	/** True while the passage has a share link, which shows every edit. */
	shared: boolean;
}

/** A passage as someone holding its share link sees it: the title and the text, nothing else. */
export interface SharedPassage {
	title: string;
	/** Sentences in reading order, each with its zero-based paragraph index. */
	sentences: { paragraph: number; text: string }[];
	/** The viewer's own passage when they are the one who shared it, otherwise null. */
	ownPassageId: string | null;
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

export type Locale = "en" | "ko";

/** One sentence as the arrangement quiz needs it. */
export interface PracticeSentence {
	id: string;
	/** Zero-based position of the sentence inside its passage. */
	position: number;
	text: string;
	/** True once the learner has rebuilt it since the passage was last started over. */
	completed: boolean;
}

export interface PracticeData {
	passage: { id: string; title: string };
	sentences: PracticeSentence[];
}

/** A saved word with its common partners, as the pair matching exercise needs it. */
export interface PairWord {
	word: string;
	pairs: WordPairs;
}

/** Word family and partners for a card. Null means the source could not be reached just now. */
export interface WordRelationsResult {
	family: WordFamily | null;
	pairs: WordPairs | null;
}
