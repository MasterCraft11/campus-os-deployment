import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  parseLandingSection,
  resolveDashboardDestination,
} from "@/modules/navigation/dashboard-links";

export default async function DashboardIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const session = await auth();
  const role = session?.user?.role;
  const params = await searchParams;
  const section = parseLandingSection(params?.section);

  if (role === "FACULTY" || role === "ADMIN" || role === "STUDENT") {
    redirect(resolveDashboardDestination(role, section));
  }

  const target = section === "home" ? "/dashboard" : `/dashboard?section=${section}`;
  redirect(`/login?callbackUrl=${encodeURIComponent(target)}`);
}
