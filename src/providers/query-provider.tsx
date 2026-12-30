"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { ApiClientError } from "@/lib/client/api-error";

function retryTransientRead(failureCount: number, error: unknown) {
  if (failureCount >= 1 || !error || typeof error !== "object" || !("status" in error)) {
    return false;
  }
  // Only retry explicit transient HTTP failures. Unknown errors fail closed.
  return error.status === 408 || error.status === 502 || error.status === 503 || error.status === 504;
}

type QueryProviderProps = {
  children: ReactNode;
  accountId?: string;
  onUnauthorized?: () => void;
};

function createQueryClient(accountId?: string, onUnauthorized?: () => void) {
  let retired = false;

  // Protected reads and writes both use queryKeys.account(id) as their key prefix.
  function handleError(error: unknown, key: readonly unknown[] | undefined) {
    if (retired || !accountId || key?.[0] !== "account" || key[1] !== accountId) return;
    if (!(error instanceof ApiClientError) || error.status !== 401) return;

    // Retire this client synchronously, before any session lookup or late callbacks.
    retired = true;
    void client.cancelQueries();
    client.clear();
    onUnauthorized?.();
  }

  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => handleError(error, query.queryKey),
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => handleError(error, mutation.options.mutationKey),
    }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        retry: retryTransientRead,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
  return client;
}

export function QueryProvider({ children, accountId, onUnauthorized }: QueryProviderProps) {
  // The session boundary owns this instance. No server or browser module singleton.
  const [client] = useState(() => createQueryClient(accountId, onUnauthorized));

  useEffect(() => {
    return () => {
      void client.cancelQueries();
      client.clear();
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
