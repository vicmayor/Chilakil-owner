import { EmployeeHoursScreen } from "@/components/employee-hours-view";
import { loadEmployeeHoursView } from "@/lib/employee-hours";
import { getLocationScope } from "@/lib/scope";
import { teamHoursConfigured } from "@/lib/team-hours-client";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).team.title };
}

export default async function EmployeesPage() {
  const scope = await getLocationScope();
  const [view, lang] = await Promise.all([loadEmployeeHoursView(scope), getLang()]);
  return <EmployeeHoursScreen view={view} scope={scope} connected={teamHoursConfigured()} lang={lang} />;
}
