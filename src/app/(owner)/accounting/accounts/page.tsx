import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getLocationScope } from "@/lib/scope";
import { getLang } from "@/lib/lang";
import { dict } from "@/lib/i18n";
import { ensureChart, listAccounts } from "@/lib/accounting-store";
import { addAccountAction, renameAccountAction } from "@/app/actions/accounting";
import { PageHeader } from "@/components/design/page-header";
import { Body, EmptyCard } from "@/components/design/c2";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).accounting.accounts };
}

export default async function AccountsPage() {
  const session = await requireSession();
  const lang = await getLang();
  const t = dict(lang).accounting;
  const scope = await getLocationScope();
  if (session.role !== "owner") {
    return (
      <>
        <PageHeader title={t.accounts} scope={scope} />
        <Body>
          <EmptyCard title={t.ownerOnly} />
        </Body>
      </>
    );
  }
  await ensureChart();
  const accounts = await listAccounts();
  return (
    <>
      <PageHeader title={t.accounts} subtitle={t.subtitle} scope={scope} hideScope />
      <Body>
        <ul className="flex flex-col gap-3">
          {accounts.map((account) => (
            <li key={account.code} className="rounded-[22px] bg-card px-4 py-3">
              <p className="tabular text-xs text-muted">{account.code} · {t.kinds[account.kind as keyof typeof t.kinds] ?? account.kind}</p>
              <p className="text-[15px] font-medium">{lang === "en" ? account.nameEn : account.nameEs}</p>
              <form action={renameAccountAction} className="mt-2 flex gap-2">
                <input type="hidden" name="code" value={account.code} />
                <input type="hidden" name="lang" value={lang} />
                <input name="name" defaultValue={lang === "en" ? account.nameEn : account.nameEs} className="min-w-0 flex-1 rounded-full border border-line bg-paper px-3 text-sm" />
                <button type="submit" className="rounded-full bg-ink px-4 text-sm font-semibold text-chile">{t.rename}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addAccountAction} className="rounded-[22px] bg-card px-4 py-4">
          <h2 className="text-base font-semibold">{t.addAccount}</h2>
          <div className="mt-3 grid gap-3">
            <label className="text-sm">{t.code}<input name="code" required pattern="\d{4}" className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" /></label>
            <label className="text-sm">{t.nameEs}<input name="nameEs" required className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" /></label>
            <label className="text-sm">{t.nameEn}<input name="nameEn" required className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3" /></label>
            <label className="text-sm">
              {t.kind}
              <select name="kind" className="mt-1 w-full rounded-[22px] border border-line bg-paper px-3">
                <option value="expense">{t.kinds.expense}</option>
                <option value="cogs">{t.kinds.cogs}</option>
                <option value="income">{t.kinds.income}</option>
              </select>
            </label>
          </div>
          <button type="submit" className="c2-tap mt-4 flex w-full items-center justify-center rounded-full bg-ink font-semibold text-chile">{t.save}</button>
        </form>
      </Body>
    </>
  );
}
