/**
 * OAuth providers offered on the sign-in page.
 *
 * Sign-in is OAuth only. A provider with `enabled: false` is rendered as an inactive button and
 * rejected by the server. To switch Google on later: enable the provider in Supabase (dashboard
 * or `supabase/config.jsonc`) and set `enabled: true` here.
 */
export const AUTH_PROVIDERS = {
	discord: { label: "Discord", enabled: true },
	google: { label: "Google", enabled: false },
} as const;

export type AuthProviderId = keyof typeof AUTH_PROVIDERS;

export const AUTH_PROVIDER_IDS = Object.keys(
	AUTH_PROVIDERS,
) as AuthProviderId[];
