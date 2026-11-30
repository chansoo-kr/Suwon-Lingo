import type { Locale } from "@/lib/types";

/**
 * Interface text in every supported language. `en` defines the shape; every other language must
 * provide the same keys, which the `Messages` type enforces. Passages and dictionary entries are
 * study material and are never translated here.
 */

export const LOCALES = ["en", "ko"] as const satisfies readonly Locale[];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_NAMES: Record<Locale, string> = {
	en: "English",
	ko: "한국어",
};

function count(value: number): string {
	return value.toLocaleString("en-US");
}

/** "1 sentence", "12 sentences" */
function plural(value: number, noun: string): string {
	return `${count(value)} ${noun}${value === 1 ? "" : "s"}`;
}

const en = {
	nav: {
		main: "Main",
		library: "Library",
		vocabulary: "Vocabulary",
		newPassage: "New passage",
		openMenu: "Open menu",
		menuTitle: "Menu",
		menuDescription: "Navigate between your library and vocabulary",
		signOut: "Sign out",
		language: "Language",
	},
	login: {
		headline: "Learn English from passages you choose",
		subhead:
			"Add any English text. Tap a word for its meaning, origin and synonyms, then rebuild each sentence from memory until it stays",
		continueWith: (provider: string) => `Continue with ${provider}`,
		comingSoon: "Coming soon",
		failed: "Sign-in did not complete. Try again",
		privacy:
			"Passages, words and progress are private to your account. A passage is shared only if you create a link for it",
	},
	library: {
		title: "Library",
		count: (passages: number) => plural(passages, "passage"),
		columns: { passage: "Passage", progress: "Rebuilt", added: "Added" },
		progress: (done: number, total: number) =>
			`${count(done)} / ${count(total)}`,
		progressLabel: (done: number, total: number) =>
			`${count(done)} of ${plural(total, "sentence")} rebuilt`,
		practice: "Practice",
		emptyDescription: "Your passages will be listed here",
		steps: [
			{
				title: "Add a passage",
				body: "Paste an article, a textbook page or a speech. It is split into sentences for you.",
			},
			{
				title: "Read and tap",
				body: "Tap any word for its meaning, origin, synonyms and antonyms. Save the ones you want to keep and they stay marked.",
			},
			{
				title: "Rebuild each sentence",
				body: "Arrange one sentence at a time from shuffled pieces. Move back and forth, redo a sentence, or start the passage over.",
			},
		],
		addFirst: "Add your first passage",
	},
	newPassage: {
		title: "New passage",
		description:
			"Paste the text you want to study. It stays private until you share it by link",
		fieldTitle: "Title",
		fieldPassage: "Passage",
		titlePlaceholder: "Hwaseong in April",
		contentPlaceholder: "Paste English text",
		splitOnPaste: "Put each sentence on its own line when pasting",
		save: "Save passage",
		saving: "Saving",
		cancel: "Cancel",
		splitTitle: "How it will be split",
		splitHint: "Each sentence becomes one arrangement quiz",
		sentences: (sentences: number) => plural(sentences, "sentence"),
		tooMany: (sentences: number, limit: number) =>
			`${plural(sentences, "sentence")}. The limit is ${count(limit)}, split the text into parts`,
		saveFailed: "Could not save the passage",
	},
	editPassage: {
		title: "Edit passage",
		description:
			"Sentences you leave unchanged keep their progress. Changed ones start over",
		sharedNote: "The share link shows the changes too",
		save: "Save changes",
		saveFailed: "Could not save the changes",
	},
	passage: {
		back: "Library",
		meta: (sentences: number, done: number) =>
			`${plural(sentences, "sentence")} · ${count(done)} rebuilt`,
		added: (date: string) => `added ${date}`,
		listen: "Listen",
		stop: "Stop",
		practice: "Practice sentences",
		more: "More actions",
		edit: "Edit passage",
		delete: "Delete passage",
		deleteTitle: "Delete this passage?",
		deleteBody: (title: string, sentences: number) =>
			`“${title}” and the progress of its ${plural(sentences, "sentence")} will be removed. Words you saved from it stay in your vocabulary.`,
		keep: "Keep it",
		deleteFailed: "Could not delete the passage",
		tapTitle: "Tap a word",
		// The three parts surround the word that carries the highlighter mark.
		tapBefore:
			"Its meaning, origin, synonyms and antonyms open here. Press Save word to keep it in your vocabulary. Saved words stay ",
		tapMarked: "marked",
		tapAfter: " in the text.",
	},
	share: {
		action: "Share",
		title: "Share this passage",
		offBody:
			"Create a link to send this passage to someone. Anyone with the link can read it and add a copy to their own library. Your saved words and progress are not shared.",
		onBody:
			"Anyone with this link can read the passage and add a copy to their own library. Your saved words and progress are not shared.",
		create: "Create link",
		linkLabel: "Link to this passage",
		copy: "Copy link",
		copied: "Copied",
		copyFailed: "Could not copy the link. Select it and copy it by hand",
		stop: "Stop sharing",
		stopNote: "Copies people already added stay in their libraries",
		createFailed: "Could not create the link",
		stopFailed: "Could not turn the link off",
		close: "Close",
		// Shown next to the passage's other facts while its link is on.
		status: "shared by link",
		// The page a share link opens.
		eyebrow: "Shared passage",
		add: "Add to my library",
		signInToAdd: "Sign in to add",
		open: "Open in my library",
		ownNote: "You shared this passage",
		addFailed: "Could not add the passage",
		studyTitle: "Study it in your library",
		// The three parts surround the word that carries the highlighter mark.
		studyBefore:
			"Adding makes a copy that is yours. Tap any word for its meaning and origin, and the words you save stay ",
		studyMarked: "marked",
		studyAfter: ". Then rebuild each sentence from memory.",
		goneTitle: "This link no longer works",
		goneBody: "The passage was deleted, or its owner stopped sharing it",
		goneAction: "Open Suwon Lingo",
	},
	word: {
		back: "Back",
		listenTo: (word: string) => `Listen to ${word}`,
		save: "Save word",
		saved: "Saved",
		saveFailed: "Could not save the word",
		removeFailed: "Could not remove the word",
		origin: "Origin",
		synonyms: "Synonyms",
		antonyms: "Antonyms",
		inPassage: "In this passage",
		listen: "Listen",
		notFound:
			"No dictionary entry for this word. Names and very rare words are often missing.",
		lookupFailed:
			"The dictionary did not answer. Check your connection and tap the word again.",
		tryAgain: "Try again",
		sheetTitle: "Word details",
		sheetDescription: "Meaning, origin and related words",
		usedWith: "Used with",
		family: "Word family",
		rootNote: (root: string, meaning: string | null) =>
			meaning ? `From the root ${root}, “${meaning}”` : `From the root ${root}`,
		sameRoot: "Same root",
		derived: "Built from it",
		related: "Related",
		// Part of speech labels arrive in English from the dictionary.
		partOfSpeech: (label: string) => label,
	},
	quiz: {
		position: (current: number, total: number) =>
			`Sentence ${count(current)} of ${count(total)}`,
		progressLabel: "Passage progress",
		end: "End",
		startOver: "Start over",
		startOverTitle: "Start this passage over?",
		startOverBody: (sentences: number) =>
			`The progress of all ${plural(sentences, "sentence")} is cleared and practice begins again from the first sentence.`,
		cancel: "Cancel",
		cueAfter: "After this sentence",
		cueOpening: "Opening sentence",
		openingText: (title: string) => `The passage “${title}” begins here`,
		rebuild: "Rebuild what comes next",
		theSentence: "The sentence",
		placeholder: "Tap the pieces below in order",
		wrong: (pieces: number) =>
			`${plural(pieces, "piece")} out of place. Tap a marked piece to move it back.`,
		removePiece: (text: string) => `Remove “${text}”`,
		listen: "Listen",
		showAnswer: "Show answer",
		redo: "Redo this sentence",
		previous: "Previous",
		next: "Next",
		check: "Check",
		finish: "Finish",
		correct: "Rebuilt",
		revealed: "Answer shown. Redo the sentence to rebuild it yourself",
		pieces: "Pieces",
		words: "Words",
		phrases: "Phrases",
		doneTitle: "Every sentence rebuilt",
		doneBody: (sentences: number) =>
			`All ${plural(sentences, "sentence")} of this passage are done`,
		backToPassage: "Back to the passage",
		saveFailed: "Could not save your progress",
		resetFailed: "Could not start over",
	},
	vocabulary: {
		title: "Vocabulary",
		count: (words: number) => `${plural(words, "word")} saved`,
		emptyDescription: "Words you save while reading are collected here",
		emptyBody:
			"Open a passage, tap a word you do not know and press Save word. It is kept with its meaning, its origin and the sentence you found it in.",
		openLibrary: "Open the library",
		search: "Search",
		searchLabel: "Search your vocabulary",
		columns: { word: "Word", meaning: "Meaning", from: "From", added: "Added" },
		noMatch: (term: string) => `No saved word matches “${term}”`,
		selectTitle: "Select a word",
		selectBody: "Its full entry opens here, with the sentence you found it in",
		matchPairs: "Match pairs",
	},
	pairs: {
		title: "Word pairs",
		description: (words: number) =>
			`${plural(words, "saved word")} with common partners`,
		instruction: "Tap a word, then the word it is usually used with",
		round: (current: number, total: number) =>
			`Round ${count(current)} of ${count(total)}`,
		yourWords: "Your words",
		partners: "Partners",
		wrong: "Not a usual pair. Try another",
		matched: "Matched",
		nextRound: "Next round",
		finish: "Finish",
		doneTitle: "All pairs matched",
		doneBody: (pairs: number) => `${plural(pairs, "pair")} matched`,
		again: "Play again",
		backToVocabulary: "Back to vocabulary",
		emptyTitle: "Not enough words yet",
		emptyBody: (minimum: number) =>
			`Save at least ${count(minimum)} words to practice their partners. A word's partners are listed on its card under “Used with”.`,
	},
	errors: {
		notFoundTitle: "Page not found",
		notFoundBody:
			"This page does not exist, or it belongs to a passage that was deleted",
		errorTitle: "Something went wrong",
		errorBody:
			"The page could not be loaded. Go back and try again in a moment",
		backToLibrary: "Back to the library",
	},
};

