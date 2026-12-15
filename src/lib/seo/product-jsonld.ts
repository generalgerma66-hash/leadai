/** Product structured data, emitted only when the underlying data supports it. */

export interface ProductJsonLdInput {
  name: string;
  description?: string;
  url: string;
  image?: string;
  brandName?: string;
  price?: string;
  priceCurrency?: string;
  availability?: string;
}

export function productJsonLd(input: ProductJsonLdInput) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    url: input.url,
  };
  if (input.description) data.description = input.description;
  if (input.image) data.image = input.image;
  if (input.brandName) data.brand = { "@type": "Brand", name: input.brandName };
  if (input.price && input.priceCurrency) {
    data.offers = { "@type": "Offer", price: input.price, priceCurrency: input.priceCurrency };
  }
  if (input.availability) data.availability = input.availability;
  return data;
}
