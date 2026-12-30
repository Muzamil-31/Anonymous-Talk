"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { useQuery } from "@tanstack/react-query"

import { Badge } from "@/components/ui/badge"
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card"
import { EmptyState } from "@/components/shared/empty-state"
import { ErrorState } from "@/components/shared/error-state"
import { LoadingState } from "@/components/shared/loading-state"
import { apiClient } from "@/lib/client/api-client"
import { queryKeys } from "@/lib/client/query-keys"

export function DashboardOverview() {
  const router = useRouter()
  const { data: session, status } = useSession()
  const userId = session?.user?.id

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/sign-in")
  }, [router, status])

  const profile = useQuery({
    queryKey: userId
      ? queryKeys.profile(userId)
      : ["account", "pending", "profile"] as const,
    queryFn: async ({ signal }) => {
      const response = await apiClient.profile(signal)
      return response.data
    },
    enabled: status === "authenticated" && Boolean(userId),
  })

  if (status !== "authenticated" || profile.isPending) {
    return <LoadingState variant="section" label="Loading your dashboard…" />
  }

  if (profile.isError) {
    return (
      <ErrorState
        reason="load"
        onRetry={() => { void profile.refetch() }}
        retrying={profile.isFetching}
      />
    )
  }

  if (!profile.data) {
    return (
      <EmptyState
        title="Profile unavailable"
        description="Your account profile is not available right now."
      />
    )
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Account information returned by your profile.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Username</dt>
              <dd className="font-mono font-medium">@{profile.data.username}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Verification</dt>
              <dd>
                <Badge variant={profile.data.isVerified ? "default" : "secondary"}>
                  {profile.data.isVerified ? "Verified" : "Not verified"}
                </Badge>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Message settings</CardTitle>
          <CardDescription>Current preferences for your feedback inbox.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Accept messages</dt>
              <dd>{profile.data.acceptsMessages ? "On" : "Off"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Email notifications</dt>
              <dd>{profile.data.feedbackNotifications ? "On" : "Off"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
