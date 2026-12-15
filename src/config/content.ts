/**
 * Public marketing content.
 *
 * Editorial rules: no invented reviews, addresses, certifications, prices or
 * clinical claims. Everything here is general guidance and must stay accurate.
 * Brand names are trademarks of their owners and availability varies.
 */

export interface ContentFaq {
  question: string;
  answer: string;
}

export interface HearingAidType {
  slug: string;
  name: string;
  shortName: string;
  summary: string;
  bestFor: string;
  considerations: string;
}

export interface HearingAidBrand {
  slug: string;
  name: string;
  summary: string;
  focus: string;
}

export interface PriceBand {
  slug: string;
  label: string;
  range: string;
  summary: string;
  features: string[];
}

export const hearingAidTypes: HearingAidType[] = [
  {
    slug: "behind-the-ear",
    name: "Behind-the-ear (BTE)",
    shortName: "BTE",
    summary:
      "A small device sits behind the ear and sends sound through a tube to a custom earmould or dome in the ear canal.",
    bestFor:
      "Often considered for mild to profound hearing loss, and for people who prefer larger controls that are easier to handle.",
    considerations:
      "The most visible style and the largest, but typically the most robust and easiest to clean and maintain.",
  },
  {
    slug: "receiver-in-canal",
    name: "Receiver-in-canal (RIC / RITE)",
    shortName: "RIC",
    summary:
      "A slim unit sits behind the ear and a thin wire carries sound to a receiver placed inside the ear canal.",
    bestFor:
      "Commonly discussed for mild to severe hearing loss, including first-time users who want a discreet fit.",
    considerations:
      "Small and comfortable for many people, but the receiver and wire need regular care and occasional replacement.",
  },
  {
    slug: "in-the-ear",
    name: "In-the-ear (ITE)",
    shortName: "ITE",
    summary:
      "A custom-made shell fills the bowl of the outer ear and holds the electronics, microphone and battery.",
    bestFor:
      "Mild to severe hearing loss, and people who want controls they can reach without looking.",
    considerations:
      "Larger than canal styles and more visible, but usually easier to insert and operate.",
  },
  {
    slug: "in-the-canal",
    name: "In-the-canal (ITC)",
    shortName: "ITC",
    summary:
      "A smaller custom shell that sits partly in the ear canal, using the outer ear to help direct sound.",
    bestFor: "Mild to moderate hearing loss where discretion matters.",
    considerations:
      "Less visible than ITE, but smaller batteries and controls, and canal shape affects comfort.",
  },
  {
    slug: "completely-in-canal",
    name: "Completely-in-canal (CIC / IIC)",
    shortName: "CIC",
    summary:
      "Very small custom devices that sit deep in the ear canal, with some models almost invisible from the side.",
    bestFor: "Mild to moderate hearing loss for people who want maximum discretion.",
    considerations:
      "Limited space means fewer features and smaller batteries; deep fits are not comfortable for everyone.",
  },
  {
    slug: "bone-conduction",
    name: "Bone conduction and implantable options",
    shortName: "Bone conduction",
    summary:
      "These options send sound through bone rather than the ear canal, and are considered for specific types of hearing loss.",
    bestFor:
      "Certain conductive or mixed hearing losses, single-sided deafness, or when a conventional hearing aid is not suitable.",
    considerations:
      "Requires specialist assessment. Not everyone is a candidate, and some options involve a procedure.",
  },
];

