import { useQuery } from "@tanstack/react-query";
import type { Accent } from "@/shared/dictionary/pronunciation-schema";
import { pronunciationQueries } from "../api/queries";
import { speak } from "../lib/speak";

/** The word's pronunciation, and a way to play it in either accent. */
export function usePronunciation(term: string) {
  const { data } = useQuery(pronunciationQueries.term(term));
  return {
    data,
    play: (accent: Accent) => speak(term, accent, data?.[accent]),
  };
}
