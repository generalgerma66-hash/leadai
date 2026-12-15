"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { ReactNode } from "react";
import { CircleAlert, LoaderCircle, PhoneCall, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { tryGetPublicEnv } from "@/config/env";
import { CURRENT_CONSENT } from "@/features/leads/consent";
import {
  leadFormSchema,
  type LeadFormValues,
} from "@/features/leads/lead.schema";
import { normalizeIndianMobile } from "@/lib/utils/phone";
import { cn } from "@/lib/utils";

import { TurnstileWidget } from "./turnstile-widget";

function createSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function currentTime(): number {
  return Date.now();
}

interface ApiError {
  ok?: boolean;
  message?: string;
  errors?: Record<string, string[] | undefined>;
}

const KNOWN_FIELDS = new Set(["name", "mobile", "consent", "message", "city"]);

const inputClassName =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/20";

interface StoredAttribution {
  landingPage?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  searchQuery?: string;
}

const ATTRIBUTION_STORAGE_KEY = "hl:attribution";

function readStoredAttribution(): StoredAttribution {
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredAttribution) : {};
  } catch {
    return {};
  }
}

function writeStoredAttribution(next: StoredAttribution): void {
  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage access errors.
  }
}

function externalReferrer(): string | undefined {
  try {
    if (!document.referrer) return undefined;
    const refUrl = new URL(document.referrer);
    return refUrl.origin !== window.location.origin ? document.referrer : undefined;
  } catch {
    return undefined;
  }
}

