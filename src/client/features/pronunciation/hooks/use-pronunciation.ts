import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Accent } from "@/shared/dictionary/pronunciation-schema";
import { pronunciationQueries } from "../api/queries";
import { hasDeviceVoice, onVoicesChange, speak } from "../lib/speak";

const noVoice = () => false;

/** The word's pronunciation, whether each accent can be heard, and a way to play it. */
export function usePronunciation(term: string) {
  const { data, isPending } = useQuery(pronunciationQueries.term(term));
  const deviceVoice: Record<Accent, boolean> = {
    uk: useSyncExternalStore(onVoicesChange, () => hasDeviceVoice("uk"), noVoice),
    us: useSyncExternalStore(onVoicesChange, () => hasDeviceVoice("us"), noVoice),
  };
  return {
    data,
    /** Known to have neither a recording nor a device voice; false while still loading. */
    isSilent: (accent: Accent) => !isPending && !data?.[accent].audioUrl && !deviceVoice[accent],
    play: (accent: Accent) => speak(term, accent, data?.[accent]),
  };
}
