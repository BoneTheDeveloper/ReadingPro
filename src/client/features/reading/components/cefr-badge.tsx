import type { CEFRLevel } from "@/shared/enums";
import { Badge, type BadgeVariant } from "@/client/components/ui/badge";

const CEFR_BADGE_VARIANT = {
  A1: "cefrA1",
  A2: "cefrA2",
  B1: "cefrB1",
  B2: "cefrB2",
  C1: "cefrC1",
  C2: "cefrC2",
} as const satisfies Record<CEFRLevel, BadgeVariant>;

/** The level the learner asked for, not a measurement of the passage. */
export function CefrBadge({
  level,
  className,
}: {
  level: CEFRLevel;
  className?: string;
}) {
  return (
    <Badge
      variant={CEFR_BADGE_VARIANT[level]}
      className={className}
    >
      Mục tiêu: {level}
    </Badge>
  );
}
