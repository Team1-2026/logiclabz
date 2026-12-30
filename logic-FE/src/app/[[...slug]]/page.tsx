import type { Metadata } from "next";
import App from "@/App";
import {
  SITE_NAME,
  absoluteUrl,
  buildLocalBusinessJsonLd,
  buildOrganizationJsonLd,
  buildWebPageJsonLd,
  buildWebSiteJsonLd,
  getPageSeo,
} from "@/lib/seo";

const NOINDEX_ROUTES = new Set(["/login", "/portal", "/payment/callback"]);

function resolvePath(slug?: string[]): string {
  if (!slug || slug.length === 0) return "/";
  return `/${slug.join("/")}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pathname = resolvePath(slug);
  const seo = getPageSeo(pathname);
  const canonical = absoluteUrl(pathname);
  const isPrivate = NOINDEX_ROUTES.has(pathname);

  return {
    title: {
      absolute: seo.title,
    },
    description: seo.description,
    keywords: seo.keywords,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: canonical,
      siteName: SITE_NAME,
      title: seo.title,
      description: seo.description,
      images: [
        {
          url: "/logo.png",
          width: 512,
          height: 512,
          alt: `${SITE_NAME} logo`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: ["/logo.png"],
    },
    robots: isPrivate
      ? { index: false, follow: false }
      : { index: true, follow: true },
  };
}

export default async function CatchAllPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const pathname = resolvePath(slug);
  const seo = getPageSeo(pathname);

  const schemas = [
    buildOrganizationJsonLd(),
    buildLocalBusinessJsonLd(),
    buildWebSiteJsonLd(),
    buildWebPageJsonLd(pathname, seo.title, seo.description),
  ];

  return (
    <>
      {pathname === "/" && (
        <link
          rel="preload"
          as="image"
          href="/marketing/hero-ai-laptop.jpg"
          fetchPriority="high"
        />
      )}
      <script
        id="logiclabz-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemas) }}
      />
      <App initialPath={pathname} />
    </>
  );
}
