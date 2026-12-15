"use client";

import { useMemo, useState, useTransition, type DragEvent } from "react";
import Link from "next/link";
import { GripVertical } from "lucide-react";

import { LeadPriorityBadge } from "@/components/admin/status-badges";
import { moveLeadStageAction } from "@/features/leads/lead.actions";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";

export interface PipelineCard {
  leadId: string;
  customerName: string;
  mobile: string;
  city?: string;
  state?: string;
  productInterest?: string;
  priority: string;
  nextFollowUpAt?: string;
  assignedTo?: string;
}

export interface PipelineColumn {
  status: string;
  label: string;
  cards: PipelineCard[];
}

type BoardState = Record<string, PipelineCard[]>;

function toBoardState(columns: PipelineColumn[]): BoardState {
  return Object.fromEntries(columns.map((column) => [column.status, column.cards]));
}

export function PipelineBoard({
  columns,
  assigneeNames,
  canMove,
}: {
  columns: PipelineColumn[];
  assigneeNames: Record<string, string>;
  canMove: boolean;
}) {
  const initial = useMemo(() => toBoardState(columns), [columns]);
  const [board, setBoard] = useState<BoardState>(initial);
  const [dragLeadId, setDragLeadId] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const totals = useMemo(
    () =>
      Object.fromEntries(
        columns.map((column) => [column.status, board[column.status]?.length ?? 0]),
      ),
    [board, columns],
  );

  function moveCard(leadId: string, from: string, to: string) {
    if (from === to) return;
    setBoard((current) => {
      const source = current[from] ?? [];
      const card = source.find((item) => item.leadId === leadId);
      if (!card) return current;
      return {
        ...current,
        [from]: source.filter((item) => item.leadId !== leadId),
        [to]: [card, ...(current[to] ?? [])],
      };
    });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, to: string) {
    event.preventDefault();
    setHovered(null);
    const leadId = event.dataTransfer.getData("text/plain") || dragLeadId;
    const from = dragFrom;
    setDragLeadId(null);
    setDragFrom(null);
    if (!leadId || !from || from === to || !canMove) return;

    setError(null);
    moveCard(leadId, from, to);
    startTransition(async () => {
      const result = await moveLeadStageAction({ leadId, status: to });
      if (!result.ok) {
        moveCard(leadId, to, from);
        setError(result.error ?? "Could not move the lead. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {canMove
            ? "Drag a card into another column to update its stage."
            : "View only — you do not have permission to move leads."}
        </p>
        {isPending ? <p className="text-xs text-muted-foreground">Saving…</p> : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-4">
        {columns.map((column) => {
          const cards = board[column.status] ?? [];
          return (
            <div
              key={column.status}
              onDragOver={(event) => {
                if (!canMove || !dragLeadId) return;
                event.preventDefault();
                setHovered(column.status);
              }}
              onDragLeave={() => setHovered((current) => (current === column.status ? null : current))}
              onDrop={(event) => handleDrop(event, column.status)}
              className={cn(
                "flex w-72 shrink-0 snap-start flex-col rounded-xl border bg-muted/30",
                hovered === column.status && dragFrom !== column.status
                  ? "border-teal-500 bg-teal-50/60 dark:bg-teal-950/30"
                  : "",
              )}
            >
              <div className="flex items-center justify-between border-b px-3 py-2">
                <p className="text-sm font-medium">{column.label}</p>
                <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">
                  {totals[column.status] ?? 0}
                </span>
              </div>

              <div className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto p-2">
                {cards.length === 0 ? (
                  <p className="px-2 py-6 text-center text-xs text-muted-foreground">No leads</p>
                ) : (
                  cards.map((card) => (
                    <Link
                      key={card.leadId}
                      href={`/admin/leads/${card.leadId}`}
                      draggable={canMove}
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", card.leadId);
                        event.dataTransfer.effectAllowed = "move";
                        setDragLeadId(card.leadId);
                        setDragFrom(column.status);
                      }}
                      onDragEnd={() => {
                        setDragLeadId(null);
                        setDragFrom(null);
                        setHovered(null);
                      }}
                      className={cn(
                        "group rounded-lg border bg-card p-3 text-sm shadow-sm transition-shadow hover:shadow-md",
                        dragLeadId === card.leadId ? "opacity-50" : "",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{card.customerName}</p>
                          <p className="truncate text-xs text-muted-foreground">{card.mobile}</p>
                        </div>
                        {canMove ? (
                          <GripVertical
                            aria-hidden
                            className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                          />
                        ) : null}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <LeadPriorityBadge priority={card.priority} />
                        {card.city ? (
                          <span className="text-xs text-muted-foreground">{card.city}</span>
                        ) : null}
                      </div>

                      {card.productInterest ? (
                        <p className="mt-1.5 truncate text-xs text-muted-foreground">
                          {card.productInterest}
                        </p>
                      ) : null}

                      <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
                        <span className="truncate">
                          {card.assignedTo ? (assigneeNames[card.assignedTo] ?? "Assigned") : "Unassigned"}
                        </span>
                        <span className="shrink-0">{formatDate(card.nextFollowUpAt)}</span>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
