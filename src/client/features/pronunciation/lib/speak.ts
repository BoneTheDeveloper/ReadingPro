// Plays a word: a real speaker's recording when there is one, else the
// browser's own speech in the accent asked for.
import type { Accent, Voice } from "@/shared/dictionary/pronunciation-schema";

const LANG: Record<Accent, string> = { uk: "en-GB", us: "en-US" };

const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Browser speech. Voices load late in some browsers; `lang` alone still picks one then. */
function speakWithBrowser(text: string, accent: Accent): void {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG[accent];
  utterance.voice = synth.getVoices().find((voice) => voice.lang.replace("_", "-") === LANG[accent]) ?? null;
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

/** Whether the word can be heard at all in this accent. */
export const canPlay = (voice?: Voice | null) => !!voice?.audioUrl || canSpeak();
