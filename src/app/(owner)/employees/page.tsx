import { EmployeeHoursScreen } from "@/components/employee-hours-view";
import { loadEmployeeHoursView } from "@/lib/employee-hours";
import { getLocationScope } from "@/lib/scope";
import { teamHoursConfigured } from "@/lib/team-hours-client";
import { getLang } from "@/lib/lang";

export const metadata = { title: "Equipo" };
export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const scope = await getLocationScope();
  const [view, lang] = await Promise.all([loadEmployeeHoursView(scope), getLang()]);
  return <EmployeeHoursScreen view={view} scope={scope} connected={teamHoursConfigured()} lang={lang} />;
}
