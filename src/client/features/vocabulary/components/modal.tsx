import { Loader2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { cn } from "@/client/lib/utils";

/** A dialog with a title; its content decides the form and the buttons. */
export function Modal({
  title,
  onClose,
  className,
  children,
}: {
  title: string;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className={cn("sm:max-w-md rounded-[8px] p-5 gap-4 max-h-[90vh] overflow-y-auto", className)}
      >
        <DialogHeader>
          <DialogTitle className="pr-8 text-base font-extrabold text-foreground wrap-anywhere">
            {title}
          </DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function ModalActions({
  confirm,
  onClose,
  disabled,
  pending,
  destructive,
  extra,
}: {
  confirm: string;
  onClose: () => void;
  disabled?: boolean;
  pending?: boolean;
  destructive?: boolean;
  /** Shown at the other end of the row. */
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
      {extra && <div className="mr-auto">{extra}</div>}
      <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-9 rounded-[8px]">
        Huỷ
      </Button>
      <Button
        type="submit"
        size="sm"
        variant={destructive ? "destructive" : "default"}
        disabled={disabled || pending}
        className="h-9 rounded-[8px] gap-1.5"
      >
        {pending && <Loader2 className="size-3.5 animate-spin" />}
        {confirm}
      </Button>
    </div>
  );
}
