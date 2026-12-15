/** LocalBusiness structured data, emitted only for genuine business locations. */

export interface LocalBusinessJsonLdInput {
  name: string;
  url: string;
  description?: string;
  address?: string;
  telephone?: string;
}

export function localBusinessJsonLd(input: LocalBusinessJsonLdInput) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: input.name,
    url: input.url,
  };
  if (input.description) data.description = input.description;
  if (input.address) data.address = input.address;
  if (input.telephone) data.telephone = input.telephone;
  return data;
}
