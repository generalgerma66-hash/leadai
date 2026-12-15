import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { loadPublishedBlogPosts } from "@/features/blog/blog.public";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Hearing aid guides and articles",
  description:
    "Practical guides on choosing hearing aids, understanding prices and comparing styles, written for people in India.",
  path: "/blog",
  keywords: ["hearing aid guide", "hearing aid articles India"],
});

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function BlogIndexPage() {
  const articles = (await loadPublishedBlogPosts()).sort((a, b) =>
    b.published.localeCompare(a.published),
  );

  return (
    <>
      <PageHeader
        eyebrow="Guides"
        title="Hearing aid guides and articles"
        description="Clear, practical explanations to help you ask better questions and make calmer decisions."
        crumbs={[{ name: "Blog", path: "/blog" }]}
      />

      <Container className="py-12 lg:py-16">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <article
              key={article.slug}
              className="flex flex-col rounded-2xl border bg-card p-6"
            >
              <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                {article.category}
              </p>
              <h2 className="mt-2 text-lg font-semibold leading-snug">
                <Link href={`/blog/${article.slug}`} className="hover:underline">
                  {article.title}
                </Link>
              </h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                {article.description}
              </p>
              <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Clock aria-hidden className="size-3.5" />
                  {article.readingMinutes} min read
                </span>
                <span>{formatDate(article.updated)}</span>
              </div>
              <Link
                href={`/blog/${article.slug}`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-800"
              >
                Read the guide
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </article>
          ))}
        </div>
      </Container>

      <Container className="py-12 lg:py-16">
        <h2 className="text-2xl font-semibold tracking-tight">Request a callback</h2>
        <p className="mt-2 text-muted-foreground">
          Tell us what you are weighing and we will help.
        </p>
        <div className="mt-6 max-w-xl">
          <CallbackForm id="blog-callback" compact />
        </div>
      </Container>

      <CtaBand />
    </>
  );
}
