import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { createContext, useCallback, useContext, useMemo } from "react";
import { setLocale as setLocaleFn } from "@/functions/locale";
import { DEFAULT_LOCALE, MESSAGES, type Messages } from "@/lib/i18n/messages";
import { localeQuery } from "@/lib/queries";
import type { Locale } from "@/lib/types";

interface I18nValue {
	locale: Locale;
	/** The interface text for the current language. */
	t: Messages;
	/** "Nov 27, 2026" or "2026년 11월 27일" */
	formatDate: (iso: string) => string;
}

const DATE_LOCALES: Record<Locale, string> = { en: "en-US", ko: "ko-KR" };

function createValue(locale: Locale): I18nValue {
	const dateFormat = new Intl.DateTimeFormat(DATE_LOCALES[locale], {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
	return {
		locale,
		t: MESSAGES[locale],
		formatDate: (iso) => dateFormat.format(new Date(iso)),
	};
}

const I18nContext = createContext<I18nValue>(createValue(DEFAULT_LOCALE));

export function I18nProvider({
	locale,
	children,
}: {
	locale: Locale;
	children: React.ReactNode;
}) {
	const value = useMemo(() => createValue(locale), [locale]);
	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
	return useContext(I18nContext);
}

/**
 * Switches the interface language. The choice is stored in a cookie so the server renders the
 * same language on the next visit.
 */
export function useSetLocale() {
	const queryClient = useQueryClient();
	const router = useRouter();
	const save = useServerFn(setLocaleFn);

	return useCallback(
		async (locale: Locale) => {
			await save({ data: { locale } });
			queryClient.setQueryData(localeQuery.queryKey, locale);
			// The root route reads the language again and every page re-renders with it.
			await router.invalidate();
		},
		[queryClient, router, save],
	);
}
