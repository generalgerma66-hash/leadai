# HearLead AI — SEO & Content Strategy

**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Companion docs:** [`architecture.md`](./architecture.md), [`security-rbac.md`](./security-rbac.md), [`google-sheets-schema.md`](./google-sheets-schema.md)

---

## 1. Goal

Earn organic Google traffic from people researching hearing aids in India, and convert them through honest, voluntary callback requests. No scraping, no de-anonymisation, no fabricated data.

---

## 2. Honesty rules (non-negotiable)

- No fake reviews, ratings, testimonials, certifications, addresses, prices or product specs.
- No medical claims beyond cited, verifiable sources; medical/commercial claims require reviewer approval.
- No invented clinic locations. A location page exists only for genuinely serviceable areas with verified content.
- No claim that the platform identifies individual searchers. Search Console data is aggregate.
- AI never auto-publishes. All AI output is a draft pending human review.

---

## 3. Content types and routes

| Content type | Route | Indexing |
| --- | --- | --- |
| Homepage | `/` | index |
| Catalogue | `/hearing-aids` | index |
| Product detail | `/hearing-aids/[slug]` | index |
| Brand index/detail | `/hearing-aid-brands`, `/[slug]` | index |
| Type index/detail | `/hearing-aid-types`, `/[slug]` | index |
| Pricing guidance | `/hearing-aid-prices` | index |
| State landing | `/hearing-aids-in/[state]` | index if published + substantive |
| City landing | `/hearing-aids-in/[state]/[city]` | index only if verified service + unique content |
| Blog | `/blog`, `/blog/[slug]` | index when published |
| Callback | `/book-callback` | index |
| Legal/about/contact | `/about`, `/contact`, `/privacy`, `/terms`, `/disclaimer` | index |
| Thank-you | `/thank-you` | noindex |
| Admin (all) | `/admin/*` | noindex |
| Filtered/faceted URLs | query params | canonical to base or noindex |

Gating: `NEXT_PUBLIC_ALLOW_INDEXING` controls `robots`/`sitemap` for pre-launch.

---

## 4. Keyword strategy

- Maintain a keyword inventory in the `Keywords` worksheet: term, intent, cluster, target URL, priority, status, current position (from GSC).
- Cluster by intent: informational, commercial-investigation, transactional-local, navigational.
- Map one primary keyword per page; avoid cannibalisation.
- Target long-tail, question-based queries for blog content.
- Do not target or imply medical outcomes that cannot be supported.

### Example clusters

| Cluster | Intent | Example pages |
| --- | --- | --- |
| Hearing aid basics | informational | blog explainers, `/hearing-aid-types` |
| Brand comparison | commercial investigation | `/hearing-aid-brands/[slug]` |
| Price research | commercial investigation | `/hearing-aid-prices` |
| Local availability | local | `/hearing-aids-in/[state]/[city]` |
| Product specifics | commercial investigation | `/hearing-aids/[slug]` |

---

## 5. On-page SEO requirements

Every indexable page:

- Unique `<title>` and meta description.
- One `<h1>`; logical heading hierarchy.
- Canonical URL.
- Open Graph and Twitter card metadata.
- Descriptive alt text for images.
- Internal links to related pages.
- Structured data where accurate (see §6).
- Fast, stable layout; no CLS spikes.

### Metadata ownership

- Editors write copy; SEO manager reviews titles/descriptions/keyword targeting.
- Static defaults live in `src/lib/seo`; per-entity overrides in the `Pages`/`Keywords` records.

---

## 6. Structured data (JSON-LD)

Only emit markup that is truthful:

- `Organization` — real name, logo, verified contact.
- `BreadcrumbList` — for navigable hierarchies.
- `Product` — only with verified name, brand, image, description; omit price/rating if unverified.
- `Article` / `BlogPosting` — for blog with real author and dates.
- `FAQPage` — only for genuine on-page FAQs.
- `LocalBusiness` — only for verified physical/service locations; never fabricate an address.

Do not emit review/rating/price markup without verified data.

---

## 7. Sitemap and robots

- `sitemap.ts` lists indexable URLs only; excludes admin, thank-you, drafts and noindexed facets.
- `robots.ts` disallows `/admin`, `/api`, `/thank-you`; honours `NEXT_PUBLIC_ALLOW_INDEXING`.
- Submit sitemap to Search Console after launch.
- Sitemap cached (`revalidate` ~1 hour) and revalidated on publish.

---

## 8. Location-page policy

A location page may be published/indexed only when all are true:

1. The area is genuinely serviceable (verified by the business).
2. The page has unique, substantive content (not a template swap).
3. Contact or service details are real and verified.
4. An audiologist reviewer or appropriate approver has signed off.

Otherwise the page stays unindexed or is not created. This avoids thin/duplicate pages and false locality claims.

---

## 9. Editorial workflow

```text
Draft -> In review -> Approved -> Published -> Archived
```

- Content editors create/edit drafts.
- Medical/commercial claims and product specs require reviewer approval (`content:review`).
- Publish requires reviewer approval + the relevant `*:publish` permission.
- Publishing writes audit/history, sets `published_at`, and calls `revalidateTag`.
- AI-assisted drafts carry `ai_assisted = TRUE` and cannot bypass review.

---

## 10. AI-assisted content (guarded)

- AI may draft briefs, outlines, metadata, FAQs and long-form drafts from supplied facts.
- Output is validated by Zod and linted for banned claims (prices, certifications, phone numbers, medical promises, fabricated reviews).
- AI receives only non-customer marketing inputs; never PII.
- Every job is recorded in `AiJobs` with model, tokens and cost estimate.
- Publication always requires the normal human review workflow.

---

## 11. Search Console integration

- Read-only service account added to the verified property.
- Bounded date ranges and row limits; results cached ~1 hour; aggregates only.
- Uses page/landing-page and aggregate query data.
- Feeds keyword positions into the `Keywords` inventory where useful.
- Honest attribution: GSC does not reveal every individual searcher.

---

## 12. Content quality checklist

- [ ] Answers the query in the first screen.
- [ ] Claims are sourced/verified; no fabricated specifics.
- [ ] Unique title, description, H1.
- [ ] Internal links and relevant CTAs (callback/contact).
- [ ] Images with alt text and correct dimensions.
- [ ] Mobile and accessibility checked.
- [ ] Reviewer approval recorded for medical/commercial claims.
- [ ] Canonical and indexing status correct.

---

## 13. Measurement

- Organic sessions, indexed pages, impressions/clicks and average position from GSC.
- Callback submissions and lead quality (converted/lost) from internal CRM.
- Track content performance per cluster in the `Keywords` and analytics views.
- Iterate on underperforming pages with real data; never inflate with fabricated signals.
