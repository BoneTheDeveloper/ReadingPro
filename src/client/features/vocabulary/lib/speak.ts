// Pronunciation through the browser's built-in speech synthesis.
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(text: string): void {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  // Voices load late in some browsers; `lang` alone still picks an English one then.
  utterance.voice = synth.getVoices().find((voice) => voice.lang.replace("_", "-") === "en-US") ?? null;
  synth.cancel();
  synth.speak(utterance);
}