export const hearingAidBrands: HearingAidBrand[] = [
  {
    slug: "signia",
    name: "Signia",
    summary:
      "A hearing-aid brand with a broad range of styles, from discreet in-canal models to rechargeable behind-the-ear devices.",
    focus: "Wide style range and rechargeable options",
  },
  {
    slug: "phonak",
    name: "Phonak",
    summary:
      "Known for connectivity features and a large portfolio across hearing-aid styles and performance levels.",
    focus: "Connectivity and accessories",
  },
  {
    slug: "oticon",
    name: "Oticon",
    summary:
      "Offers receiver-in-canal and behind-the-ear families with a focus on natural sound processing.",
    focus: "Speech clarity and open fittings",
  },
  {
    slug: "resound",
    name: "ReSound",
    summary:
      "A long-standing hearing-aid brand with rechargeable and connected models across price bands.",
    focus: "Rechargeability and app support",
  },
  {
    slug: "widex",
    name: "Widex",
    summary:
      "A brand with a reputation for sound quality and compact custom devices, alongside behind-the-ear models.",
    focus: "Sound quality and custom fits",
  },
  {
    slug: "starkey",
    name: "Starkey",
    summary:
      "Offers custom and behind-the-ear hearing aids, including health-tracking features on some models.",
    focus: "Custom devices and feature variety",
  },
];

export const priceBands: PriceBand[] = [
  {
    slug: "essential",
    label: "Essential",
    range: "₹6,000–₹18,000 per aid",
    summary:
      "Basic digital processing for quiet, one-to-one conversations. Suitable for some mild losses.",
    features: [
      "Basic noise management",
      "Standard fitting options",
      "Usually non-rechargeable",
    ],
  },
  {
    slug: "everyday",
    label: "Everyday",
    range: "₹18,000–₹45,000 per aid",
    summary:
      "A middle band with better speech clarity, more channels and options for phone or TV accessories.",
    features: [
      "Improved speech processing",
      "Bluetooth on selected models",
      "More style choices",
    ],
  },
  {
    slug: "advanced",
    label: "Advanced",
    range: "₹45,000–₹90,000 per aid",
    summary:
      "Stronger performance in noise, rechargeable options and richer connectivity features.",
    features: [
      "Advanced noise reduction",
      "Rechargeable models",
      "App-based adjustments",
    ],
  },
  {
    slug: "premium",
    label: "Premium",
    range: "₹90,000–₹2,00,000+ per aid",
    summary:
      "Top-tier processing, broad connectivity and the smallest custom or most feature-rich designs.",
    features: [
      "Flagship processing",
      "Premium connectivity",
      "Smallest custom options",
    ],
  },
];

export const howItWorks = [
  {
    step: "1",
    title: "Tell us what you need",
    description:
      "Share your name and mobile number and, if you like, the city and the kind of help you are looking for.",
  },
  {
    step: "2",
    title: "A short, no-pressure call",
    description:
      "Our team calls to understand your situation, answer questions and explain sensible next steps.",
  },
  {
    step: "3",
    title: "Choose your next step",
    description:
      "If a hearing assessment or fitting is appropriate, we explain how to arrange one with a qualified professional.",
  },
] as const;

export const homeFaqs: ContentFaq[] = [
  {
    question: "Do I need a hearing test before getting a hearing aid?",
    answer:
      "Hearing aids should be fitted after a hearing assessment by a qualified professional. The assessment confirms the type and degree of hearing loss and helps rule out conditions that need medical attention. We can explain how to arrange one.",
  },
  {
    question: "Is the callback free?",
    answer:
      "Yes. Requesting a callback is free and carries no obligation. We will explain options and you decide whether to take the next step.",
  },
  {
    question: "Will you ask me for an OTP or payment on the form?",
    answer:
      "No. The callback form asks only for your name, mobile number and consent. We never ask for an OTP, card details or payment through this form.",
  },
  {
    question: "How quickly will someone contact me?",
    answer:
      "We aim to call within one working day during business hours. If you request a callback late in the day or on a holiday, expect a call on the next working day.",
  },
  {
    question: "Which hearing-aid brand is best?",
    answer:
      "There is no single best brand. The right choice depends on your hearing profile, lifestyle, comfort and budget. A qualified professional can compare suitable options with you.",
  },
  {
    question: "Can I buy a hearing aid online without a fitting?",
    answer:
      "We do not offer a checkout-style purchase. Hearing aids need professional assessment, fitting and follow-up to be safe and effective, so we focus on connecting you with that process.",
  },
];

export const trustPoints = [
  "No OTP and no payment details on this form",
  "Consent-based contact only",
  "Guidance, not medical advice",
] as const;
