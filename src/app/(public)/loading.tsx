import { Container } from "@/components/public/container";
import { Skeleton } from "@/components/ui/skeleton";

export default function PublicLoading() {
  return (
    <Container className="space-y-6 py-12" aria-label="Loading page">
      <Skeleton className="h-10 w-64 max-w-full" />
      <Skeleton className="h-5 w-[32rem] max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-44 w-full" />
        ))}
      </div>
    </Container>
  );
}
