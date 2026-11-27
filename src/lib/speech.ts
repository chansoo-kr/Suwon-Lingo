/** Text to speech through the browser's built-in voices. No audio leaves the device. */

export function canSpeak(): boolean {
	return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, options: { rate?: number } = {}): void {
	if (!canSpeak()) return;
	const utterance = new SpeechSynthesisUtterance(text);
	utterance.lang = "en-US";
	utterance.rate = options.rate ?? 0.95;
	window.speechSynthesis.cancel();
	window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
	if (canSpeak()) window.speechSynthesis.cancel();
}
