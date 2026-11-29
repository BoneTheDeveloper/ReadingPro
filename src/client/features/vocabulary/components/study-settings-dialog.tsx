"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { cn } from "@/client/lib/utils";
import {
  DAILY_NEW_LIMIT_MAX,
  DAILY_REVIEW_LIMIT_MAX,
  STUDY_SETTINGS_DEFAULT,
  type StudyLevel,
  type StudySettings,
} from "@/shared/vocabulary/settings-schema";
import { useUpdateStudySettingsMutation } from "../api/mutations";
import { vocabularyQueries } from "../api/queries";
import { CHECKBOX_CLASS, FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";

const LEVELS: Array<{ value: StudyLevel; label: string; hint: string }> = [
  { value: "light", label: "Nhẹ", hint: "Ít thẻ ôn" },
  { value: "normal", label: "Vừa", hint: "Khuyên dùng" },
  { value: "deep", label: "Kỹ", hint: "Nhớ chắc nhất" },
];

const HEADING = "text-sm font-extrabold text-foreground";
const SECTION = "flex flex-col gap-2.5 border-t border-border pt-3.5";

/** The study settings, shared by every deck. */
export function StudySettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useQuery(vocabularyQueries.settings()).data;
  return (
    <Modal title="Cài đặt học" onClose={onClose} className="sm:max-w-lg">
      {settings ? (
        <SettingsForm initial={settings} onClose={onClose} />
      ) : (
        <Loader2 className="mx-auto my-8 size-5 animate-spin text-ink-3" />
      )}
    </Modal>
  );
}

const limit = (value: string, max: number) =>
  Math.min(max, Math.max(0, Math.trunc(Number(value)) || 0));

function SettingsForm({ initial, onClose }: { initial: StudySettings; onClose: () => void }) {
  const [values, setValues] = useState(initial);
  const update = useUpdateStudySettingsMutation();
  const set = <K extends keyof StudySettings>(key: K, value: StudySettings[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(values, {
          onSuccess: () => {
            toast.success("Đã lưu cài đặt");
            onClose();
          },
        });
      }}
    >
      <div className="flex flex-col gap-2.5">
        <h3 className={HEADING}>Mỗi ngày</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className={FIELD_LABEL}>
            Số từ mới
            <Input
              type="number"
              min={0}
              max={DAILY_NEW_LIMIT_MAX}
              value={values.dailyNewLimit}
              onChange={(e) => set("dailyNewLimit", limit(e.target.value, DAILY_NEW_LIMIT_MAX))}
            />
          </label>
          <label className={FIELD_LABEL}>
            Số thẻ ôn tối đa
            <Input
              type="number"
              min={0}
              max={DAILY_REVIEW_LIMIT_MAX}
              value={values.dailyReviewLimit}
              onChange={(e) => set("dailyReviewLimit", limit(e.target.value, DAILY_REVIEW_LIMIT_MAX))}
            />
          </label>
        </div>
      </div>

      <div className={SECTION}>
        <h3 className={HEADING}>Thứ tự học</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className={FIELD_LABEL}>
            Từ mới theo
            <select
              className={SELECT_CLASS}
              value={values.newCardOrder}
              onChange={(e) => set("newCardOrder", e.target.value as StudySettings["newCardOrder"])}
            >
              <option value="saved">Ngày lưu, cũ trước</option>
              <option value="random">Ngẫu nhiên</option>
            </select>
          </label>
          <label className={FIELD_LABEL}>
            Học trước
            <select
              className={SELECT_CLASS}
              value={values.studyOrder}
              onChange={(e) => set("studyOrder", e.target.value as StudySettings["studyOrder"])}
            >
              <option value="reviewFirst">Thẻ cần ôn</option>
              <option value="newFirst">Từ mới</option>
              <option value="mixed">Xen kẽ cả hai</option>
            </select>
          </label>
        </div>
      </div>

      <div className={SECTION}>
        <h3 className={HEADING}>Mức độ ôn tập</h3>
        <div role="radiogroup" aria-label="Mức độ ôn tập" className="grid grid-cols-3 gap-2">
          {LEVELS.map((level) => (
            <label
              key={level.value}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-[8px] border border-border px-3 py-2.5",
                values.level === level.value && "border-primary bg-primary/5",
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                <input
                  type="radio"
                  name="level"
                  className="m-0 accent-[var(--primary)]"
                  checked={values.level === level.value}
                  onChange={() => set("level", level.value)}
                />
                {level.label}
              </span>
              <span className="text-xs text-ink-3">{level.hint}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-ink-3">Ôn kỹ hơn thì nhớ chắc hơn nhưng mỗi ngày phải ôn nhiều thẻ hơn.</p>
      </div>

      <div className={SECTION}>
        <h3 className={HEADING}>Âm thanh</h3>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input type="checkbox" className={CHECKBOX_CLASS} checked={values.autoSpeak} onChange={(e) => set("autoSpeak", e.target.checked)} />
          Tự đọc từ khi hiện thẻ
        </label>
      </div>

      <ModalActions
        confirm="Lưu"
        onClose={onClose}
        pending={update.isPending}
        extra={
          <Button type="button" variant="ghost" size="sm" onClick={() => setValues(STUDY_SETTINGS_DEFAULT)} className="h-9 rounded-[8px]">
            Khôi phục mặc định
          </Button>
        }
      />
    </form>
  );
}
