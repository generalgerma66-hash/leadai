import type { ReactNode } from "react";

import { Container } from "./container";
import { Breadcrumbs, type Crumb } from "./breadcrumbs";

export function PageHeader({
  eyebrow,
  title,
  description,
  crumbs,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  crumbs: Crumb[];
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b bg-gradient-to-b from-teal-50/75 via-teal-50/25 to-background">
      <Container className="py-10 sm:py-14">
        <Breadcrumbs items={crumbs} />
        <div className="max-w-3xl">
          {eyebrow ? (
            <p className="mb-3 inline-flex items-center rounded-full border border-teal-200/80 bg-white/80 px-3 py-1 text-xs font-semibold tracking-wider text-teal-800 uppercase shadow-2xs">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-3xl font-bold tracking-tight text-balance text-foreground sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
              {description}
            </p>
          ) : null}
          {children}
        </div>
      </Container>
    </section>
  );
}
