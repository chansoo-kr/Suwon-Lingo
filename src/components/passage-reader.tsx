import { useMemo } from "react";
import type { WordSelection } from "@/components/word-card";
import { normalizeWord, tokenize } from "@/lib/text";
import type { PassageSentence } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PassageReaderProps {
	sentences: PassageSentence[];
	/** Normalized forms of the words the learner has saved. */
	savedForms: ReadonlySet<string>;
	selection: WordSelection | null;
	onSelect: (selection: WordSelection) => void;
}

/**
 * The passage set as a page of text. Every word is a button: tapping it opens its word card.
 * Only words the learner chose to save carry the highlighter mark.
 */
export function PassageReader({
	sentences,
	savedForms,
	selection,
	onSelect,
}: PassageReaderProps) {
	const paragraphs = useMemo(() => {
		const groups = new Map<number, PassageSentence[]>();
		for (const sentence of sentences) {
			const group = groups.get(sentence.paragraph) ?? [];
			group.push(sentence);
			groups.set(sentence.paragraph, group);
		}
		return [...groups.entries()].sort(([a], [b]) => a - b);
	}, [sentences]);

	const selectedForm = selection ? normalizeWord(selection.word) : null;

	return (
		<article className="flex max-w-[68ch] flex-col gap-6 font-serif text-[21px] leading-9 text-foreground">
			{paragraphs.map(([paragraph, group]) => (
				<p key={paragraph}>
					{group.map((sentence) => (
						<span key={sentence.id}>
							{tokenize(sentence.text).map((token, index) => {
								// Tokens never reorder inside a stored sentence, so the index is a stable key.
								const key = `${sentence.id}:${index}`;
								if (!token.isWord) return <span key={key}>{token.text}</span>;

								const form = normalizeWord(token.text);
								const isSelected =
									selection?.sentenceId === sentence.id &&
									selectedForm === form;
								return (
									<button
										key={key}
										type="button"
										onClick={() =>
											onSelect({
												word: token.text,
												sentenceId: sentence.id,
												sentenceText: sentence.text,
											})
										}
										className={cn(
											"-mx-0.5 cursor-pointer rounded-[4px] px-0.5 transition-colors duration-150 hover:bg-mark-soft focus-visible:outline-2 focus-visible:outline-offset-0",
											savedForms.has(form) && "marked",
											isSelected && "bg-foreground/10 hover:bg-foreground/10",
										)}
									>
										{token.text}
									</button>
								);
							})}{" "}
						</span>
					))}
				</p>
			))}
		</article>
	);
}