export function CallbackForm({
  className,
  id = "callback",
  showHeading = true,
  compact = false,
}: {
  className?: string;
  id?: string;
  showHeading?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: { name: "", mobile: "", consent: false, message: "", city: "" },
    mode: "onBlur",
  });

  useEffect(() => {
    try {
      window.sessionStorage.setItem(`hl:${id}:started`, String(currentTime()));
    } catch {
      // Storage can be unavailable in private modes; the server still validates.
    }

    const params = new URLSearchParams(window.location.search);
    const stored = readStoredAttribution();
    const q = params.get("q")?.trim() || stored.searchQuery;
    const merged: StoredAttribution = {
      landingPage: stored.landingPage || window.location.pathname,
      referrer: stored.referrer || externalReferrer(),
      utmSource: params.get("utm_source") || stored.utmSource,
      utmMedium: params.get("utm_medium") || stored.utmMedium,
      utmCampaign: params.get("utm_campaign") || stored.utmCampaign,
      utmTerm: params.get("utm_term") || stored.utmTerm || q,
      utmContent: params.get("utm_content") || stored.utmContent,
      searchQuery: q,
    };
    writeStoredAttribution(merged);

    if (q && !getValues("message")) {
      setValue("message", `Interested in: ${q}`);
    }
  }, [getValues, id, setValue]);

  const siteKey = tryGetPublicEnv()?.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

  const handleToken = useCallback((token: string) => setTurnstileToken(token), []);

  async function onSubmit(values: LeadFormValues) {
    setFormError(null);

    const normalizedMobile = normalizeIndianMobile(values.mobile);
    if (!normalizedMobile) {
      setError("mobile", {
        message: "Enter a valid 10-digit Indian mobile number",
      });
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const stored = readStoredAttribution();
    const submissionId = createSubmissionId();

    let elapsed: number | undefined;
    try {
      const started = Number(
        window.sessionStorage.getItem(`hl:${id}:started`) ?? "",
      );
      if (Number.isFinite(started) && started > 0) {
        elapsed = currentTime() - started;
      }
    } catch {
      // Ignore storage access errors.
    }

    const q = params.get("q")?.trim() || stored.searchQuery;
    const payload = {
      name: values.name,
      mobile: normalizedMobile,
      consent: true,
      message: values.message?.trim() || undefined,
      city: values.city?.trim() || undefined,
      submissionId,
      honeypot,
      elapsedMs: elapsed,
      landingPage: stored.landingPage || window.location.pathname,
      referrer: stored.referrer || externalReferrer(),
      turnstileToken: turnstileToken || undefined,
      utmSource: params.get("utm_source") || stored.utmSource || undefined,
      utmMedium: params.get("utm_medium") || stored.utmMedium || undefined,
      utmCampaign: params.get("utm_campaign") || stored.utmCampaign || undefined,
      utmTerm: params.get("utm_term") || stored.utmTerm || q || undefined,
      utmContent: params.get("utm_content") || stored.utmContent || undefined,
    };

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as ApiError | null;

      if (!response.ok || !data?.ok) {
        if (data?.errors) {
          for (const [field, messages] of Object.entries(data.errors)) {
            if (KNOWN_FIELDS.has(field) && messages?.[0]) {
              setError(field as keyof LeadFormValues, { message: messages[0] });
            }
          }
        }
        setFormError(
          data?.message ??
            "We could not submit your request right now. Please try again in a few minutes.",
        );
        return;
      }

      router.push("/thank-you");
    } catch {
      setFormError(
        "We could not reach the server. Please check your connection and try again.",
      );
    }
  }

  return (
    <div
      id={id}
      className={cn(
        "rounded-2xl border border-teal-900/10 bg-card p-6 shadow-md sm:p-7",
        compact && "sm:p-5",
        className,
      )}
    >
      {showHeading ? (
        <div className="mb-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/80">
              <PhoneCall aria-hidden className="size-4" />
            </span>
            <h2 className="text-xl font-bold tracking-tight">
              Request a callback
            </h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Share your details and our team will call you during working hours.
            Free and no obligation.
          </p>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            Your name
          </label>
          <input
            id={`${id}-name`}
            type="text"
            autoComplete="name"
            placeholder="Full name"
            aria-invalid={Boolean(errors.name)}
            className={inputClassName}
            {...register("name")}
          />
          <FieldError message={errors.name?.message} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${id}-mobile`} className="text-sm font-medium">
            Mobile number
          </label>
          <div className="flex">
            <span className="flex h-11 items-center rounded-l-lg border border-r-0 border-input bg-muted px-3 text-sm text-muted-foreground">
              +91
            </span>
            <input
              id={`${id}-mobile`}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
              maxLength={16}
              aria-invalid={Boolean(errors.mobile)}
              className={cn(inputClassName, "rounded-l-none")}
              {...register("mobile")}
            />
          </div>
          <FieldError message={errors.mobile?.message} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${id}-city`} className="text-sm font-medium">
            City <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id={`${id}-city`}
            type="text"
            autoComplete="address-level2"
            placeholder="e.g. Pune"
            className={inputClassName}
            {...register("city")}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${id}-message`} className="text-sm font-medium">
            What would you like help with?{" "}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={`${id}-message`}
            rows={compact ? 2 : 3}
            maxLength={500}
            placeholder="Tell us about your hearing concerns or the kind of hearing aid you are considering."
            className={cn(inputClassName, "h-auto resize-y py-2.5")}
            {...register("message")}
          />
        </div>

        <div className="rounded-xl border bg-muted/40 p-3.5">
          <label className="flex items-start gap-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              aria-invalid={Boolean(errors.consent)}
              className="mt-0.5 size-4 shrink-0 rounded border-input accent-teal-700"
              {...register("consent")}
            />
            <span className="text-muted-foreground">
              {CURRENT_CONSENT.text}{" "}
              <Link href="/privacy-policy" className="font-medium text-foreground underline underline-offset-2">
                Privacy Notice
              </Link>
            </span>
          </label>
          <FieldError message={errors.consent?.message} />
        </div>

        {siteKey ? <TurnstileWidget siteKey={siteKey} onToken={handleToken} /> : null}

        <input
          type="text"
          name="honeypot"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="sr-only"
          value={honeypot}
          onChange={(event) => setHoneypot(event.target.value)}
        />

        <div aria-live="polite">
          {formError ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {formError}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={isSubmitting}
          className="h-11 w-full bg-teal-700 text-base text-white hover:bg-teal-800"
        >
          {isSubmitting ? (
            <>
              <LoaderCircle aria-hidden className="animate-spin" />
              Sending request…
            </>
          ) : (
            <>
              <PhoneCall aria-hidden />
              Request callback
            </>
          )}
        </Button>

        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-teal-700" />
          No OTP and no payment details are requested. We contact you only about
          this request and you can withdraw consent at any time.
        </p>
      </form>
    </div>
  );
}

function FieldError({ message }: { message?: ReactNode }) {
  if (!message) return null;
  return (
    <p className="flex items-center gap-1 text-xs text-destructive">
      <CircleAlert aria-hidden className="size-3.5 shrink-0" />
      {message}
    </p>
  );
}

