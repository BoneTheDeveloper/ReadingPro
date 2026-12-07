"use client";

import { Volume2 } from "lucide-react";
import { cn } from "@/client/lib/utils";
import { ACCENTS, type Accent } from "@/shared/dictionary/pronunciation-schema";
import { canPlay } from "../lib/speak";
import { usePronunciation } from "../hooks/use-pronunciation";

const ACCENT_LABEL: Record<Accent, { short: string; long: string }> = {
  uk: { short: "UK", long: "giọng Anh" },
  us: { short: "US", long: "giọng Mỹ" },
};

/**
 * A UK and a US button, each with its IPA. A word with no recording is read by
 * the browser, and the button says so. `fallbackIpa` is shown when the source
 * has no IPA for either accent.
 */
export function PronunciationButtons({
  term,
  fallbackIpa,
  className,
}: {
  term: string;
  fallbackIpa?: string | null;
  className?: string;
}) {
  const { data, play } = usePronunciation(term);

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {ACCENTS.map((accent) => {
        const voice = data?.[accent];
        if (!canPlay(voice)) return null;
        const ipa = voice?.ipa ?? (data && !data.uk.ipa && !data.us.ipa ? fallbackIpa : null);
        const machine = !!data && !voice?.audioUrl;
        const label = `Nghe ${ACCENT_LABEL[accent].long}${machine ? " (giọng máy)" : ""}`;
        return (
          <button
            key={accent}
            type="button"
            onClick={() => play(accent)}
            aria-label={label}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-[13px] text-foreground"
          >
            <Volume2 className="size-3.5 shrink-0 text-primary" />
            <span className="font-bold">{ACCENT_LABEL[accent].short}</span>
            {ipa && <span className="font-mono text-[12px] text-muted-foreground">/{ipa}/</span>}
            {machine && <span className="text-[11px] text-ink-3">máy</span>}
          </button>
        );
      })}
    </div>
  );
}