export type Messages = typeof en;

const KOREAN_PARTS_OF_SPEECH: Record<string, string> = {
	noun: "명사",
	verb: "동사",
	adjective: "형용사",
	adverb: "부사",
	pronoun: "대명사",
	preposition: "전치사",
	conjunction: "접속사",
	interjection: "감탄사",
	determiner: "한정사",
	article: "관사",
	numeral: "수사",
	particle: "불변화사",
	phrase: "구",
	"proper noun": "고유명사",
	"prepositional phrase": "전치사구",
};

const ko: Messages = {
	nav: {
		main: "주 메뉴",
		library: "내 지문",
		vocabulary: "단어장",
		newPassage: "새 지문",
		openMenu: "메뉴 열기",
		menuTitle: "메뉴",
		menuDescription: "내 지문과 단어장으로 이동합니다",
		signOut: "로그아웃",
		language: "언어",
	},
	login: {
		headline: "내가 고른 지문으로 배우는 영어",
		subhead:
			"영어 글을 추가하고, 단어를 눌러 뜻과 어원, 유의어를 확인한 뒤 문장을 기억으로 다시 맞춰 보세요",
		continueWith: (provider) => `${provider}로 계속하기`,
		comingSoon: "준비 중",
		failed: "로그인이 완료되지 않았습니다. 다시 시도해 주세요",
		privacy:
			"지문과 단어, 진행 상황은 내 계정에서만 볼 수 있습니다. 지문은 링크를 만들었을 때만 공유됩니다",
	},
	library: {
		title: "내 지문",
		count: (passages) => `지문 ${count(passages)}개`,
		columns: { passage: "지문", progress: "완성", added: "추가일" },
		progress: (done, total) => `${count(done)} / ${count(total)}`,
		progressLabel: (done, total) =>
			`문장 ${count(total)}개 중 ${count(done)}개 완성`,
		practice: "연습",
		emptyDescription: "추가한 지문이 여기에 표시됩니다",
		steps: [
			{
				title: "지문 추가",
				body: "기사, 교과서 본문, 연설문 등을 붙여 넣으세요. 문장 단위로 자동으로 나뉩니다.",
			},
			{
				title: "읽으며 단어 확인",
				body: "단어를 누르면 뜻, 어원, 유의어와 반의어가 나옵니다. 남기고 싶은 단어를 저장하면 지문에 표시됩니다.",
			},
			{
				title: "문장 다시 맞추기",
				body: "섞인 조각을 순서대로 눌러 한 문장씩 완성합니다. 앞뒤 문장으로 이동하거나, 한 문장만 다시 하거나, 처음부터 다시 할 수 있습니다.",
			},
		],
		addFirst: "첫 지문 추가",
	},
	newPassage: {
		title: "새 지문",
		description:
			"공부할 글을 붙여 넣으세요. 링크로 공유하기 전까지는 내 계정에서만 볼 수 있습니다",
		fieldTitle: "제목",
		fieldPassage: "지문",
		titlePlaceholder: "4월의 화성",
		contentPlaceholder: "영어 글을 붙여 넣으세요",
		splitOnPaste: "붙여 넣을 때 문장마다 줄 나누기",
		save: "지문 저장",
		saving: "저장 중",
		cancel: "취소",
		splitTitle: "이렇게 나뉩니다",
		splitHint: "문장 하나가 배열 퀴즈 하나가 됩니다",
		sentences: (sentences) => `문장 ${count(sentences)}개`,
		tooMany: (sentences, limit) =>
			`문장 ${count(sentences)}개. 최대 ${count(limit)}개까지 저장할 수 있으니 글을 나눠 주세요`,
		saveFailed: "지문을 저장하지 못했습니다",
	},
	editPassage: {
		title: "지문 수정",
		description:
			"바꾸지 않은 문장은 진행 상황이 유지되고, 바뀐 문장은 처음부터 다시 시작합니다",
		sharedNote: "공유 링크에도 변경 내용이 반영됩니다",
		save: "변경 저장",
		saveFailed: "변경 내용을 저장하지 못했습니다",
	},
	passage: {
		back: "내 지문",
		meta: (sentences, done) =>
			`문장 ${count(sentences)}개 · ${count(done)}개 완성`,
		added: (date) => `${date} 추가`,
		listen: "듣기",
		stop: "정지",
		practice: "문장 연습",
		more: "더 보기",
		edit: "지문 수정",
		delete: "지문 삭제",
		deleteTitle: "이 지문을 삭제할까요?",
		deleteBody: (title, sentences) =>
			`“${title}” 지문과 문장 ${count(sentences)}개의 진행 상황이 삭제됩니다. 이 지문에서 저장한 단어는 단어장에 남습니다.`,
		keep: "취소",
		deleteFailed: "지문을 삭제하지 못했습니다",
		tapTitle: "단어를 눌러 보세요",
		tapBefore:
			"뜻, 어원, 유의어와 반의어가 여기에 열립니다. ‘단어 저장’을 누르면 단어장에 담기고, 저장한 단어는 지문에 ",
		tapMarked: "표시",
		tapAfter: "됩니다.",
	},
	share: {
		action: "공유",
		title: "지문 공유",
		offBody:
			"링크를 만들어 이 지문을 보낼 수 있습니다. 링크가 있는 사람은 누구나 지문을 읽고 자기 계정에 복사해 갈 수 있습니다. 저장한 단어와 진행 상황은 공유되지 않습니다.",
		onBody:
			"이 링크가 있는 사람은 누구나 지문을 읽고 자기 계정에 복사해 갈 수 있습니다. 저장한 단어와 진행 상황은 공유되지 않습니다.",
		create: "링크 만들기",
		linkLabel: "이 지문의 링크",
		copy: "링크 복사",
		copied: "복사됨",
		copyFailed: "링크를 복사하지 못했습니다. 직접 선택해서 복사해 주세요",
		stop: "공유 중지",
		stopNote: "이미 복사해 간 지문은 그대로 남습니다",
		createFailed: "링크를 만들지 못했습니다",
		stopFailed: "공유를 중지하지 못했습니다",
		close: "닫기",
		status: "링크 공유 중",
		eyebrow: "공유된 지문",
		add: "내 지문에 추가",
		signInToAdd: "로그인하고 추가",
		open: "내 지문에서 열기",
		ownNote: "내가 공유한 지문",
		addFailed: "지문을 추가하지 못했습니다",
		studyTitle: "내 지문에 추가해 공부하기",
		studyBefore:
			"추가하면 내 계정에 사본이 생깁니다. 단어를 눌러 뜻과 어원을 확인하고, 저장한 단어는 지문에 ",
		studyMarked: "표시",
		studyAfter: "됩니다. 그다음 문장을 기억으로 다시 맞춰 보세요.",
		goneTitle: "더 이상 열 수 없는 링크입니다",
		goneBody: "지문이 삭제되었거나 공유가 중지되었습니다",
		goneAction: "Suwon Lingo 열기",
	},
	word: {
		back: "뒤로",
		listenTo: (word) => `${word} 듣기`,
		save: "단어 저장",
		saved: "저장됨",
		saveFailed: "단어를 저장하지 못했습니다",
		removeFailed: "단어를 삭제하지 못했습니다",
		origin: "어원",
		synonyms: "유의어",
		antonyms: "반의어",
		inPassage: "지문 속 문장",
		listen: "듣기",
		notFound:
			"사전에 없는 단어입니다. 이름이나 아주 드문 단어는 없는 경우가 많습니다.",
		lookupFailed:
			"사전에서 응답이 없습니다. 연결을 확인하고 단어를 다시 눌러 주세요.",
		tryAgain: "다시 시도",
		sheetTitle: "단어 정보",
		sheetDescription: "뜻, 어원, 관련 단어",
		usedWith: "짝꿍 단어",
		family: "단어 가족",
		rootNote: (root, meaning) =>
			meaning
				? `어근 ${root} (“${meaning}”)에서 나온 단어입니다`
				: `어근 ${root}에서 나온 단어입니다`,
		sameRoot: "같은 뿌리",
		derived: "파생어",
		related: "관련어",
		partOfSpeech: (label) =>
			KOREAN_PARTS_OF_SPEECH[label.toLowerCase()] ?? label,
	},
	quiz: {
		position: (current, total) =>
			`문장 ${count(total)}개 중 ${count(current)}번째`,
		progressLabel: "지문 진행도",
		end: "끝내기",
		startOver: "처음부터",
		startOverTitle: "이 지문을 처음부터 다시 할까요?",
		startOverBody: (sentences) =>
			`문장 ${count(sentences)}개의 진행 상황이 모두 지워지고 첫 문장부터 다시 시작합니다.`,
		cancel: "취소",
		cueAfter: "이 문장 다음",
		cueOpening: "첫 문장",
		openingText: (title) => `“${title}” 지문이 여기서 시작됩니다`,
		rebuild: "다음에 올 문장을 맞춰 보세요",
		theSentence: "문장",
		placeholder: "아래 조각을 순서대로 누르세요",
		wrong: (pieces) =>
			`조각 ${count(pieces)}개의 자리가 틀렸습니다. 표시된 조각을 눌러 되돌리세요.`,
		removePiece: (text) => `“${text}” 빼기`,
		listen: "듣기",
		showAnswer: "정답 보기",
		redo: "이 문장 다시하기",
		previous: "이전",
		next: "다음",
		check: "확인",
		finish: "완료",
		correct: "완성",
		revealed: "정답을 확인했습니다. 다시하기로 직접 맞춰 보세요",
		pieces: "조각",
		words: "단어",
		phrases: "구절",
		doneTitle: "모든 문장 완성",
		doneBody: (sentences) =>
			`이 지문의 문장 ${count(sentences)}개를 모두 맞췄습니다`,
		backToPassage: "지문으로 돌아가기",
		saveFailed: "진행 상황을 저장하지 못했습니다",
		resetFailed: "처음부터 다시 시작하지 못했습니다",
	},
	vocabulary: {
		title: "단어장",
		count: (words) => `저장한 단어 ${count(words)}개`,
		emptyDescription: "읽으면서 저장한 단어가 여기에 모입니다",
		emptyBody:
			"지문을 열고 모르는 단어를 누른 뒤 ‘단어 저장’을 누르세요. 뜻과 어원, 단어가 나온 문장이 함께 저장됩니다.",
		openLibrary: "내 지문 열기",
		search: "검색",
		searchLabel: "단어장 검색",
		columns: { word: "단어", meaning: "뜻", from: "출처", added: "추가일" },
		noMatch: (term) => `“${term}” 검색 결과가 없습니다`,
		selectTitle: "단어를 선택하세요",
		selectBody: "단어 정보와 단어가 나온 문장이 여기에 열립니다",
		matchPairs: "짝꿍 맞추기",
	},
	pairs: {
		title: "짝꿍 맞추기",
		description: (words) => `짝꿍 단어가 있는 저장 단어 ${count(words)}개`,
		instruction: "단어를 누른 뒤, 함께 자주 쓰는 단어를 누르세요",
		round: (current, total) => `${count(total)}라운드 중 ${count(current)}번째`,
		yourWords: "내 단어",
		partners: "짝꿍",
		wrong: "자주 쓰는 짝이 아닙니다. 다른 단어를 골라 보세요",
		matched: "맞춘 짝",
		nextRound: "다음 라운드",
		finish: "완료",
		doneTitle: "모든 짝 완성",
		doneBody: (pairs) => `짝 ${count(pairs)}개를 맞췄습니다`,
		again: "다시 하기",
		backToVocabulary: "단어장으로 돌아가기",
		emptyTitle: "아직 단어가 부족합니다",
		emptyBody: (minimum) =>
			`단어를 ${count(minimum)}개 이상 저장하면 짝꿍 연습을 할 수 있습니다. 짝꿍 단어는 단어 카드의 ‘짝꿍 단어’에서 볼 수 있습니다.`,
	},
	errors: {
		notFoundTitle: "페이지를 찾을 수 없습니다",
		notFoundBody: "없는 페이지이거나 삭제된 지문의 페이지입니다",
		errorTitle: "문제가 발생했습니다",
		errorBody: "페이지를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요",
		backToLibrary: "내 지문으로 돌아가기",
	},
};

export const MESSAGES: Record<Locale, Messages> = { en, ko };
