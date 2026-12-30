"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query"

import { ConfirmationDialog } from "@/components/shared/confirmation-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LoadingState } from "@/components/shared/loading-state"
import { SectionHeading } from "@/components/layout/section-heading"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { apiClient } from "@/lib/client/api-client"
import { queryKeys } from "@/lib/client/query-keys"
import { notify } from "@/components/ui/sonner"

const pageSize = "20"
type InboxPageData = Awaited<ReturnType<typeof apiClient.inbox>>["data"]
type InboxCache = InfiniteData<InboxPageData, string | undefined>

export function DashboardInbox() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: session, status } = useSession()
  const userId = session?.user?.id
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/sign-in")
  }, [router, status])

  const inbox = useInfiniteQuery({
    queryKey: userId
      ? queryKeys.inboxPage(userId, { limit: pageSize })
      : ["account", "pending", "messages", { limit: Number(pageSize) }] as const,
    queryFn: async ({ pageParam, signal }) => {
      const response = await apiClient.inbox({ cursor: pageParam, limit: pageSize }, signal)
      return response.data
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
    enabled: status === "authenticated" && Boolean(userId),
  })

  const markRead = useMutation({
    mutationFn: (messageId: string) => apiClient.markRead(messageId),
    onSuccess: (_response, messageId) => {
      if (userId) {
        queryClient.setQueriesData<InboxCache>({ queryKey: queryKeys.inbox(userId) }, current => {
          if (!current) return current
          return {
            ...current,
            pages: current.pages.map(page => ({
              ...page,
              messages: page.messages.map(message =>
                message.id === messageId ? { ...message, isRead: true } : message
              ),
            })),
          }
        })
      }
      notify.success()
    },
    onError: () => notify.error(),
  })

  const deleteMessage = useMutation({
    mutationFn: (messageId: string) => apiClient.deleteMessage(messageId),
    onSuccess: (_response, messageId) => {
      if (userId) {
        queryClient.setQueriesData<InboxCache>({ queryKey: queryKeys.inbox(userId) }, current => {
          if (!current) return current
          return {
            ...current,
            pages: current.pages.map(page => ({
              ...page,
              messages: page.messages.filter(message => message.id !== messageId),
            })),
          }
        })
      }
      notify.success()
    },
    onError: () => notify.error(),
  })

  if (status !== "authenticated" || inbox.isPending) {
    return <LoadingState variant="section" label="Loading your inbox…" />
  }

  if (inbox.isError && !inbox.data) {
    return (
      <section className="space-y-4" aria-labelledby="inbox-heading">
        <SectionHeading id="inbox-heading" title="Inbox" description="Anonymous feedback you have received." />
        <ErrorState
          reason="inbox"
          onRetry={() => { void inbox.refetch() }}
          retrying={inbox.isFetching}
        />
      </section>
    )
  }

  const messages = inbox.data?.pages.flatMap(page => page.messages) ?? []
  const retry = () => {
    if (inbox.hasNextPage) void inbox.fetchNextPage()
    else void inbox.refetch()
  }

  return (
    <section className="space-y-4" aria-labelledby="inbox-heading" aria-busy={inbox.isFetching}>
      <SectionHeading id="inbox-heading" title="Inbox" description="Anonymous feedback you have received." />

      {messages.length === 0 ? (
        <EmptyState
          title="Your inbox is empty"
          description="New anonymous messages will appear here when someone sends you feedback."
        />
      ) : (
        <ul className="space-y-3">
          {messages.map(message => (
            <li key={message.id}>
              <Card className="gap-4">
                <CardHeader className="flex flex-wrap items-center justify-between gap-2 sm:flex-row">
                  <CardTitle className="text-sm">Anonymous</CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={message.isRead ? "secondary" : "default"}>
                      {message.isRead ? "Read" : "Unread"}
                    </Badge>
                    <time dateTime={message.createdAt} className="text-xs text-muted-foreground">
                      {new Date(message.createdAt).toLocaleString()}
                    </time>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                </CardContent>
                <CardFooter className="justify-end border-t border-border pt-3">
                  {!message.isRead && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={markRead.isPending}
                      onClick={() => markRead.mutate(message.id)}
                    >
                      {markRead.isPending && markRead.variables === message.id ? "Marking read…" : "Mark as read"}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={deleteMessage.isPending}
                    onClick={() => setPendingDeleteId(message.id)}
                  >
                    Delete
                  </Button>
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {inbox.isError && messages.length > 0 && (
        <ErrorState reason="inbox" onRetry={retry} retrying={inbox.isFetching} />
      )}

      {inbox.hasNextPage && !inbox.isError && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={inbox.isFetchingNextPage}
            onClick={() => { void inbox.fetchNextPage() }}
          >
            {inbox.isFetchingNextPage ? "Loading more…" : "Load more"}
          </Button>
        </div>
      )}

      <ConfirmationDialog
        open={pendingDeleteId !== null}
        onOpenChange={open => { if (!open) setPendingDeleteId(null) }}
        onConfirm={async () => {
          if (pendingDeleteId) await deleteMessage.mutateAsync(pendingDeleteId)
        }}
        title="Delete this message?"
        description="This message will be removed from your inbox."
        confirmLabel="Delete message"
        pendingLabel="Deleting…"
        variant="destructive"
      />
    </section>
  )
}
