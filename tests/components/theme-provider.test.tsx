// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { useTheme } from "next-themes";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/providers/theme-provider";

const root = document.documentElement;
const listeners = new Set<(change: MediaQueryListEvent) => void>();
let dark = false;

function changeSystemTheme(matches: boolean) {
  dark = matches;
  act(() => {
    for (const listener of listeners) listener({ matches } as MediaQueryListEvent);
  });
}

beforeEach(() => {
  dark = false;
  localStorage.clear();
  root.className = "geist-sans geist-mono font-sans";
  vi.stubGlobal("matchMedia", vi.fn((media: string) => ({
    media,
    get matches() { return dark; },
    addListener: (listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
    removeListener: (listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
  })));
});

afterEach(() => {
  cleanup();
  listeners.clear();
  localStorage.clear();
  root.removeAttribute("class");
  root.removeAttribute("style");
  vi.unstubAllGlobals();
});

it("defaults to the system preference and switches classes without replacing font classes", () => {
  const { result, unmount } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
  expect(result.current.theme).toBe("system");
  expect(result.current.resolvedTheme).toBe("light");
  expect(root.classList.contains("light")).toBe(true);
  changeSystemTheme(true);
  expect(result.current.resolvedTheme).toBe("dark");
  expect(root.classList.contains("dark")).toBe(true);
  expect(root.classList.contains("light")).toBe(false);
  for (const name of ["geist-sans", "geist-mono", "font-sans"]) {
    expect(root.classList.contains(name)).toBe(true);
  }
  unmount();
  expect(listeners.size).toBe(0);
});

it("respects a saved theme until the user selects system again", () => {
  localStorage.setItem("theme", "dark");
  const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
  expect(result.current.resolvedTheme).toBe("dark");
  act(() => result.current.setTheme("light"));
  changeSystemTheme(true);
  expect(result.current.resolvedTheme).toBe("light");
  expect(root.classList.contains("light")).toBe(true);
  expect(localStorage.getItem("theme")).toBe("light");
  act(() => result.current.setTheme("system"));
  expect(result.current.resolvedTheme).toBe("dark");
  expect(root.classList.contains("dark")).toBe(true);
});
