import { DashboardOverview } from "@/components/dashboard/dashboard-overview"
import { DashboardInbox } from "@/components/dashboard/dashboard-inbox"
import { SectionHeading } from "@/components/layout/section-heading"

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <SectionHeading
        level={1}
        title="Dashboard"
        description="Your account and feedback settings."
      />
      <DashboardOverview />
      <DashboardInbox />
    </div>
  )
}
