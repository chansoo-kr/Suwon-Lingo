import { useServerFn } from "@tanstack/react-start";
import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { sharePassage, unsharePassage } from "@/functions/sharing";
import { useI18n } from "@/lib/i18n/context";

interface ShareDialogProps {
	passageId: string;
	/** Token of the passage's link, or null while it is not shared. */
	token: string | null;
	onTokenChange: (token: string | null) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * Turns a passage's share link on and off. Creating the link is a separate, explicit step, so
 * opening the dialog never makes a private passage readable.
 */
export function ShareDialog({
	passageId,
	token,
	onTokenChange,
	open,
	onOpenChange,
}: ShareDialogProps) {
	const { t } = useI18n();
	const shareFn = useServerFn(sharePassage);
	const unshareFn = useServerFn(unsharePassage);
	const [pending, setPending] = useState(false);

	const create = async () => {
		setPending(true);
		try {
			const result = await shareFn({ data: { id: passageId } });
			onTokenChange(result.token);
		} catch {
			toast.error(t.share.createFailed);
		} finally {
			setPending(false);
		}
	};

	const stop = async () => {
		setPending(true);
		try {
			await unshareFn({ data: { id: passageId } });
			onTokenChange(null);
		} catch {
			toast.error(t.share.stopFailed);
		} finally {
			setPending(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				closeLabel={t.share.close}
				className="sm:max-w-md"
				// Start on Copy link when there is one. The link field would otherwise take the focus
				// and select itself.
				onOpenAutoFocus={(event) => {
					const content = event.currentTarget as HTMLElement | null;
					const action = content?.querySelector<HTMLElement>("[data-primary]");
					if (!action) return;
					event.preventDefault();
					action.focus();
				}}
			>
				<DialogHeader className="pr-8">
					<DialogTitle className="leading-6">{t.share.title}</DialogTitle>
					<DialogDescription className="leading-5 break-keep text-subtle">
						{token ? t.share.onBody : t.share.offBody}
					</DialogDescription>
				</DialogHeader>

				{token && <ShareLink token={token} />}

				{token ? (
					<DialogFooter className="flex-row items-center justify-between gap-3 sm:justify-between">
						<p className="flex-1 text-[13px] leading-5 break-keep text-muted-foreground">
							{t.share.stopNote}
						</p>
						<Button
							variant="destructive"
							size="lg"
							className="shrink-0 px-3"
							disabled={pending}
							onClick={stop}
						>
							{t.share.stop}
						</Button>
					</DialogFooter>
				) : (
					<DialogFooter>
						<Button
							size="lg"
							className="px-4"
							disabled={pending}
							onClick={create}
						>
							{t.share.create}
						</Button>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	);
}

const COPIED_FOR_MS = 2000;

/** The link in a field that selects itself, with a button that copies it. */
function ShareLink({ token }: { token: string }) {
	const { t } = useI18n();
	const inputRef = useRef<HTMLInputElement>(null);
	const copyRef = useRef<HTMLButtonElement>(null);
	const [copied, setCopied] = useState(false);
	// Only rendered inside the open dialog, which exists in the browser only.
	const url = `${window.location.origin}/share/${token}`;

	// A link that was just created replaces the button that had the focus, so hand it on.
	useEffect(() => {
		copyRef.current?.focus();
	}, []);

	useEffect(() => {
		if (!copied) return;
		const timer = window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
		return () => window.clearTimeout(timer);
	}, [copied]);

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(url);
			setCopied(true);
		} catch {
			// Clipboard access can be refused; leave the link selected so it can be copied by hand.
			inputRef.current?.select();
			toast.error(t.share.copyFailed);
		}
	};

	return (
		<div className="flex gap-2">
			<Input
				ref={inputRef}
				readOnly
				value={url}
				aria-label={t.share.linkLabel}
				onFocus={(event) => event.currentTarget.select()}
				className="h-9 flex-1 bg-muted text-[14px] text-subtle md:text-[14px]"
			/>
			<Button
				ref={copyRef}
				data-primary
				size="lg"
				className="min-w-[116px] px-3"
				onClick={copy}
			>
				{copied ? <Check strokeWidth={1.5} /> : <Copy strokeWidth={1.5} />}
				<span aria-live="polite">{copied ? t.share.copied : t.share.copy}</span>
			</Button>
		</div>
	);
}
