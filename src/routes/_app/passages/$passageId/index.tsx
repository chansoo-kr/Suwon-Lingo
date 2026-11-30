import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ArrowLeft,
	Ellipsis,
	Pencil,
	Share2,
	Square,
	Trash2,
	Volume2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PassageReader } from "@/components/passage-reader";
import { ShareDialog } from "@/components/share-dialog";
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
import { useI18n } from "@/lib/i18n/context";
import { canSpeak, speak, stopSpeaking } from "@/lib/speech";

export const Route = createFileRoute("/_app/passages/$passageId/")({
	loader: ({ params }) => getPassage({ data: { id: params.passageId } }),
	component: PassagePage,
});

function PassagePage() {
	const { t, formatDate } = useI18n();
	const passage = Route.useLoaderData();
	const router = useRouter();
	const deleteFn = useServerFn(deletePassage);

	const [savedForms, setSavedForms] = useState(
		() => new Set(passage.savedForms),
	);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const [shareToken, setShareToken] = useState(passage.shareToken);
	const [sharing, setSharing] = useState(false);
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
			toast.error(t.passage.deleteFailed);
		}
	};

	const completed = passage.sentences.filter(
		(sentence) => sentence.completed,
	).length;

	return (
		<div className="flex flex-col gap-8">
			<header className="flex flex-col gap-4">
				<Link
					to="/"
					className="-ml-1 flex h-7 w-fit items-center gap-1.5 rounded-md px-1 text-[14px] text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
				>
					<ArrowLeft className="size-4" strokeWidth={1.5} />
					{t.passage.back}
				</Link>
				<div className="flex flex-wrap items-end justify-between gap-4">
					<div className="flex min-w-0 flex-col gap-2">
						<h1 className="font-serif text-[36px] leading-[1.15] font-medium break-words text-foreground">
							{passage.title}
						</h1>
						<p className="text-[14px] leading-5 text-subtle">
							{t.passage.meta(passage.sentences.length, completed)} ·{" "}
							<time dateTime={passage.createdAt} suppressHydrationWarning>
								{t.passage.added(formatDate(passage.createdAt))}
							</time>
							{shareToken && ` · ${t.share.status}`}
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
								<span className="max-sm:sr-only">
									{isReading ? t.passage.stop : t.passage.listen}
								</span>
							</Button>
						)}
						<Button
							variant="outline"
							size="lg"
							className="px-3"
							onClick={() => setSharing(true)}
						>
							<Share2 strokeWidth={1.5} />
							<span className="max-sm:sr-only">{t.share.action}</span>
						</Button>
						<Button asChild size="lg" className="px-4">
							<Link
								to="/passages/$passageId/practice"
								params={{ passageId: passage.id }}
							>
								{t.passage.practice}
							</Link>
						</Button>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon-lg"
									aria-label={t.passage.more}
								>
									<Ellipsis strokeWidth={1.5} />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem asChild>
									<Link
										to="/passages/$passageId/edit"
										params={{ passageId: passage.id }}
									>
										<Pencil strokeWidth={1.5} />
										{t.passage.edit}
									</Link>
								</DropdownMenuItem>
								<DropdownMenuItem
									variant="destructive"
									onSelect={() => setConfirmingDelete(true)}
								>
									<Trash2 strokeWidth={1.5} />
									{t.passage.delete}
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
								{t.passage.tapTitle}
							</h2>
							<p className="text-[14px] leading-[22px] break-keep text-subtle">
								{t.passage.tapBefore}
								<span className="marked text-foreground">
									{t.passage.tapMarked}
								</span>
								{t.passage.tapAfter}
							</p>
						</div>
					}
				/>
			</div>

			<ShareDialog
				passageId={passage.id}
				token={shareToken}
				onTokenChange={setShareToken}
				open={sharing}
				onOpenChange={setSharing}
			/>

			<AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t.passage.deleteTitle}</AlertDialogTitle>
						<AlertDialogDescription>
							{t.passage.deleteBody(passage.title, passage.sentences.length)}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t.passage.keep}</AlertDialogCancel>
						<AlertDialogAction variant="destructive" onClick={handleDelete}>
							{t.passage.delete}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
