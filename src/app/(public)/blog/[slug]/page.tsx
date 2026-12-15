import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";

import { Container } from "@/components/public/container";
import { CallbackForm } from "@/components/public/callback-form";
import { CtaBand } from "@/components/public/cta-band";
import { JsonLd } from "@/components/public/json-ld";
import { PageHeader } from "@/components/public/page-header";
import { loadPublishedBlogPost, staticBlogFallback } from "@/features/blog/blog.public";
import { articleJsonLd } from "@/lib/seo/jsonld";
import { buildMetadata } from "@/lib/seo/metadata";

export function generateStaticParams() {
  return staticBlogFallback().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await loadPublishedBlogPost(slug);
  if (!article) {
    return buildMetadata({
      title: "Article not found",
      description: "This article could not be found.",
      path: `/blog/${slug}`,
      noindex: true,
    });
  }

  return buildMetadata({
    title: article.title,
    description: article.description,
    path: `/blog/${article.slug}`,
    keywords: [article.category, "hearing aids India"],
    noindex: article.noindex,
  });
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await loadPublishedBlogPost(slug);
  if (!article) notFound();

  return (
    <>
      <JsonLd
        data={articleJsonLd({
          title: article.title,
          description: article.description,
          path: `/blog/${article.slug}`,
          published: article.published,
          updated: article.updated,
        })}
      />

      <PageHeader
        eyebrow={article.category}
        title={article.title}
        description={article.description}
        crumbs={[
          { name: "Blog", path: "/blog" },
          { name: article.title, path: `/blog/${article.slug}` },
        ]}
      >
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Clock aria-hidden className="size-4" />
            {article.readingMinutes} min read
          </span>
          <span>Updated {formatDate(article.updated)}</span>
        </p>
      </PageHeader>

      <Container className="py-12">
        <article className="mx-auto max-w-3xl">
          <div className="space-y-8">
            {article.sections.map((section) => (
              <section key={section.heading}>
                <h2 className="text-xl font-semibold tracking-tight text-foreground">
                  {section.heading}
                </h2>
                <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  {section.bullets ? (
                    <ul className="list-disc space-y-1.5 pl-5">
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>{bullet}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border bg-muted/40 p-5 text-sm leading-relaxed text-muted-foreground">
            <p>
              This guide is general information, not medical advice. Hearing aids
              should be assessed and fitted by a qualified professional. For urgent
              ear symptoms, contact a doctor.
            </p>
            <p className="mt-3">
              <Link
                href="/disclaimer"
                className="font-medium text-foreground underline underline-offset-2"
              >
                Read the full disclaimer
              </Link>
            </p>
          </div>

          <div className="mt-8">
            <Link
              href="/blog"
              className="text-sm font-semibold text-teal-700 hover:text-teal-800"
            >
              ← Back to all guides
            </Link>
          </div>
        </article>
      </Container>

      <Container className="py-12 lg:py-16">
        <h2 className="text-2xl font-semibold tracking-tight">Request a callback</h2>
        <p className="mt-2 text-muted-foreground">
          Tell us what you are weighing and we will help.
        </p>
        <div className="mt-6 max-w-xl">
          <CallbackForm id="blog-article-callback" compact />
        </div>
      </Container>

      <CtaBand />
    </>
  );
}
