/** JSON fetch shared by the word data sources. Only the looked-up word is ever sent to them. */

const USER_AGENT = "passage-reader/0.1 (dictionary lookup)";
const REQUEST_TIMEOUT_MS = 8_000;

/** Returns the parsed body, or null when the source has no entry (404). Throws on other errors. */
export async function fetchJson(url: string): Promise<unknown | null> {
	const response = await fetch(url, {
		headers: { accept: "application/json", "user-agent": USER_AGENT },
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	});
	if (response.status === 404) return null;
	if (!response.ok) {
		throw new Error(`Word data request failed with status ${response.status}`);
	}
	return response.json();
}
