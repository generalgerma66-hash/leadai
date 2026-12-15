/**
 * Versioned callback consent text.
 *
 * Consent is explicit: the user must tick a box that names this exact text.
 * When the wording changes, add a new version here and a matching
 * `ConsentVersions` row; never edit a version that has already been used.
 */

export const CURRENT_CONSENT = {
  version: "2026-12-v1",
  effectiveFrom: "2026-12-01T00:00:00.000Z",
  text:
    "I agree to be contacted by HearLead AI about hearing-aid options and related services. I understand this is not medical advice, that I can withdraw consent at any time, and that my details will be handled as described in the Privacy Notice.",
} as const;

export type ConsentVersion = typeof CURRENT_CONSENT.version;
