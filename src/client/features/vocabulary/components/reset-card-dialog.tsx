"use client";

import { useState } from "react";
import { CHECKBOX_CLASS } from "../lib/field-classes";
import { Modal, ModalActions } from "./modal";

export type ResetChoice = { restorePosition: boolean; resetCounts: boolean };

export function ResetCardDialog({
  onConfirm,
  onClose,
}: {
  onConfirm: (choice: ResetChoice) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState<ResetChoice>({ restorePosition: true, resetCounts: false });
  const option = (key: keyof ResetChoice, label: string) => (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
      <input
        type="checkbox"
        className={`${CHECKBOX_CLASS} mt-0.5`}
        checked={choice[key]}
        onChange={(event) => setChoice({ ...choice, [key]: event.target.checked })}
      />
      {label}
    </label>
  );

  return (
    <Modal title="Đặt lại thẻ" onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(choice);
          onClose();
        }}
      >
        {option("restorePosition", "Khôi phục vị trí ban đầu trong hàng thẻ mới nếu có thể")}
        {option("resetCounts", "Đặt lại số lần ôn và số lần quên")}
        <ModalActions confirm="Đặt lại" onClose={onClose} />
      </form>
    </Modal>
  );
}
