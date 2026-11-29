import { AppError } from "@/server/lib/errors";
import { findUserSettings, updateStudySettings } from "@/server/modules/user-settings";
import {
  RETENTION_BY_LEVEL,
  type StudyLevel,
  type StudySettings,
  type StudySettingsUpdate,
} from "@/shared/vocabulary/settings-schema";

type Row = NonNullable<Awaited<ReturnType<typeof findUserSettings>>>;

function toStudySettings(row: Row | null): StudySettings {
  if (!row) throw new AppError("auth.required", "User not found");
  const level = (Object.keys(RETENTION_BY_LEVEL) as StudyLevel[]).find(
    (key) => RETENTION_BY_LEVEL[key] === row.desiredRetention,
  );
  return {
    dailyNewLimit: row.dailyNewLimit,
    dailyReviewLimit: row.dailyReviewLimit,
    newCardOrder: row.newCardOrder,
    studyOrder: row.studyOrder,
    level: level ?? "normal",
    autoSpeak: row.autoSpeak,
  };
}

export async function getStudySettingsForUser(userId: string): Promise<StudySettings> {
  return toStudySettings(await findUserSettings(userId));
}

export async function updateStudySettingsForUser(
  userId: string,
  { level, ...fields }: StudySettingsUpdate,
): Promise<StudySettings> {
  return toStudySettings(
    await updateStudySettings(userId, {
      ...fields,
      desiredRetention: level && RETENTION_BY_LEVEL[level],
    }),
  );
}
