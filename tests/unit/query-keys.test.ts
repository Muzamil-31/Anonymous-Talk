import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { queryKeys } from "@/lib/client/query-keys";

const first = "a".repeat(24);
const second = "b".repeat(24);
const cursor = "123." + first;

it("scopes every private resource by authenticated account", () => {
  for (const key of [queryKeys.profile, queryKeys.settings, queryKeys.inbox, queryKeys.inboxPage]) {
    expect(key(first)).not.toEqual(key(second));
    expect(key(first).slice(0, 2)).toEqual(queryKeys.account(first));
  }
  expect(queryKeys.profile(first)).not.toEqual(queryKeys.settings(first));
});

it("normalizes default pagination and distinguishes cursors and limits", () => {
  const page = queryKeys.inboxPage(first);
  expect(page).toEqual(queryKeys.inboxPage(first, { limit: "20" }));
  expect(page).toEqual([...queryKeys.inbox(first), { cursor: null, limit: 20 }]);
  expect(page).not.toEqual(queryKeys.inboxPage(first, { limit: "10" }));
  expect(queryKeys.inboxPage(first, { cursor })).not.toEqual(
    queryKeys.inboxPage(first, { cursor: "124." + second }),
  );
});

it("invalidates only the selected account's inbox pages", async () => {
  const client = new QueryClient();
  const pages = [queryKeys.inboxPage(first), queryKeys.inboxPage(first, { cursor })];
  const unrelated = [queryKeys.inboxPage(second), queryKeys.settings(first), queryKeys.profile(first)];
  try {
    for (const key of [...pages, ...unrelated]) client.setQueryData(key, "cached");
    await client.invalidateQueries({ queryKey: queryKeys.inbox(first) });
    for (const key of pages) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    for (const key of unrelated) expect(client.getQueryState(key)?.isInvalidated).toBe(false);
  } finally {
    client.clear();
  }
});

it.each(["", "123456", "user@example.org", "a".repeat(64)])("rejects non-account identifiers %#", value => {
  expect(() => queryKeys.profile(value)).toThrow();
});

it("rejects malformed pagination and extra sensitive fields instead of copying them into keys", () => {
  for (const page of [{ limit: "0" }, { limit: "101" }, { cursor: "bad" },
    { limit: "10", password: "private" }, { cursor, otp: "123456" }, { cursor, token: "private" }]) {
    expect(() => queryKeys.inboxPage(first, page)).toThrow();
  }
});
