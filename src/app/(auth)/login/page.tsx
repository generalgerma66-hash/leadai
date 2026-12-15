import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Headphones } from "lucide-react";

import { LoginForm } from "@/components/admin/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/features/auth/session.server";

export const instant = false;

export const metadata: Metadata = {
  title: "Staff sign in",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect("/admin");

  const params = await searchParams;

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-teal-700 text-white">
            <Headphones aria-hidden className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">HearLead AI</h1>
            <p className="text-sm text-muted-foreground">Staff administration</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              Accounts are created by a super admin. There is no public registration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {params.error ? (
              <p
                role="alert"
                className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {params.error}
              </p>
            ) : null}
            {params.notice ? (
              <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                {params.notice}
              </p>
            ) : null}
            <LoginForm />
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          <Link href="/" className="underline underline-offset-4">
            Back to the public site
          </Link>
        </p>
      </div>
    </main>
  );
}
