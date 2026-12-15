import "server-only";

import { logger } from "@/lib/logging";
import { createId } from "@/lib/utils/id";

import { splitRecipients } from "./http";
import type { LeadTables } from "./lead.types";

/**
 * Lead-notification adapter boundary.
 *
 * The default implementation writes provider-agnostic outbox rows to the
 * `Notifications` worksheet for the configured sales recipients. Email or
 * other providers can later implement `LeadNotificationAdapter` without
 * changing the submission workflow. Payloads intentionally contain only the
 * lead id and non-PII attribution fields — never a phone number or name.
 */
export interface LeadCreatedNotification {
  leadId: string;
  nowIso: string;
  source?: string;
  medium?: string;
  campaign?: string;
  landingPage?: string;
}

export interface LeadNotificationAdapter {
  notifyLeadCreated(event: LeadCreatedNotification): Promise<void>;
}

export function createOutboxLeadNotificationAdapter(
  tables: LeadTables,
  recipientsInput: string,
): LeadNotificationAdapter {
  const recipients = splitRecipients(recipientsInput);

  return {
    async notifyLeadCreated(event) {
      if (recipients.length === 0) return;

      for (const recipient of recipients) {
        try {
          await tables.notifications.append({
            notification_id: createId("NOTIF"),
            channel: "email",
            recipient,
            template: "lead.created",
            subject: "New callback request",
            payload_json: JSON.stringify({
              leadId: event.leadId,
              source: event.source,
              medium: event.medium,
              campaign: event.campaign,
              landingPage: event.landingPage,
            }),
            status: "pending",
            attempts: 0,
            related_entity_type: "lead",
            related_entity_id: event.leadId,
            scheduled_for: event.nowIso,
            created_at: event.nowIso,
            updated_at: event.nowIso,
            version: 1,
          });
        } catch (error) {
          logger.error("Failed to enqueue lead notification", {
            leadId: event.leadId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    },
  };
}
