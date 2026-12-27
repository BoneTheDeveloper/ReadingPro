import { Badge, type BadgeVariant } from "@/client/components/ui/badge";
import type { CEFRLevel } from "@/shared/enums";
import { cefrBand } from "@/shared/passage/schema";

const BADGE_VARIANT = {
  A1: "cefrA",
  A2: "cefrA",
  B1: "cefrB",
  B2: "cefrB",
  C1: "cefrC",
  C2: "cefrC",
} as const satisfies Record<CEFRLevel, BadgeVariant>;

/** How difficult the passage is to read, rated by AI after it was written. */
export function CefrBadge({ level, className }: { level: CEFRLevel; className?: string }) {
  return (
    <Badge variant={BADGE_VARIANT[level]} className={className}>
      {cefrBand(level)}
    </Badge>
  );
}
