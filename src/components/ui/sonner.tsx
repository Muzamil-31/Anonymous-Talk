"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";
import type { CSSProperties } from "react";

const toastStyle = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "var(--radius)",
  "--font-family": "var(--font-geist-sans), system-ui, sans-serif",
} as CSSProperties;

// Keep provider errors, account details and private feedback out of notifications.
export const notify = {
  success: () => toast.success("Changes saved."),
  error: () => toast.error("Something went wrong. Please try again."),
  info: () => toast.info("Your request has been received."),
  loading: () => toast.loading("Working…"),
  dismiss: (id: string | number) => toast.dismiss(id),
};

export function Toaster() {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "light" || resolvedTheme === "dark" ? resolvedTheme : "system";

  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      style={toastStyle}
      toastOptions={{ classNames: { description: "text-muted-foreground" } }}
    />
  );
}
