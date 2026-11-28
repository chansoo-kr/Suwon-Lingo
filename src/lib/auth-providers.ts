/**
 * OAuth providers offered on the sign-in page, in the order their buttons appear.
 *
 * Sign-in is OAuth only. A provider with `enabled: false` is rendered as an inactive button and
 * rejected by the server. Each enabled provider must also be enabled in Supabase (dashboard, or
 * `supabase/config.jsonc` for the local stack).
 */
export const AUTH_PROVIDERS: Record<
	"discord" | "google",
	{ label: string; enabled: boolean }
> = {
	discord: { label: "Discord", enabled: true },
	google: { label: "Google", enabled: true },
};

export type AuthProviderId = keyof typeof AUTH_PROVIDERS;

export const AUTH_PROVIDER_IDS = Object.keys(
	AUTH_PROVIDERS,
) as AuthProviderId[];
