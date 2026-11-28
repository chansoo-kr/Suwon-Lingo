import { createServerFn } from "@tanstack/react-start";
import {
	getCookie,
	getRequestHeader,
	setCookie,
} from "@tanstack/react-start/server";
import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/types";

const LOCALE_COOKIE = "locale";
const ONE_YEAR = 60 * 60 * 24 * 365;

function isLocale(value: unknown): value is Locale {
	return LOCALES.includes(value as Locale);
}

/**
 * The interface language for this visitor: their saved choice, otherwise the first language
 * their browser asks for when the app has it, otherwise the default.
 */
export const getLocale = createServerFn({ method: "GET" }).handler(
	async (): Promise<Locale> => {
		const saved = getCookie(LOCALE_COOKIE);
		if (isLocale(saved)) return saved;

		const preferred = (getRequestHeader("accept-language") ?? "")
			.split(",")[0]
			?.trim()
			.slice(0, 2)
			.toLowerCase();
		return isLocale(preferred) ? preferred : DEFAULT_LOCALE;
	},
);

export const setLocale = createServerFn({ method: "POST" })
	.validator((data: unknown) =>
		z.object({ locale: z.enum(LOCALES) }).parse(data),
	)
	.handler(async ({ data }) => {
		setCookie(LOCALE_COOKIE, data.locale, {
			path: "/",
			maxAge: ONE_YEAR,
			sameSite: "lax",
			httpOnly: true,
		});
		return { locale: data.locale };
	});
