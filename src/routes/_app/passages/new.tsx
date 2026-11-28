import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createPassage } from "@/functions/passages";
import { useI18n } from "@/lib/i18n/context";
import {
	MAX_CONTENT_LENGTH,
	MAX_SENTENCES,
	MAX_TITLE_LENGTH,
	splitIntoSentences,
} from "@/lib/text";

export const Route = createFileRoute("/_app/passages/new")({
	component: NewPassagePage,
});

function NewPassagePage() {
	const { t } = useI18n();
	const router = useRouter();
	const createFn = useServerFn(createPassage);
	const [title, setTitle] = useState("");
	const [content, setContent] = useState("");
	const [isSaving, setIsSaving] = useState(false);

	// The preview uses the same splitter as the server, so what is shown is what gets stored.
	const deferredContent = useDeferredValue(content);
	const sentences = useMemo(
		() => splitIntoSentences(deferredContent),
		[deferredContent],
	);

	const tooManySentences = sentences.length > MAX_SENTENCES;
	const canSave =
		title.trim().length > 0 &&
		content.trim().length > 0 &&
		!tooManySentences &&
		!isSaving;

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!canSave) return;
		setIsSaving(true);
		try {
			const { id } = await createFn({ data: { title, content } });
			await router.navigate({
				to: "/passages/$passageId",
				params: { passageId: id },
			});
		} catch {
			toast.error(t.newPassage.saveFailed);
			setIsSaving(false);
		}
	};

	return (
		<div className="flex flex-col gap-8">
			<PageHeader
				title={t.newPassage.title}
				description={t.newPassage.description}
			/>

			<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
				<form onSubmit={handleSubmit} className="flex flex-col gap-6">
					<div className="flex flex-col gap-2">
						<Label htmlFor="title">{t.newPassage.fieldTitle}</Label>
						<Input
							id="title"
							value={title}
							onChange={(event) => setTitle(event.target.value)}
							maxLength={MAX_TITLE_LENGTH}
							placeholder={t.newPassage.titlePlaceholder}
							autoComplete="off"
							className="h-10 text-[15px] md:text-[15px]"
							required
						/>
					</div>

					<div className="flex flex-col gap-2">
						<div className="flex items-baseline justify-between gap-4">
							<Label htmlFor="content">{t.newPassage.fieldPassage}</Label>
							<span className="text-[13px] leading-5 text-muted-foreground tabular-nums">
								{content.length.toLocaleString("en-US")} /{" "}
								{MAX_CONTENT_LENGTH.toLocaleString("en-US")}
							</span>
						</div>
						<Textarea
							id="content"
							lang="en"
							value={content}
							onChange={(event) => setContent(event.target.value)}
							maxLength={MAX_CONTENT_LENGTH}
							placeholder={t.newPassage.contentPlaceholder}
							spellCheck={false}
							className="min-h-[360px] resize-y p-4 font-serif text-[18px] leading-8 md:text-[18px]"
							required
						/>
					</div>

					<div className="flex items-center gap-2">
						<Button
							type="submit"
							size="lg"
							className="px-4"
							disabled={!canSave}
						>
							{isSaving ? t.newPassage.saving : t.newPassage.save}
						</Button>
						<Button
							asChild
							variant="ghost"
							size="lg"
							className="px-4 text-subtle"
						>
							<Link to="/">{t.newPassage.cancel}</Link>
						</Button>
					</div>
				</form>

				<aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:max-h-[calc(100vh-64px)] lg:self-start">
					<div className="flex flex-col gap-1">
						<h2 className="text-[15px] leading-[22px] font-medium">
							{t.newPassage.splitTitle}
						</h2>
						<p
							className={`text-[14px] leading-5 ${
								tooManySentences ? "text-destructive" : "text-subtle"
							}`}
						>
							{sentences.length === 0
								? t.newPassage.splitHint
								: tooManySentences
									? t.newPassage.tooMany(sentences.length, MAX_SENTENCES)
									: t.newPassage.sentences(sentences.length)}
						</p>
					</div>
					{sentences.length > 0 && (
						<ol
							lang="en"
							className="flex flex-col overflow-y-auto rounded-xl border bg-card"
						>
							{sentences.map((sentence, index) => (
								<li
									// The list is rebuilt from the text on every change; order is its identity.
									// biome-ignore lint/suspicious/noArrayIndexKey: derived list without stable ids
									key={index}
									className="grid grid-cols-[32px_1fr] gap-x-2 border-b px-4 py-3 last:border-b-0"
								>
									<span className="text-[13px] leading-6 text-muted-foreground tabular-nums">
										{index + 1}
									</span>
									<span className="font-serif text-[15px] leading-6 text-foreground">
										{sentence.text}
									</span>
								</li>
							))}
						</ol>
					)}
				</aside>
			</div>
		</div>
	);
}
