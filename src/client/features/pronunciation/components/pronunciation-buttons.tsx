"use client";

import { Volume2 } from "lucide-react";
import { cn } from "@/client/lib/utils";
import { ACCENTS, type Accent } from "@/shared/dictionary/pronunciation-schema";
import { usePronunciation } from "../hooks/use-pronunciation";

const ACCENT_LABEL: Record<Accent, { short: string; long: string }> = {
  uk: { short: "UK", long: "giọng Anh" },
  us: { short: "US", long: "giọng Mỹ" },
};

/**
 * A UK and a US button, each with its IPA. An accent with no recording and
 * no device voice is dimmed. `fallbackIpa` is shown when the source has no IPA
 * for either accent.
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
  const { data, isSilent, play } = usePronunciation(term);

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {ACCENTS.map((accent) => {
        const voice = data?.[accent];
        const ipa = voice?.ipa ?? (data && !data.uk.ipa && !data.us.ipa ? fallbackIpa : null);
        const silent = isSilent(accent);
        return (
          <button
            key={accent}
            type="button"
            onClick={() => play(accent)}
            disabled={silent}
            title={silent ? "Từ này chưa có âm thanh" : undefined}
            aria-label={`Nghe ${ACCENT_LABEL[accent].long}${silent ? " (chưa có âm thanh)" : ""}`}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-[13px] text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Volume2 className="size-3.5 shrink-0 text-primary" />
            <span className="font-bold">{ACCENT_LABEL[accent].short}</span>
            {ipa && <span className="font-mono text-[12px] text-muted-foreground">/{ipa}/</span>}
          </button>
        );
      })}
    </div>
  );
}
