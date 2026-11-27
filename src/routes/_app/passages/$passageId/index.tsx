import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Ellipsis, Square, Trash2, Volume2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PassageReader } from "@/components/passage-reader";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWordLookup, WordPanel } from "@/components/word-card";
import { deletePassage, getPassage } from "@/functions/passages";
import { formatDate, plural } from "@/lib/format";
import { canSpeak, speak, stopSpeaking } from "@/lib/speech";

export const Route = createFileRoute("/_app/passages/$passageId/")({
	loader: ({ params }) => getPassage({ data: { id: params.passageId } }),
	component: PassagePage,
});

function PassagePage() {
	const passage = Route.useLoaderData();
	const router = useRouter();
	const deleteFn = useServerFn(deletePassage);

	const [savedForms, setSavedForms] = useState(
		() => new Set(passage.savedForms),
	);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [isReading, setIsReading] = useState(false);
	const [speechReady, setSpeechReady] = useState(false);

	// Speech support is only known in the browser; decide after mount to keep hydration stable.
	useEffect(() => {
		setSpeechReady(canSpeak());
		return () => stopSpeaking();
	}, []);

	const handleSavedChange = useCallback((form: string, saved: boolean) => {
		setSavedForms((current) => {
			if (current.has(form) === saved) return current;
			const next = new Set(current);
			if (saved) next.add(form);
			else next.delete(form);
			return next;
		});
	}, []);

	const controller = useWordLookup({ onSavedChange: handleSavedChange });

	const toggleReading = () => {
		if (isReading) {
			stopSpeaking();
			setIsReading(false);
			return;
		}
		speak(passage.sentences.map((sentence) => sentence.text).join(" "));
		setIsReading(true);
	};

	const handleDelete = async () => {
		try {
			await deleteFn({ data: { id: passage.id } });
			await router.navigate({ to: "/" });
		} catch {
			toast.error("Could not delete the passage");
		}
	};

	const practiced = passage.sentences.filter(
		(sentence) => sentence.reviews > 0,
	).length;

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-4">
				<Link
					to="/"
					className="-ml-1 flex h-7 w-fit items-center gap-1.5 rounded-md px-1 text-[14px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
				>
					<ArrowLeft className="size-4" strokeWidth={1.5} />
					Library
				</Link>
				<div className="flex flex-wrap items-end justify-between gap-4">
					<div className="flex min-w-0 flex-col gap-2">
						<h1 className="font-serif text-[36px] leading-[1.15] font-medium break-words text-foreground">
							{passage.title}
						</h1>
						<p className="text-[14px] leading-5 text-subtle">
							{plural(passage.sentences.length, "sentence")} · {practiced}{" "}
							practiced ·{" "}
							<time dateTime={passage.createdAt} suppressHydrationWarning>
								added {formatDate(passage.createdAt)}
							</time>
						</p>
					</div>
					<div className="flex items-center gap-2">
						{speechReady && (
							<Button
								variant="outline"
								size="lg"
								className="px-3"
								onClick={toggleReading}
							>
								{isReading ? (
									<Square strokeWidth={1.5} />
								) : (
									<Volume2 strokeWidth={1.5} />
								)}
								{isReading ? "Stop" : "Listen"}
							</Button>
						)}
						<Button asChild size="lg" className="px-4">
							<Link
								to="/passages/$passageId/practice"
								params={{ passageId: passage.id }}
							>
								Practice sentences
							</Link>
						</Button>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon-lg"
									aria-label="More actions"
								>
									<Ellipsis strokeWidth={1.5} />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem
									variant="destructive"
									onSelect={() => setConfirmingDelete(true)}
								>
									<Trash2 strokeWidth={1.5} />
									Delete passage
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</div>
				</div>
			</header>

			<div className="flex items-start gap-12">
				<div className="min-w-0 flex-1">
					<PassageReader
						sentences={passage.sentences}
						savedForms={savedForms}
						selection={controller.selection}
						onSelect={controller.select}
					/>
				</div>
				<WordPanel
					controller={controller}
					placeholder={
						<div className="flex flex-col gap-2">
							<h2 className="text-[15px] leading-[22px] font-medium">
								Tap a word
							</h2>
							<p className="text-[14px] leading-[22px] text-subtle">
								Its meaning, origin, synonyms and antonyms open here. Words you
								look up are saved to your vocabulary and stay{" "}
								<span className="marked text-foreground">marked</span> in the
								text.
							</p>
						</div>
					}
				/>
			</div>

			<AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete this passage?</AlertDialogTitle>
						<AlertDialogDescription>
							“{passage.title}” and the review progress of its{" "}
							{plural(passage.sentences.length, "sentence")} will be removed.
							Words you saved from it stay in your vocabulary.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep it</AlertDialogCancel>
						<AlertDialogAction variant="destructive" onClick={handleDelete}>
							Delete passage
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
