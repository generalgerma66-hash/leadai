import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Headphones } from "lucide-react";

import { ResetPasswordForm } from "@/components/admin/password-reset-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getPasswordResetUserId } from "@/features/auth/password-reset.service";
import { getSessionUser } from "@/features/auth/session.server";

export const instant = false;

export const metadata: Metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect("/admin");

  const params = await searchParams;
  const token = params.token ?? "";
  const userId = token ? await getPasswordResetUserId(token).catch(() => undefined) : undefined;

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/20 px-4 py-10">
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
            <CardTitle>Reset password</CardTitle>
            <CardDescription>Choose a new password for your staff account.</CardDescription>
          </CardHeader>
          <CardContent>
            {userId ? (
              <ResetPasswordForm token={token} />
            ) : (
              <div className="space-y-4">
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  This reset link is invalid or has expired. Request a new one or contact a super admin.
                </p>
                <Link href="/forgot-password" className="inline-flex text-sm font-medium underline underline-offset-4">
                  Request a new reset link
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/login" className="underline underline-offset-4">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}
