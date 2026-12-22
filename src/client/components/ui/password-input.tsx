import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { cn } from "@/client/lib/utils";

/** A password field with a button at its end that shows or hides the text. */
export function PasswordInput({ className, disabled, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = React.useState(false);
  const toggleRef = React.useRef<HTMLButtonElement>(null);

  // Submitting hides the text again, so the password does not stay on screen
  // and the browser does not remember it as ordinary form text.
  React.useEffect(() => {
    const form = toggleRef.current?.form;
    if (!visible || !form) return;
    const hide = () => setVisible(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, [visible]);

  return (
    <div className="relative">
      <Input
        // While visible this is a text field, which browsers would otherwise
        // capitalize, autocorrect or send to an online spell checker.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...props}
        type={visible ? "text" : "password"}
        disabled={disabled}
        // Edge adds its own reveal button; hide it so there is only one.
        className={cn("pr-12 [&::-ms-reveal]:hidden", className)}
      />
      <Button
        ref={toggleRef}
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        // `after` widens the 32px button to a 44px touch target.
        className="absolute top-1 right-1 text-muted-foreground after:absolute after:-inset-1.5"
      >
        {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  );
}
