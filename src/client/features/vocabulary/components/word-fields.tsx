import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import type { PartOfSpeech } from "@/shared/enums";
import { FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import type { WordDraft } from "../lib/word-draft";
import { POS_OPTIONS } from "../lib/part-of-speech";

export function WordFields({
  draft,
  onChange,
  children,
}: {
  draft: WordDraft;
  onChange: (draft: WordDraft) => void;
  /** Extra fields placed beside the part of speech. */
  children?: React.ReactNode;
}) {
  const set = (fields: Partial<WordDraft>) => onChange({ ...draft, ...fields });
  return (
    <>
      <label className={FIELD_LABEL}>
        Từ
        <Input value={draft.term} maxLength={80} onChange={(e) => set({ term: e.target.value })} className="font-bold" />
      </label>
      <label className={FIELD_LABEL}>
        Nghĩa
        <Input value={draft.translation} maxLength={200} onChange={(e) => set({ translation: e.target.value })} />
      </label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2.5">
        <label className={FIELD_LABEL}>
          Loại từ
          <select
            className={SELECT_CLASS}
            value={draft.partofSpeech}
            onChange={(e) => set({ partofSpeech: e.target.value as PartOfSpeech })}
          >
            {POS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {children}
      </div>
      <label className={FIELD_LABEL}>
        Câu ví dụ
        <Textarea rows={3} className="rounded-[6px]" value={draft.contextSentence} maxLength={1000} onChange={(e) => set({ contextSentence: e.target.value })} />
      </label>
    </>
  );
}
