"use client";

/*
 * Animasyonları olan sayfaya eklenen küçük istemci bileşeni: çalıştırıcıyı başlatır (./motionRun.ts). Hiçbir şey
 * çizmez. Animasyonu olmayan sayfaya hiç eklenmez (../pages/route.tsx).
 *
 * Site sayfalar arasında istemcide gezinir: yol değişince eski sayfanın animasyonları sökülür, yeni sayfanın ögeleri
 * taranır. Başlatma, sayfa ekrana çizilmeden yapılır (`useLayoutEffect`): gezinmeyle gelen sayfada, görününce oynayacak
 * blok bir kare tasarımındaki hâliyle görünüp sonra başlangıç hâline sıçramaz.
 */
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { startMotion } from "./motionRun";

/**
 * Belgede aynı anda kaç `Motion` var. Çalıştırıcı bütün belgeyi tarar: sayfanın ve alt bilginin ikisi de animasyonluysa
 * yalnız ilk kurulan çalıştırır (ikincisi aynı ögeleri yeniden bağlamasın). Yol değişince hepsi söküp yeniden kurulur.
 */
let mounted = 0;

export function Motion() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    mounted += 1;
    const stop = mounted === 1 ? startMotion(document) : null;
    return () => {
      mounted -= 1;
      stop?.();
    };
  }, [pathname]);
  return null;
}
