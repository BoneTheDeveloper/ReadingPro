"use client";

import { useState, useMemo } from "react";
import { PlayCircle, Clipboard } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { isValidYouTubeUrl } from "@/shared/passage/youtube-url";
import { MAX_VIDEO_MINUTES } from "@/shared/plan/plans";
import { errorText } from "@/client/lib/api/error-message";

interface YouTubeInputProps {
  onSubmit: (url: string) => void;
  isPending: boolean;
  /** This link was refused; the button waits for a different one. */
  isRejected: boolean;
  submitError?: string | null;
  onEdit?: () => void;
}

export function YouTubeInput({ onSubmit, isPending, isRejected, submitError, onEdit }: YouTubeInputProps) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isUrlFormatValid = useMemo(() => url.trim().length > 0 && isValidYouTubeUrl(url), [url]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      setUrl(text);
      setError(null);
      onEdit?.();
    } catch {}
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUrlFormatValid) {
      setError(errorText("youtube.url_invalid"));
      return;
    }
    setError(null);
    onSubmit(url);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="youtube-url" className="text-sm font-medium">YouTube URL</label>
        <div className="relative">
          <PlayCircle className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            id="youtube-url"
            type="url"
            placeholder="Nhập URL YouTube"
            value={url}
            disabled={isPending}
            onChange={(e) => { setUrl(e.target.value); setError(null); onEdit?.(); }}
            className="pl-10 pr-10"
          />
          <button
            type="button"
            onClick={handlePaste}
            disabled={isPending}
            aria-label="Dán liên kết"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          >
            <Clipboard className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Video cần có phụ đề và dài tối đa {MAX_VIDEO_MINUTES} phút.
        </p>
      </div>
      {(error ?? submitError) && (
        <p role="alert" className="text-sm text-destructive">{error ?? submitError}</p>
      )}
      <Button type="submit" disabled={!isUrlFormatValid || isPending || isRejected} className="w-full">
        {isPending ? "Đang kiểm tra video…" : "Thêm"}
      </Button>
    </form>
  );
}
