"use client";

import { useActionState } from "react";
import { KeyRound, Mail, ShieldCheck } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  forgotPasswordAction,
  issuePasswordResetLinkAction,
  resetPasswordAction,
  type ForgotPasswordState,
  type IssueResetLinkState,
  type ResetPasswordState,
} from "@/features/auth/password-reset.actions";

const forgotInitial: ForgotPasswordState = {};

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, forgotInitial);
  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="reset-email">Email</Label>
        <Input id="reset-email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" maxLength={200} />
      </div>
      {state.message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {state.message}
        </p>
      ) : null}
      <SubmitButton className="w-full" size="lg" pendingLabel="Sending...">
        <Mail aria-hidden /> Send reset instructions
      </SubmitButton>
    </form>
  );
}

const resetInitial: ResetPasswordState = {};

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(resetPasswordAction, resetInitial);
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-1.5">
        <Label htmlFor="new-password">New password</Label>
        <Input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={200} placeholder="At least 12 characters" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input id="confirm-password" name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={200} placeholder="Repeat the new password" />
      </div>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <SubmitButton className="w-full" size="lg" pendingLabel="Updating...">
        <KeyRound aria-hidden /> Set new password
      </SubmitButton>
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        Existing sessions for this account will be signed out after the reset.
      </p>
    </form>
  );
}

const issueInitial: IssueResetLinkState = {};

export function PasswordResetLinkForm({ userId }: { userId: string }) {
  const [state, formAction] = useActionState(issuePasswordResetLinkAction, issueInitial);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="userId" value={userId} />
      <SubmitButton size="sm" variant="outline" pendingLabel="Creating link...">
        Create password reset link
      </SubmitButton>
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.link ? (
        <div className="space-y-1.5">
          <Label htmlFor="reset-link">One-time reset link (copy now)</Label>
          <Input id="reset-link" value={state.link} readOnly onFocus={(event) => event.currentTarget.select()} className="font-mono text-xs" />
          <p className="text-xs text-muted-foreground">
            Share this link only through a trusted channel. It expires {state.expiresAt ? new Date(state.expiresAt).toLocaleString("en-IN") : "soon"} and works once.
          </p>
        </div>
      ) : null}
    </form>
  );
}
