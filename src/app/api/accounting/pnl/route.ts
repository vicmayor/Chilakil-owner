import { NextRequest } from "next/server";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict, scopeName } from "@/lib/i18n";
import { phoenixToday } from "@/lib/dates";
import { anchorParam, parsePeriod, periodRange, shiftAnchor } from "@/lib/accounting";
import { loadStatement, syncLedger } from "@/lib/accounting-store";
import { pnlToPdf, pnlToXlsx, type ExportLabels } from "@/lib/accounting-export";
import { LOCATIONS } from "@/lib/location";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  if (session.role !== "owner") return new Response("Forbidden", { status: 403 });
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  const view = request.nextUrl.searchParams.get("view") ?? undefined;
  const at = request.nextUrl.searchParams.get("at") ?? undefined;
  const anchor = parsePeriod(view, at, phoenixToday());
  const range = periodRange(anchor);
  await syncLedger(session.id);
  const [statement, prior] = await Promise.all([
    loadStatement(scope, range, lang),
    loadStatement(scope, periodRange(shiftAnchor(anchor, -1)), lang),
  ]);
  const labels: ExportLabels = {
    title: t.title,
    period: t.period,
    income: t.income,
    contra: t.contra,
    cogs: t.cogs,
    expenses: t.expenses,
    incomeTotal: t.incomeTotal,
    expenseTotal: t.expenseTotal,
    profit: t.profit,
    liabilities: t.liabilities,
    payouts: t.payouts,
    contributions: t.contributions,
    combined: scopeName(lang, "all"),
    location: t.location,
    account: t.account,
    amount: t.amount,
    prior: t.vsPrior,
    priorProfit: t.priorProfit,
  };
  const report = {
    statement,
    priorProfit: prior.profit,
    labels,
    locationNames: {
      glendale: LOCATIONS.glendale.shortName,
      avondale: LOCATIONS.avondale.shortName,
      all: scopeName(lang, "all"),
    },
  };
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "pdf";
  const body = format === "xlsx" ? pnlToXlsx(report) : pnlToPdf(report);
  const filename = `chilakil-pnl-${anchorParam(anchor)}.${format === "xlsx" ? "xlsx" : "pdf"}`;
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
