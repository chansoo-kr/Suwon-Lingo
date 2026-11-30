import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SHARE_TOKEN_PATTERN } from "@/lib/sharing";
import type { SentenceDraft } from "@/lib/text";
import type { SharedPassage } from "@/lib/types";
import { authMiddleware } from "@/server/auth-middleware";
import {
	getSupabaseServerClient,
	type SupabaseServerClient,
} from "@/server/supabase.server";

const idInput = z.object({ id: z.uuid() });
// The shape is checked in `readShared`, where a malformed token is a dead link, not an error.
const tokenInput = z.object({ token: z.string().max(64) });

/** What the `get_shared_passage` database function returns for a live token. */
interface SharedRow {
	title: string;
	content: string;
	passage_id: string | null;
	sentences: SentenceDraft[];
}

/** Creates the passage's share link, or returns the one it already has. */
export const sharePassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => idInput.parse(data))
	.handler(async ({ context, data }) => {
		// Row level security limits this to the caller's own passages.
		const { data: token, error } = await context.supabase.rpc("share_passage", {
			p_passage_id: data.id,
		});
		if (error || !token) throw new Error("Could not create the link");
		return { token: token as string };
	});

/** Turns the share link off. The same passage gets a different link if it is shared again. */
export const unsharePassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => idInput.parse(data))
	.handler(async ({ context, data }) => {
		const { error } = await context.supabase
			.from("passages")
			.update({ share_token: null })
			.eq("id", data.id);
		if (error) throw new Error("Could not turn the link off");
		return { ok: true };
	});

async function readShared(
	supabase: SupabaseServerClient,
	token: string,
): Promise<SharedRow> {
	if (!SHARE_TOKEN_PATTERN.test(token)) throw notFound();
	const { data, error } = await supabase.rpc("get_shared_passage", {
		p_token: token,
	});
	if (error) throw new Error("Could not load the shared passage");
	// An unknown token and a link that was turned off look the same: there is nothing here.
	if (!data) throw notFound();
	return data as SharedRow;
}

/**
 * The passage behind a share link. This is the only server function that answers without a
 * session: holding the link is what grants access, and it shows the title and text only.
 */
export const getSharedPassage = createServerFn({ method: "GET" })
	.validator((data: unknown) => tokenInput.parse(data))
	.handler(async ({ data }): Promise<SharedPassage> => {
		const shared = await readShared(getSupabaseServerClient(), data.token);
		return {
			title: shared.title,
			sentences: shared.sentences,
			ownPassageId: shared.passage_id,
		};
	});

/**
 * Adds a copy of a shared passage to the caller's library and returns its id. The copy keeps
 * the original's sentence split and starts with no progress. Opening your own link adds nothing
 * and returns the passage you already have.
 */
export const addSharedPassage = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: unknown) => tokenInput.parse(data))
	.handler(async ({ context, data }) => {
		const shared = await readShared(context.supabase, data.token);
		if (shared.passage_id) return { id: shared.passage_id };

		const { data: id, error } = await context.supabase.rpc("create_passage", {
			p_title: shared.title,
			p_content: shared.content,
			p_sentences: shared.sentences,
		});
		if (error || !id) throw new Error("Could not add the passage");
		return { id: id as string };
	});
