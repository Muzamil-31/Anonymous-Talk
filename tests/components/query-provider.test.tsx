// @vitest-environment jsdom
import { StrictMode, type ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { QueryProvider } from "@/providers/query-provider";
import { ApiClientError } from "@/lib/client/api-error";
import { queryKeys } from "@/lib/client/query-keys";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function StrictProvider({ children }: { children: ReactNode }) {
  return <StrictMode><QueryProvider>{children}</QueryProvider></StrictMode>;
}

const accountId = "a".repeat(24);
const privateKey = queryKeys.inbox(accountId);

function mountAccount() {
  const onUnauthorized = vi.fn();
  const { result } = renderHook(() => useQueryClient(), {
    wrapper: ({ children }) => (
      <QueryProvider accountId={accountId} onUnauthorized={onUnauthorized}>{children}</QueryProvider>
    ),
  });
  result.current.setQueryData(privateKey, "private");
  return { client: result.current, onUnauthorized };
}

it("keeps the active account intact for public authentication errors and unrelated keys", async () => {
  const { client, onUnauthorized } = mountAccount();
  const error = new ApiClientError(401, "UNAUTHORIZED");
  const reject = async () => { throw error; };
  const login = client.getMutationCache().build(client, { mutationKey: ["sign-in"], mutationFn: reject });
  await expect(login.execute(undefined)).rejects.toBe(error);
  for (const queryKey of [["public"], queryKeys.profile("b".repeat(24))]) {
    await expect(client.fetchQuery({ queryKey, queryFn: reject })).rejects.toBe(error);
  }
  expect(onUnauthorized).not.toHaveBeenCalled();
  expect(client.getQueryData(privateKey)).toBe("private");
});

it.each([
  new ApiClientError(403, "FORBIDDEN"),
  new ApiClientError(422, "INVALID_REQUEST"),
  new ApiClientError(429, "RATE_LIMITED"),
  Object.assign(new Error("untyped failure"), { status: 401 }),
])("preserves the session on unrelated private operation errors %#", async error => {
  const { client, onUnauthorized } = mountAccount();
  const reject = async () => { throw error; };
  const key = queryKeys.settings(accountId);
  await expect(client.fetchQuery({ queryKey: key, queryFn: reject })).rejects.toBe(error);
  const write = client.getMutationCache().build(client, { mutationKey: key, mutationFn: reject });
  await expect(write.execute(undefined)).rejects.toBe(error);
  expect(onUnauthorized).not.toHaveBeenCalled();
  expect(client.getQueryData(privateKey)).toBe("private");
});

it("keeps one client per mounted tree and drops its cache on unmount", () => {
  const first = renderHook(() => useQueryClient(), { wrapper: StrictProvider });
  const client = first.result.current;
  const second = renderHook(() => useQueryClient(), { wrapper: QueryProvider });
  expect(client.getDefaultOptions()).toMatchObject({
    queries: { staleTime: 60_000, gcTime: 300_000, refetchOnWindowFocus: false },
    mutations: { retry: false },
  });
  client.setQueryData(["private"], "first");
  first.rerender();
  expect(first.result.current).toBe(client);
  expect(client.getQueryData(["private"])).toBe("first");
  expect(second.result.current).not.toBe(client);
  expect(second.result.current.getQueryData(["private"])).toBeUndefined();
  first.unmount();
  expect(client.getQueryCache().getAll()).toHaveLength(0);
});

it("keeps a mounted read usable after Strict Mode effect replay", async () => {
  const read = vi.fn(async () => "loaded");
  const { result } = renderHook(() => useQuery({ queryKey: ["strict"], queryFn: read }), {
    wrapper: StrictProvider,
  });
  await waitFor(() => expect(result.current.data).toBe("loaded"));
  expect(read).toHaveBeenCalledTimes(1);
});

it.each([408, 502, 503, 504])("retries HTTP %i reads exactly once", async status => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useQueryClient(), { wrapper: QueryProvider });
  const error = Object.assign(new Error("transient"), { status });
  const read = vi.fn().mockRejectedValue(error);
  const pending = result.current.fetchQuery({ queryKey: ["transient"], queryFn: read, retryDelay: 10 });
  const rejected = expect(pending).rejects.toBe(error);
  await vi.advanceTimersByTimeAsync(100);
  await rejected;
  expect(read).toHaveBeenCalledTimes(2);
});

it.each([0, 400, 401, 403, 404, 409, 413, 415, 422, 429, 500, undefined])(
  "does not retry noneligible reads (%s)", async status => {
    const { result } = renderHook(() => useQueryClient(), { wrapper: QueryProvider });
    const error = Object.assign(new Error("rejected"), { status });
    const read = vi.fn().mockRejectedValue(error);
    await expect(result.current.fetchQuery({ queryKey: ["read"], queryFn: read, retryDelay: 0 }))
      .rejects.toBe(error);
    expect(read).toHaveBeenCalledTimes(1);
  },
);

it.each(["sign-up", "verify-otp", "resend-otp", "reset-password", "send-message", "suggest-messages"])(
  "dispatches %s only on demand and never retries a 503", async operation => {
    const error = Object.assign(new Error("unavailable"), { status: 503 });
    const submit = vi.fn(async () => { throw error; });
    const hook = renderHook(() => useMutation({
      mutationKey: [operation], mutationFn: submit, retryDelay: 0,
    }), { wrapper: StrictProvider });
    hook.rerender();
    expect(submit).not.toHaveBeenCalled();
    await act(async () => {
      await expect(hook.result.current.mutateAsync()).rejects.toBe(error);
    });
    expect(submit).toHaveBeenCalledTimes(1);
  },
);
