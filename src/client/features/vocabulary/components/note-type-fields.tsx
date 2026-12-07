import { NOTE_TYPES, type NoteType } from "@/shared/vocabulary/note-type";
import { FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import { NOTE_TYPE_LABEL, noteTypeFits } from "../lib/note-type-labels";

/** Picks a word's note type. */
export function NoteTypeFields({
  value,
  onChange,
  term,
  sentence,
}: {
  value: NoteType;
  onChange: (value: NoteType) => void;
  term: string;
  sentence: string;
}) {
  const fits = noteTypeFits(value, term, sentence);

  return (
    <div className="flex flex-col gap-1.5">
      <label className={FIELD_LABEL}>
        Kiểu thẻ
        <select
          className={SELECT_CLASS}
          value={value}
          onChange={(e) => onChange(e.target.value as NoteType)}
        >
          {NOTE_TYPES.map((type) => (
            <option key={type} value={type}>
              {NOTE_TYPE_LABEL[type]}
            </option>
          ))}
        </select>
      </label>
      {!fits && (
        <p className="text-xs font-semibold text-danger" role="alert">
          Câu ví dụ phải có chứa từ để làm thẻ điền từ.
        </p>
      )}
    </div>
  );
}
