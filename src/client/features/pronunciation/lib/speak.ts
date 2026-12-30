// Plays a word: a real speaker's recording when there is one, else the
// browser's own speech in the accent asked for.
import type { Accent, Voice } from "@/shared/dictionary/pronunciation-schema";

const LANG: Record<Accent, string> = { uk: "en-GB", us: "en-US" };

const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

const accentVoice = (accent: Accent) =>
  canSpeak()
    ? window.speechSynthesis.getVoices().find((voice) => voice.lang.replace("_", "-") === LANG[accent])
    : undefined;

function speakWithBrowser(text: string, accent: Accent): void {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG[accent];
  utterance.voice = accentVoice(accent) ?? null;
  synth.cancel();
  synth.speak(utterance);
}

let playing: HTMLAudioElement | null = null;

export function speak(text: string, accent: Accent, voice?: Voice | null): void {
  playing?.pause();
  playing = null;
  if (!voice?.audioUrl) return speakWithBrowser(text, accent);
  if (canSpeak()) window.speechSynthesis.cancel();
  const audio = new Audio(voice.audioUrl);
  playing = audio;
  // A recording that fails to load or is blocked falls back to speech.
  audio.play().catch(() => {
    if (playing === audio) speakWithBrowser(text, accent);
  });
}

/** Whether the device has a voice of its own in this accent. */
export const hasDeviceVoice = (accent: Accent) => !!accentVoice(accent);

/** Browsers load their voices late; tells when the list changes. */
export function onVoicesChange(listener: () => void): () => void {
  if (!canSpeak()) return () => {};
  const synth = window.speechSynthesis;
  synth.addEventListener("voiceschanged", listener);
  return () => synth.removeEventListener("voiceschanged", listener);
}
