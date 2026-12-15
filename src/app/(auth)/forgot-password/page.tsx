import type { Metadata } from "next";
import Link from "next/link";
import { Headphones } from "lucide-react";

import { ForgotPasswordForm } from "@/components/admin/password-reset-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionUser } from "@/features/auth/session.server";
import { redirect } from "next/navigation";

export const instant = false;

export const metadata: Metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage() {
  const user = await getSessionUser();
  if (user) redirect("/admin");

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
            <CardTitle>Forgot password</CardTitle>
            <CardDescription>We will email a one-time reset link if an active account exists for that address.</CardDescription>
          </CardHeader>
          <CardContent>
            <ForgotPasswordForm />
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          <Link href="/login" className="underline underline-offset-4">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}
