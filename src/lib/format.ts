const dateFormat = new Intl.DateTimeFormat("en-US", {
	year: "numeric",
	month: "short",
	day: "numeric",
});

const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "always" });

/** "Nov 27, 2026" */
export function formatDate(iso: string): string {
	return dateFormat.format(new Date(iso));
}

/** "in 10 minutes", "in 3 days". Past dates read as "now". */
export function formatDueIn(iso: string, from: number = Date.now()): string {
	const minutes = Math.round((new Date(iso).getTime() - from) / 60_000);
	if (minutes <= 0) return "now";
	if (minutes < 60) return relativeFormat.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (hours < 24) return relativeFormat.format(hours, "hour");
	return relativeFormat.format(Math.round(hours / 24), "day");
}

/** "1 sentence", "12 sentences" */
export function plural(count: number, noun: string): string {
	return `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;
}
