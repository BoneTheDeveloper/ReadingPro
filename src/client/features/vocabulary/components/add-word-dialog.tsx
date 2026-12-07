"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import type { PartOfSpeech } from "@/shared/enums";
import { VocabularyInputSchema } from "@/shared/vocabulary/schema";
import { useCreateVocabularyMutation } from "../api/mutations";
import { vocabularySetQueries } from "../api/queries";
import { useDeckSelection } from "../hooks/use-deck-selection";
import { getDuplicates } from "../lib/duplicates";
import { POS_OPTIONS } from "../lib/part-of-speech";
import { DeckPicker } from "./deck-picker";
import { DuplicateWarning } from "./duplicate-warning";
import { FIELD_LABEL, SELECT_CLASS } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";
import { NoteTypeFields } from "./note-type-fields";
import { noteTypeFits } from "../lib/note-type-labels";
import type { NoteType } from "@/shared/vocabulary/note-type";

export function AddWordDialog({ onClose }: { onClose: () => void }) {
  const [term, setTerm] = useState("");
  const [translation, setTranslation] = useState("");
  const [partofSpeech, setPartOfSpeech] = useState<PartOfSpeech>("NOUN");
  const [sentence, setSentence] = useState("");
  const [setId, setSetId] = useDeckSelection();
  // Null follows the deck's default note type, as the server does.
  const [picked, setPicked] = useState<NoteType | null>(null);
  const sets = useQuery(vocabularySetQueries.list()).data;
  const create = useCreateVocabularyMutation();
  const duplicates = getDuplicates(create.error);

  const deckDefault: NoteType = sets?.find((set) => set.id === setId)?.defaultNoteType ?? "basic";
  const choice: NoteType = picked ?? (noteTypeFits(deckDefault, term, sentence) ? deckDefault : "basic");
  const parsed = VocabularyInputSchema.safeParse({
    term,
    translation,
    partofSpeech,
    contextSentence: sentence.trim() || undefined,
    vocabularySetId: setId,
    ...(picked && { noteType: picked }),
  });
  const valid = parsed.success && noteTypeFits(choice, term, sentence);

  const saved = () => {
    if (parsed.success) toast.success(`Đã thêm “${parsed.data.term}”`);
    onClose();
  };

  return (
    // Closing mid-save would hide a duplicate warning, so wait for the answer.
    <Modal title="Thêm từ" onClose={() => !create.isPending && onClose()} className="sm:max-w-lg">
      <form
        className="flex flex-col gap-3.5"
        // A changed form is a different save, so the old warning no longer applies.
        onChange={() => duplicates && create.reset()}
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed.success && valid && !duplicates) create.mutate(parsed.data, { onSuccess: saved });
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className={FIELD_LABEL}>
            Từ
            <Input value={term} maxLength={80} onChange={(e) => setTerm(e.target.value)} autoFocus autoComplete="off" />
          </label>
          <label className={FIELD_LABEL}>
            Nghĩa
            <Input value={translation} maxLength={200} onChange={(e) => setTranslation(e.target.value)} autoComplete="off" />
          </label>
          <label className={FIELD_LABEL}>
            Loại từ
            <select
              className={SELECT_CLASS}
              value={partofSpeech}
              onChange={(e) => setPartOfSpeech(e.target.value as PartOfSpeech)}
            >
              {POS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={FIELD_LABEL}>
            Bộ
            <DeckPicker value={setId} onChange={setSetId} />
          </label>
        </div>
        <label className={FIELD_LABEL}>
          Câu ví dụ (không bắt buộc)
          <Textarea rows={2} className="rounded-[6px]" value={sentence} maxLength={1000} onChange={(e) => setSentence(e.target.value)} />
        </label>
        <NoteTypeFields value={choice} onChange={setPicked} term={term} sentence={sentence} />

        {duplicates && (
          <DuplicateWarning
            existing={duplicates}
            pending={create.isPending}
            onSaveAnyway={() =>
              create.variables &&
              create.mutate({ ...create.variables, allowDuplicate: true }, { onSuccess: saved })
            }
            onCancel={() => create.reset()}
          />
        )}

        <ModalActions
          confirm="Thêm"
          onClose={onClose}
          disabled={!valid || !!duplicates}
          pending={create.isPending}
        />
      </form>
    </Modal>
  );
}
