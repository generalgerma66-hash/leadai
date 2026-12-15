export interface SiteMediaAsset {
  name: string;
  key: string;
  url: string;
  alt: string;
  contentType: string;
}

export const SITE_MEDIA = {
  "hero-hearing-care.jpg": {
    name: "hero-hearing-care.jpg",
    key: "public/site/hero-hearing-care.jpg",
    url: "/api/site-media/hero-hearing-care.jpg",
    alt: "Hearing-care specialist consulting with a senior patient in a bright clinic",
    contentType: "image/jpeg",
  },
  "type-ric.jpg": {
    name: "type-ric.jpg",
    key: "public/site/type-ric.jpg",
    url: "/api/site-media/type-ric.jpg",
    alt: "Receiver-in-canal (RIC) digital hearing aid with thin wire and ear dome",
    contentType: "image/jpeg",
  },
  "type-bte.jpg": {
    name: "type-bte.jpg",
    key: "public/site/type-bte.jpg",
    url: "/api/site-media/type-bte.jpg",
    alt: "Behind-the-ear (BTE) digital hearing aid with acoustic tube and earmould",
    contentType: "image/jpeg",
  },
  "type-itc.jpg": {
    name: "type-itc.jpg",
    key: "public/site/type-itc.jpg",
    url: "/api/site-media/type-itc.jpg",
    alt: "Custom-molded in-the-canal (ITC) hearing aid",
    contentType: "image/jpeg",
  },
  "type-cic.jpg": {
    name: "type-cic.jpg",
    key: "public/site/type-cic.jpg",
    url: "/api/site-media/type-cic.jpg",
    alt: "Ultra-compact completely-in-canal (CIC) hearing aid",
    contentType: "image/jpeg",
  },
  "charging-case.jpg": {
    name: "charging-case.jpg",
    key: "public/site/charging-case.jpg",
    url: "/api/site-media/charging-case.jpg",
    alt: "Rechargeable hearing aids resting inside a portable charging case",
    contentType: "image/jpeg",
  },
} as const satisfies Record<string, SiteMediaAsset>;

export type SiteMediaName = keyof typeof SITE_MEDIA;

export function getSiteMediaAsset(name: string): SiteMediaAsset | undefined {
  return (SITE_MEDIA as Record<string, SiteMediaAsset>)[name];
}

export function getHearingAidTypeImage(slug: string): SiteMediaAsset {
  switch (slug) {
    case "behind-the-ear":
      return SITE_MEDIA["type-bte.jpg"];
    case "receiver-in-canal":
      return SITE_MEDIA["type-ric.jpg"];
    case "in-the-ear":
    case "in-the-canal":
      return SITE_MEDIA["type-itc.jpg"];
    case "completely-in-canal":
      return SITE_MEDIA["type-cic.jpg"];
    default:
      return SITE_MEDIA["charging-case.jpg"];
  }
}
