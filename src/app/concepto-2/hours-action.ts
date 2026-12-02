"use server";

import { requireSession } from "@/lib/auth";
import { phoenixSunday, phoenixToday } from "@/lib/dates";
import { buildEmployeeHoursView } from "@/lib/employee-hours";
import { createTeamHoursClient } from "@/lib/team-hours-client";
import { mapTeamHoursResponse } from "@/lib/team-hours-mapper";

export async function readCurrentTeamHours() {
  await requireSession();
  const client = createTeamHoursClient();
  if (!client) return null;

  const start = phoenixSunday(phoenixToday());
  try {
    const payload = await client.fetchHours({ periodStart: start, location: "all" });
    const mapped = mapTeamHoursResponse(payload);
    if (!mapped.ok || mapped.period.periodStart !== start) return null;

    const { periodEnd: end, employees } = mapped.period;
    const rows = employees.map(employee => ({ ...employee, periodStart: start, periodEnd: end }));
    const { periods } = buildEmployeeHoursView(rows, [], "all");
    return {
      checkedAt: new Date().toISOString(),
      period: {
        start,
        end,
        locations: (periods[0]?.locations ?? []).map(block => ({
          id: block.locationId,
          hours: block.hours,
          estimate: block.grossPayEstimate,
          employees: block.employees.map(person => ({
            id: person.employeeId,
            name: person.employeeName,
            hours: person.hours,
            open: person.openShifts.length,
          })),
        })),
      },
    };
  } catch {
    return null;
  }
}
