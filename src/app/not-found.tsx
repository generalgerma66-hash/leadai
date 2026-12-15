import Link from "next/link";

import { Container } from "@/components/public/container";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <Container className="flex min-h-screen flex-col items-center justify-center py-16 text-center">
      <p className="text-sm font-semibold tracking-wide text-teal-700 uppercase">
        404
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
        We could not find that page
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        The link may be broken or the page may have moved. You can head back home
        or explore hearing-aid guidance instead.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="h-11 bg-teal-700 px-5 text-base text-white hover:bg-teal-800">
          <Link href="/">Back to home</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
          <Link href="/hearing-aids">Explore hearing aids</Link>
        </Button>
      </div>
    </Container>
  );
}
