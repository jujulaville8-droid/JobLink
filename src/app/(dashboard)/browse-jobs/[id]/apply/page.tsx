import type { Metadata } from "next";
import JobApplication from "@/components/JobApplication";

export const metadata: Metadata = {
  title: "Apply for a Job",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function DashboardApplyPage() {
  return <JobApplication inDashboard />;
}
