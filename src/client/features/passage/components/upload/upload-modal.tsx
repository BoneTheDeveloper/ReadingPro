"use client";

import { useState } from "react";
import { AlertCircle, Type, PlayCircle } from "lucide-react";
import { cn } from "@/client/lib/utils";
import { useCreatePassageMutation } from "../../api/mutations";
import { extractPdfText } from "../../lib/pdf-parser";
import { isApiError } from "@/client/lib/api/fetch-json";
import { errorText, getErrorMessage } from "@/client/lib/api/error-message";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Button } from "@/client/components/ui/button";
import { TextInputArea } from "./paste-text-input-area";
import { UploadZone } from "./upload-zone";
import { YouTubeInput } from "./youtube-input";
import { RewriteOptionsPanel } from "./rewrite-options-panel";
import { sourceSizeError } from "../../lib/passage-limits";
import { useIsPro } from "@/client/features/subscription";
import { passageGenerationOptionsSchema, type CreatePassageInput } from "@/shared/passage/schema";

export interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Only failures the user cannot act on from inside the modal reach here, so
  // the workspace can render them above the source list. A rejected source the
  // form can still fix stays inline on that form.
  onClientError?: (title: string, message: string) => void;
}

type InputMode = "file" | "paste-text" | "youtube" | null;

function SourceButton({ icon: Icon, label, desc, onClick, disabled }: {
  icon: React.ElementType; label: string; desc?: string; onClick?: () => void; disabled?: boolean;
}) {
  return (
    <Button variant="outline" onClick={onClick} disabled={disabled} className="h-auto p-4 flex items-center gap-3 justify-start hover:bg-accent">
      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-accent border border-border">
        <Icon className={cn("w-4 h-4", disabled ? "text-muted-foreground" : "text-primary")} />
      </div>
      <div className="text-left">
        <p className={cn("text-sm font-semibold", disabled ? "text-muted-foreground" : "text-foreground")}>{label}</p>
        {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
      </div>
    </Button>
  );
}

export function UploadModal({ isOpen, onClose, onClientError }: UploadModalProps) {
  const [activeMode, setActiveMode] = useState<InputMode>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** The server refused this very source, so sending it again cannot work. */
  const [sourceRejected, setSourceRejected] = useState(false);
  const isPro = useIsPro();
  const [rewriteOptions, setRewriteOptions] = useState(() => passageGenerationOptionsSchema.parse({}));
  const mutation = useCreatePassageMutation();

  const submit = (input: CreatePassageInput) => {
    setSubmitError(null);
    setSourceRejected(false);
    mutation.mutate({ ...input, options: rewriteOptions }, {
      // The mutation writes the new row into the list cache itself, so the
      // modal only has to get out of the way.
      onSuccess: () => {
        handleClose();
      },
      onError: (err) => {
        // A 400 means the source itself is unusable (no subtitles, too short or
        // too long for the plan) — the user fixes that with another source, so
        // keep the modal open with the message. Captions that could not be
        // fetched keep it open too, with the link still there to try again.
        // Anything else is a real failure: hand it to the workspace and close.
        const canRetry = isApiError(err) && err.reason === "youtube.fetch_failed";
        if (canRetry || (isApiError(err) && err.status === 400)) {
          setSubmitError(getErrorMessage(err));
          setSourceRejected(!canRetry);
          return;
        }
        onClientError?.(errorText("upload.failed"), getErrorMessage(err));
        handleClose();
      },
    });
  };

  // Files are checked against the plan's size gate before uploading.
  const submitFile = (input: CreatePassageInput & { text: string }) => {
    const sizeError = sourceSizeError(input.text, isPro);
    if (sizeError) {
      setSubmitError(sizeError);
      return;
    }
    submit(input);
  };

  const handlePdfSelect = async (file: File) => {
    const title = file.name.replace(/\.pdf$/i, "");
    submitFile({ sourceType: "PDF", title, text: await extractPdfText(file) });
  };

  const handleTxtSelect = async (file: File) => {
    const title = file.name.replace(/\.txt$/i, "");
    submitFile({ sourceType: "TEXT", title, text: await file.text() });
  };

  const handleTextSubmit = (text: string) => {
    if (!text.trim()) return;
    submit({ sourceType: "TEXT", title: "Pasted Text", text });
  };

  const handleYouTubeSubmit = (url: string) => {
    if (!url.trim()) return;
    submit({ sourceType: "YOUTUBE", title: "YouTube Video", youtubeUrl: url });
  };

  const handleBack = () => { setActiveMode(null); setSubmitError(null); setSourceRejected(false); };
  const handleClose = () => { handleBack(); onClose(); };
  const handleModeChange = (next: InputMode) => {
    setActiveMode(next);
    setSubmitError(null);
    setSourceRejected(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-xl max-h-[90vh] flex flex-col p-0 gap-0">
        <DialogHeader className="p-5 pb-2 relative">
          <DialogTitle>Thêm nguồn</DialogTitle>
          <button onClick={handleClose} className="absolute right-5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full hover:bg-accent transition-colors" aria-label="Đóng">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18" /><path d="m6 6 12 12" />
            </svg>
          </button>
        </DialogHeader>
        <div className="px-5 pb-5 pt-1 flex-1 overflow-y-auto">
          {/* Above the sources: picking a file uploads at once, so options come first. */}
          <div className="mb-4">
            <RewriteOptionsPanel value={rewriteOptions} onChange={setRewriteOptions} />
          </div>
          {submitError && activeMode !== "youtube" && (
            <p role="alert" className="mb-4 flex items-start gap-2 rounded-[10px] bg-danger-soft px-3 py-2.5 text-[13.5px] text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {submitError}
            </p>
          )}
          {activeMode === null && (
            <>
              <UploadZone onTxtSelect={handleTxtSelect} onPdfSelect={handlePdfSelect} variant="compact" disabled={mutation.isPending} />
              <div className="grid grid-cols-2 gap-3 mt-5">
                <SourceButton icon={PlayCircle} label="YouTube" onClick={() => handleModeChange("youtube")} />
                <SourceButton icon={Type} label="Dán văn bản" onClick={() => handleModeChange("paste-text")} />
              </div>
            </>
          )}
          {activeMode === "paste-text" && (
            <div className="flex flex-col gap-2">
              <Button variant="ghost" onClick={handleBack} className="text-primary text-sm w-fit h-auto py-1 px-2 -ml-2 hover:bg-accent/50">
                &larr; Quay lại nguồn
              </Button>
              <TextInputArea onSubmit={handleTextSubmit} disabled={mutation.isPending} />
            </div>
          )}
          {activeMode === "youtube" && (
            <div className="flex flex-col gap-2">
              <Button variant="ghost" onClick={handleBack} className="text-primary text-sm w-fit h-auto py-1 px-2 -ml-2 hover:bg-accent/50">
                &larr; Quay lại nguồn
              </Button>
              <YouTubeInput
                onSubmit={handleYouTubeSubmit}
                isPending={mutation.isPending}
                isRejected={sourceRejected}
                submitError={submitError}
                onEdit={() => {
                  setSubmitError(null);
                  setSourceRejected(false);
                }}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
