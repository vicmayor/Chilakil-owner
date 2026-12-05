import Image from "next/image";
import type { Metadata } from "next";
import { loginAction } from "@/app/actions/auth";
import { FaceIdSignIn } from "@/components/face-id-sign-in";
import { LoginForm } from "@/components/login-form";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  return { title: dict(await getLang()).login.meta };
}

export default async function LoginPage() {
  const lang = await getLang();
  const t = dict(lang).login;

  return (
    <div className="min-h-dvh bg-paper">
      <header className="c2-panel rounded-b-[36px] bg-panel px-5 pb-8 pt-[max(1.75rem,env(safe-area-inset-top))] text-white">
        <div className="mx-auto flex w-full max-w-md flex-col">
          <span className="w-fit rounded-[22px] bg-chile p-1">
            <Image
              src="/icon-192.png"
              alt=""
              width={72}
              height={72}
              priority
              className="h-[4.5rem] w-[4.5rem] rounded-[18px]"
            />
          </span>
          <p className="mt-5 text-[13px] font-medium text-panel-muted">{t.kicker}</p>
          <h1 className="mt-1 text-[40px] font-semibold leading-tight tracking-[-0.03em]">{t.welcome}</h1>
          <p className="mt-2 max-w-sm text-[15px] leading-6 text-panel-soft">{t.body}</p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
        <FaceIdSignIn lang={lang} />
        <div className="mt-5 flex items-center gap-3 text-[13px] text-muted">
          <span className="h-px flex-1 bg-line" />
          {t.orPassword}
          <span className="h-px flex-1 bg-line" />
        </div>
        <LoginForm action={loginAction} lang={lang} />
        <p className="mt-6 text-xs leading-5 text-muted">{t.seed}</p>
      </main>
    </div>
  );
}
