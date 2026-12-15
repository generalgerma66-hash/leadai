import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { KeywordStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { flattenSearchParams } from "@/features/admin/search-params";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  archiveKeywordAction,
  createKeywordAction,
  updateKeywordAction,
} from "@/features/keywords/keyword.actions";
import {
  KEYWORD_INTENTS,
  KEYWORD_STATUSES,
  type KeywordIntent,
} from "@/features/keywords/keyword.schema";
import { listKeywords } from "@/features/keywords/keyword.service";
import { can } from "@/lib/auth/guards";
import { formatDate, formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Keywords",
};

export default async function KeywordsPage(props: PageProps<"/admin/seo/keywords">) {
  const user = await requirePagePermission("keywords:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const keywords = await listKeywords(user, {
    q: flat.q,
    intent: flat.intent,
    status: flat.status,
    topic: flat.topic,
  });
  const canWrite = can(user, "keywords:write");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Keyword inventory"
        description="Plan target keywords by intent and location. Search volumes are shown only with a documented source."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/seo">SEO overview</Link>
          </Button>
        }
      />

      <form
        method="get"
        className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="keyword-search">Search</Label>
          <Input id="keyword-search" name="q" defaultValue={flat.q ?? ""} placeholder="Keyword, topic or URL" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="keyword-intent-filter">Intent</Label>
          <Select id="keyword-intent-filter" name="intent" defaultValue={flat.intent ?? ""}>
            <option value="">All intents</option>
            {KEYWORD_INTENTS.map((intent) => (
              <option key={intent} value={intent}>
                {humanize(intent)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="keyword-status-filter">Status</Label>
          <Select id="keyword-status-filter" name="status" defaultValue={flat.status ?? ""}>
            <option value="">All statuses</option>
            {KEYWORD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {humanize(status)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="keyword-topic-filter">Topic cluster</Label>
          <Input id="keyword-topic-filter" name="topic" defaultValue={flat.topic ?? ""} />
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
          <Button type="submit" size="sm">
            Filter
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/admin/seo/keywords">Reset</Link>
          </Button>
        </div>
      </form>

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Add a keyword</CardTitle>
            <CardDescription>
              Never enter invented search volumes. A monthly volume requires a documented source.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Open keyword form</summary>
              <form action={createKeywordAction} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="kw-keyword">Keyword</Label>
                  <Input id="kw-keyword" name="keyword" required minLength={2} maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-intent">Search intent</Label>
                  <Select id="kw-intent" name="intent" defaultValue="informational">
                    {KEYWORD_INTENTS.map((intent) => (
                      <option key={intent} value={intent}>
                        {humanize(intent)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-status">Content status</Label>
                  <Select id="kw-status" name="status" defaultValue="idea">
                    {KEYWORD_STATUSES.filter((status) => status !== "archived").map((status) => (
                      <option key={status} value={status}>
                        {humanize(status)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-state">Target location (state)</Label>
                  <Input id="kw-state" name="state" maxLength={120} placeholder="e.g. Maharashtra or ALL" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-city">Target city</Label>
                  <Input id="kw-city" name="location" maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-topic">Topic cluster</Label>
                  <Input id="kw-topic" name="topic" maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-target">Target URL</Label>
                  <Input id="kw-target" name="target_url" maxLength={300} placeholder="/hearing-aid-prices" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-priority">Priority (1-5)</Label>
                  <Input id="kw-priority" name="priority" type="number" min={1} max={5} defaultValue={3} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-volume">Monthly volume</Label>
                  <Input id="kw-volume" name="monthly_volume" inputMode="numeric" placeholder="leave blank if unknown" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-volume-source">Volume source</Label>
                  <Input id="kw-volume-source" name="volume_source" maxLength={300} placeholder="e.g. Google Keyword Planner export, 2026-12" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-difficulty">Difficulty</Label>
                  <Input id="kw-difficulty" name="difficulty" inputMode="numeric" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="kw-difficulty-source">Difficulty source</Label>
                  <Input id="kw-difficulty-source" name="difficulty_source" maxLength={300} />
                </div>
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                  <Label htmlFor="kw-notes">Notes</Label>
                  <Textarea id="kw-notes" name="notes" maxLength={1000} className="min-h-16" />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <SubmitButton size="sm" pendingLabel="Adding...">
                    Add keyword
                  </SubmitButton>
                </div>
              </form>
            </details>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {keywords.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<KeyRound aria-hidden className="size-4" />}
              title="No keywords found"
              description="Add a keyword manually or adjust the filters."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Keyword</TableHead>
                <TableHead>Intent</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Cluster</TableHead>
                <TableHead>Target URL</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Impr.</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">Avg pos.</TableHead>
                <TableHead>Updated</TableHead>
                {canWrite ? <TableHead className="pr-5 text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {keywords.map((keyword) => (
                <TableRow key={keyword.id}>
                  <TableCell className="pl-5">
                    <p className="font-medium">{keyword.keyword}</p>
                    {keyword.monthlyVolume !== undefined ? (
                      <p className="text-xs text-muted-foreground">
                        {keyword.monthlyVolume}/mo
                        {keyword.volumeSource ? ` · ${keyword.volumeSource}` : ""}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">No sourced volume</p>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {humanize(keyword.intent as KeywordIntent)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {[keyword.location, keyword.state].filter(Boolean).join(", ") || "ALL"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{keyword.topic ?? "-"}</TableCell>
                  <TableCell className="max-w-48 truncate text-xs text-muted-foreground">
                    {keyword.targetUrl ?? "-"}
                  </TableCell>
                  <TableCell>
                    <KeywordStatusBadge status={keyword.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {keyword.impressions.toLocaleString("en-IN")}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {keyword.clicks.toLocaleString("en-IN")}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{keyword.ctrPercent}%</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {keyword.averagePosition ?? "-"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {keyword.lastUpdated ? formatDateTime(keyword.lastUpdated) : formatDate(keyword.updatedAt)}
                  </TableCell>
                  {canWrite ? (
                    <TableCell className="pr-5 text-right">
                      <details className="text-left">
                        <summary className="cursor-pointer text-xs font-medium">Edit</summary>
                        <form action={updateKeywordAction} className="mt-2 w-48 space-y-2">
                          <input type="hidden" name="keywordId" value={keyword.id} />
                          <Select name="status" defaultValue={keyword.status} aria-label="Status">
                            {KEYWORD_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {humanize(status)}
                              </option>
                            ))}
                          </Select>
                          <Select name="intent" defaultValue={keyword.intent} aria-label="Intent">
                            {KEYWORD_INTENTS.map((intent) => (
                              <option key={intent} value={intent}>
                                {humanize(intent)}
                              </option>
                            ))}
                          </Select>
                          <Input name="topic" defaultValue={keyword.topic ?? ""} placeholder="Topic cluster" />
                          <Input name="target_url" defaultValue={keyword.targetUrl ?? ""} placeholder="Target URL" />
                          <div className="flex gap-2">
                            <SubmitButton size="sm" pendingLabel="Saving...">
                              Save
                            </SubmitButton>
                          </div>
                        </form>
                        <form action={archiveKeywordAction} className="mt-2">
                          <input type="hidden" name="keywordId" value={keyword.id} />
                          <SubmitButton size="sm" variant="destructive" pendingLabel="Archiving...">
                            Archive
                          </SubmitButton>
                        </form>
                      </details>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <p className="text-xs text-muted-foreground">
        Monthly search volumes are shown only when a documented source is recorded.
      </p>
    </div>
  );
}
