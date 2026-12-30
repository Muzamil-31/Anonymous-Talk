// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { isCancelledError, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/client/api-error";
import { queryKeys } from "@/lib/client/query-keys";
import { SessionProvider } from "@/providers/session-provider";

const alice = "a".repeat(24);
const bob = "b".repeat(24);
const alicePage = queryKeys.inboxPage(alice);
const privatePage = { messages: [{ content: "Alice only" }], nextCursor: null };

function sessionFor(id: string) {
  return { user: { id }, expires: new Date(Date.now() + 60_000).toISOString() };
}

let session: ReturnType<typeof sessionFor> | null;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  session = sessionFor(alice);
  // Exercise the installed NextAuth provider; no session endpoint is contacted.
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true, status: 200, json: async () => session ?? {},
  })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function mountSession() {
  const hook = renderHook(() => ({ auth: useSession(), client: useQueryClient() }), {
    wrapper: SessionProvider,
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(hook.result.current.auth.status).toBe(session ? "authenticated" : "unauthenticated");
  return hook;
}

// A NextAuth v4 session event simulates sign-in/sign-out in another tab.
async function changeSession(next: typeof session) {
  session = next;
  await act(async () => {
    window.dispatchEvent(new StorageEvent("storage", {
      key: "nextauth.message",
      newValue: JSON.stringify({ event: "session", data: { trigger: next ? "signIn" : "signout" } }),
    }));
    await vi.advanceTimersByTimeAsync(0);
  });
}

it("replaces the anonymous client on login and keeps it stable on a same-session refresh", async () => {
  session = null;
  const { result } = await mountSession();
  const guest = result.current.client;
  const signedIn = sessionFor(alice);
  await changeSession(signedIn);
  expect(result.current.auth.data?.user.id).toBe(alice);
  const client = result.current.client;
  expect(client).not.toBe(guest);
  client.setQueryData(alicePage, privatePage);
  await changeSession({ ...signedIn });
  expect(result.current.client).toBe(client);
  expect(client.getQueryData(alicePage)).toEqual(privatePage);
});

it.each([bob, null])("isolates a pending private read on account change or logout (%s)", async nextId => {
  const { result } = await mountSession();
  const old = result.current.client;
  old.setQueryData(alicePage, privatePage);
  const pendingKey = queryKeys.profile(alice);
  const { promise, resolve } = Promise.withResolvers<string>();
  let signal: AbortSignal | undefined;
  const pending = old.fetchQuery({
    queryKey: pendingKey,
    queryFn: context => {
      signal = context.signal;
      return promise;
    },
  }).catch((error: unknown) => error);

  await changeSession(nextId ? sessionFor(nextId) : null);
  expect(result.current.auth.data?.user.id ?? null).toBe(nextId);
  expect(result.current.client).not.toBe(old);
  expect(signal?.aborted).toBe(true);
  expect(old.getQueryCache().getAll()).toHaveLength(0);
  expect(result.current.client.getQueryData(alicePage)).toBeUndefined();

  // Simulate a transport that still delivers the old response after abort.
  resolve("Alice only");
  expect(isCancelledError(await pending)).toBe(true);
  expect(old.getQueryData(pendingKey)).toBeUndefined();
  expect(result.current.client.getQueryCache().getAll()).toHaveLength(0);
});

it("expires exactly at the deadline and accepts a fresh login without restoring old data", async () => {
  const { result } = await mountSession();
  const old = result.current.client;
  old.setQueryData(alicePage, privatePage);
  await act(async () => { await vi.advanceTimersByTimeAsync(59_999); });
  expect(result.current.client).toBe(old);
  session = null;
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(result.current.auth.status).toBe("unauthenticated");
  expect(old.getQueryData(alicePage)).toBeUndefined();
  const guest = result.current.client;
  expect(guest).not.toBe(old);
  await changeSession(sessionFor(alice));
  expect(result.current.auth.data?.user.id).toBe(alice);
  expect(result.current.client).not.toBe(guest);
  expect(result.current.client.getQueryData(alicePage)).toBeUndefined();
});

function privateWrite(client: QueryClient, send: () => Promise<void>) {
  return client.getMutationCache().build(client, {
    mutationKey: queryKeys.settings(alice),
    mutationFn: send,
  }).execute(undefined);
}

const denied = () => new ApiClientError(401, "UNAUTHORIZED");

it("unmounts private observers until the session check finishes", async () => {
  const check = Promise.withResolvers<Response>();
  function PrivateView() {
    const { data } = useSession();
    const client = useQueryClient();
    if (!data) return <span>Signed out</span>;
    return (
      <button onClick={() => {
        void client.fetchQuery({
          queryKey: queryKeys.profile(data.user.id),
          queryFn: async () => { throw denied(); },
        }).catch(() => undefined);
      }}>Private inbox</button>
    );
  }
  const view = render(<SessionProvider><PrivateView /></SessionProvider>);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  vi.mocked(fetch).mockClear().mockReturnValueOnce(check.promise);
  await act(async () => { view.getByRole("button").click(); });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(view.queryByText("Private inbox")).toBeNull();
  await act(async () => { check.resolve(Response.json({})); });
  expect(view.getByText("Signed out")).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("evicts private reads on a mutation 401 and accepts a new login after session loss", async () => {
  const { result } = await mountSession();
  const old = result.current.client;
  old.setQueryData(alicePage, privatePage);
  session = null;
  vi.mocked(fetch).mockClear();
  const write = vi.fn(async () => { throw denied(); });
  await act(async () => {
    await expect(privateWrite(old, write)).rejects.toMatchObject({ status: 401 });
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(old.getQueryData(alicePage)).toBeUndefined();
  expect(result.current.auth.status).toBe("unauthenticated");
  await changeSession(sessionFor(bob));
  expect(result.current.auth.data?.user.id).toBe(bob);
  expect(result.current.client.getQueryData(alicePage)).toBeUndefined();
});

it("deduplicates simultaneous denials, cancels reads and ignores a late private result", async () => {
  const { result } = await mountSession();
  const old = result.current.client;
  old.setQueryData(alicePage, privatePage);
  const delayed = Promise.withResolvers<string>();
  const check = Promise.withResolvers<Response>();
  const sessionFetch = vi.mocked(fetch).mockClear().mockReturnValueOnce(check.promise);
  let signal: AbortSignal | undefined;
  const pending = old.fetchQuery({
    queryKey: queryKeys.profile(alice),
    queryFn: context => {
      signal = context.signal;
      return delayed.promise;
    },
  }).catch((error: unknown) => error);
  const write = vi.fn(async () => { throw denied(); });
  await act(async () => {
    const results = await Promise.allSettled([privateWrite(old, write), privateWrite(old, write)]);
    expect(results.map(item => item.status)).toEqual(["rejected", "rejected"]);
  });
  expect(write).toHaveBeenCalledTimes(2);
  expect(sessionFetch).toHaveBeenCalledTimes(1);
  expect(signal?.aborted).toBe(true);
  expect(old.getQueryCache().getAll()).toHaveLength(0);
  expect(old.getMutationCache().getAll()).toHaveLength(0);
  await act(async () => { check.resolve(Response.json(session)); });
  expect(result.current.client).not.toBe(old);
  delayed.resolve("late private profile");
  expect(isCancelledError(await pending)).toBe(true);
  expect(result.current.client.getQueryCache().getAll()).toHaveLength(0);
  expect(old.getQueryCache().getAll()).toHaveLength(0);
  expect(sessionFetch).toHaveBeenCalledTimes(1);
});

it("fails closed on a repeated denial of the same login without a session fetch loop", async () => {
  const { result } = await mountSession();
  vi.mocked(fetch).mockClear();
  const write = async () => { throw denied(); };
  await act(async () => {
    await expect(privateWrite(result.current.client, write)).rejects.toMatchObject({ status: 401 });
  });
  expect(result.current.auth.data?.user.id).toBe(alice);
  await act(async () => {
    await expect(privateWrite(result.current.client, write)).rejects.toMatchObject({ status: 401 });
  });
  expect(result.current.auth.status).toBe("unauthenticated");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("ignores an old account's mutation rejection after switching accounts", async () => {
  const { result } = await mountSession();
  const old = result.current.client;
  const delayed = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  const pending = privateWrite(old, () => {
    started.resolve();
    return delayed.promise;
  });
  await started.promise;
  await changeSession(sessionFor(bob));
  const current = result.current.client;
  current.setQueryData(queryKeys.profile(bob), "Bob");
  vi.mocked(fetch).mockClear();
  await act(async () => {
    delayed.reject(denied());
    await expect(pending).rejects.toMatchObject({ status: 401 });
  });
  expect(fetch).not.toHaveBeenCalled();
  expect(result.current.client).toBe(current);
  expect(current.getQueryData(queryKeys.profile(bob))).toBe("Bob");
});

it("ignores a stale session lookup if a different account signs in during reconciliation", async () => {
  const { result } = await mountSession();
  const check = Promise.withResolvers<Response>();
  vi.mocked(fetch).mockReturnValueOnce(check.promise);
  await act(async () => {
    await expect(privateWrite(result.current.client, async () => { throw denied(); }))
      .rejects.toMatchObject({ status: 401 });
  });
  await changeSession(sessionFor(bob));
  expect(result.current.auth.data?.user.id).toBe(bob);
  const current = result.current.client;
  await act(async () => { check.resolve(Response.json({})); });
  expect(result.current.auth.data?.user.id).toBe(bob);
  expect(result.current.client).toBe(current);
});

it.each(["visibilitychange", "pageshow"])("checks expiration on %s before delayed timers fire", async event => {
  const { result } = await mountSession();
  const old = result.current.client;
  old.setQueryData(alicePage, privatePage);
  session = null;
  vi.setSystemTime(Date.now() + 90_000);
  await act(async () => {
    const target = event === "pageshow" ? window : document;
    target.dispatchEvent(new Event(event));
  });
  expect(result.current.auth.status).toBe("unauthenticated");
  expect(result.current.client).not.toBe(old);
  expect(old.getQueryData(alicePage)).toBeUndefined();
});

it("discards previously cached feedback when a private refetch receives HTTP 401", async () => {
  const { result } = await mountSession();
  const client = result.current.client;
  client.setQueryData(alicePage, privatePage);
  const denied = new ApiClientError(401, "UNAUTHORIZED");
  const read = vi.fn().mockRejectedValue(denied);
  await act(async () => {
    await expect(client.fetchQuery({ queryKey: alicePage, staleTime: 0, queryFn: read }))
      .rejects.toBe(denied);
  });
  expect(read).toHaveBeenCalledTimes(1);
  expect(result.current.client.getQueryData(alicePage)).toBeUndefined();
});
