// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { notify } from "@/components/ui/sonner";
import { AppProviders } from "@/providers/app-providers";

const mocks = vi.hoisted(() => ({
  resolvedTheme: undefined as string | undefined,
  theme: vi.fn(),
  toaster: vi.fn(),
  toast: {
    success: vi.fn(), error: vi.fn(), info: vi.fn(), loading: vi.fn(), dismiss: vi.fn(),
  },
}));

vi.mock("@/providers/session-provider", () => ({
  SessionProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: mocks.resolvedTheme }),
  ThemeProvider: (props: { children: ReactNode }) => {
    mocks.theme(props);
    return props.children;
  },
}));
vi.mock("sonner", () => ({
  toast: mocks.toast,
  Toaster: (props: unknown) => {
    mocks.toaster(props);
    return <div role="status" />;
  },
}));

afterEach(() => {
  cleanup();
  mocks.resolvedTheme = undefined;
});

it("mounts one themed toaster and keeps it synchronized through theme changes", () => {
  const tree = () => <AppProviders><main>Content</main></AppProviders>;
  const view = render(tree());
  expect(mocks.theme).toHaveBeenCalledWith(expect.objectContaining({
    attribute: "class", defaultTheme: "system", enableSystem: true, disableTransitionOnChange: true,
  }));
  expect(screen.getByRole("main").textContent).toBe("Content");
  expect(mocks.toaster).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "system" }));
  for (const theme of ["light", "dark"]) {
    mocks.resolvedTheme = theme;
    view.rerender(tree());
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(mocks.toaster).toHaveBeenLastCalledWith(expect.objectContaining({
      theme,
      style: expect.objectContaining({
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "var(--radius)",
      }),
    }));
  }
});

it("uses fixed public copy even when an error or private payload reaches a callback", () => {
  const privateError = new Error("private feedback");
  for (const [kind, message] of [
    ["success", "Changes saved."],
    ["error", "Something went wrong. Please try again."],
    ["info", "Your request has been received."],
  ] as const) {
    Reflect.apply(notify[kind], undefined, [privateError]);
    expect(mocks.toast[kind].mock.calls).toEqual([[message]]);
  }
});

it("dismisses only the requested loading notification", () => {
  mocks.toast.loading.mockReturnValueOnce("pending");
  const id = notify.loading();
  expect(mocks.toast.loading).toHaveBeenCalledWith("Working…");
  expect(id).toBe("pending");
  notify.dismiss(id);
  expect(mocks.toast.dismiss.mock.calls).toEqual([["pending"]]);
});
