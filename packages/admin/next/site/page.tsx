import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NOT_FOUND_METADATA } from "@site/server";
import { normalizePath } from "../../core/page";
import { pathProblem } from "../../pages/paths";
import { SitePageView, sitePageMetadata } from "../../pages/route";

/*
 * Düzenleyiciyle kurulan sayfalar (/admin/pages → "Yeni sayfa"). Site bu dosyayı her adresi yakalayan rotasından
 * (`app/(site)/[...path]/page.tsx`) yeniden dışa aktarır. Kodda kendi rotası olan her adres bundan önce eşleşir;
 * buraya yalnız geri kalanlar düşer: kurulmuş bir sayfanın adresi ya da hiçbir şeyin olmadığı bir adres.
 *
 * Derlemede hiçbir adres üretilmez (boş liste): sayfa ilk ziyarette çizilip önbelleğe girer, yayınlandığında ya da
 * yayından kalktığında `pages` etiketiyle yenilenir (../../actions/pageActions.ts). Olmayan adresin "bulunamadı"
 * yanıtı da aynı etiketle durur: o adrese sonradan sayfa kurulursa görünür.
 */
export function generateStaticParams(): { path: string[] }[] {
  return [];
}

interface RouteProps {
  params: Promise<{ path: string[] }>;
}

/**
 * Adres parçalarından sayfa adresi; burada sayfa olamayacak bir adresse `null`.
 *
 * Kurala uymayan adres (büyük harf, nokta, kodlanmış karakter) Perafly'a hiç sorulmadan elenir: `/favicon.png` ya
 * da `/wp-login.php` gibi istekler birer okuma açmaz. Parçanın içinde bölü (`%2F`) varsa adres başka bir sayfanın
 * adresine dönüşebilirdi; o da elenir.
 */
const pagePath = (segments: readonly string[]): string | null => {
  if (segments.some((segment) => segment.includes("/"))) return null;
  const path = normalizePath(`/${segments.join("/")}`);
  return pathProblem(path) === null ? path : null;
};

export async function generateMetadata(props: RouteProps): Promise<Metadata> {
  const path = pagePath((await props.params).path);
  return path === null ? NOT_FOUND_METADATA : sitePageMetadata(path);
}

export default async function CustomPage(props: RouteProps) {
  const path = pagePath((await props.params).path);
  if (path === null) notFound();
  return <SitePageView path={path} />;
}
