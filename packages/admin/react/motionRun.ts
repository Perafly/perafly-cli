/*
 * Animasyonların çalıştırıcısı: `data-pfm` taşıyan ögeleri bulur ve tetikleyicilerini bağlar (görününce, üzerine
 * gelince, basınca, sürekli, kaydırırken, imleci izlerken). Yayındaki sayfada ./Motion.tsx başlatır; düzenleyicinin
 * tuvali yalnız `playMotion` ile tek bir tetikleyiciyi önizler.
 *
 * Web Animations API ile oynatır, bağımlılığı yoktur. Satır içi stil yazmaz, CSS ile hiçbir şeyi gizlemez: betik
 * çalışmadan, ziyaretçi azaltılmış hareket istediğinde ya da tarayıcı animasyonu ögenin hâline ekleyemediğinde blok
 * tasarımdaki hâlinde durur. Sökülünce her animasyon iptal edilir, ögede iz kalmaz.
 *
 * Her animasyon ögenin kendi hâlinin üstüne eklenir (`composite: "add"`), aynı ögedeki tetikleyiciler de birbirininkine:
 *   - dönüşüm ögenin kendi dönüşümünün ardına yazılır, görünüm sarmalayıcısının dönüşü yerinde kalır. Kaydırma ekran
 *     pikselidir: ögenin kendi dönüşümünün tersiyle ögenin eksenine çevrilir; döndürülmüş ya da ölçeklenmiş blok da
 *     hâlin söylediği yöne, söylediği kadar kayar;
 *   - saydamlık, ögenin kendi saydamlığı ile hâlin yüzdesinin çarpımıdır; tasarımdakiyle arasındaki fark eklenir
 *     (aynı anda saydamlığı değiştiren iki tetikleyicinin farkları toplanır).
 * Ögenin kendi hâli (`Base`) animasyonlar başlamadan bir kez okunur.
 */
import { easingCss, parseMotion, type MotionOn, type MotionState, type MotionTrigger } from "../core/motion";

type Stop = () => void;

const noop: Stop = () => {};

/** Ögenin tasarımdaki hâli: saydamlığı ve dönüşümünün doğrusal kısmının tersi (`DOMMatrix`'in a, b, c, d sırası) */
interface Base {
  opacity: number;
  inverse: readonly [number, number, number, number];
}

interface Item {
  element: HTMLElement;
  trigger: MotionTrigger;
  base: Base;
}

/** Yatay ve dikey yönlü alanların kesri, yönsüz alanların kesri */
type Pose = [x: number, y: number, m: number];

/** `startMotion`'ın bağladığı ögelerin hâli: önizleme, çalışan animasyonların karıştığı hesaplanmış stili okumasın */
const bases = new WeakMap<Element, Base>();

/** Ögede süren önizleme: yenisi başlayınca kesilir */
const previews = new WeakMap<Element, Animation>();

/** Kaydırırken ilerlemeyi taşıyan animasyonun süresi (ms): ilerleme bu sürenin kesridir */
const SPAN = 1000;

/** Tarayıcı `linear()` eğrisini biliyor mu: ilk animasyonda bir kez sorulur */
let springs: boolean | undefined;

/** Animasyon ögenin hâline eklenebiliyor mu. Eklenemeyen tarayıcıda dönüşü ve saydamlığı ezerdi: orada hiçbir şey oynamaz */
const supported = (): boolean => typeof CSS !== "undefined" && CSS.supports("animation-composition", "add");

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Üç basamak: CSS'e üslü sayı (1e-17) gitmesin */
const round = (value: number): number => Math.round(value * 1000) / 1000;

const readBase = (element: Element): Base => {
  const style = getComputedStyle(element);
  const opacity = Number(style.opacity);
  let inverse: Base["inverse"] = [1, 0, 0, 1];
  if (style.transform && style.transform !== "none") {
    const { a, b, c, d } = new DOMMatrixReadOnly(style.transform);
    const det = a * d - b * c;
    if (Math.abs(det) > 1e-6) inverse = [d / det, -b / det, -c / det, a / det];
  }
  return { opacity: Number.isFinite(opacity) ? opacity : 1, inverse };
};

/**
 * Hâlin bir kesri, anahtar kare olarak: 0 tasarımdaki hâl, 1 tetikleyicinin hâli. `x` yatay yönlü alanların (kaydırma
 * X, dönüş, eğim X), `y` dikeylerin (kaydırma Y, eğim Y), `m` yönsüzlerin (ölçek, saydamlık) kesridir; yalnız imleci
 * izlerken ayrışırlar.
 *
 * Hangi dönüşüm işlevlerinin yazılacağını yalnız hâl belirler: bir tetikleyicinin bütün kareleri aynı işlev listesini
 * taşır, tarayıcı her işlevi kendi içinde ara değerler (360°'lik dönüş matrise çevrilip kısalmaz, tam tur olur). Etkisiz
 * işlevleri atan `transformCss` (../core/look.ts) bu yüzden burada kullanılmaz.
 */
const frame = (state: MotionState, base: Base, x: number, y = x, m = x): Keyframe => {
  const parts: string[] = [];
  if (state.offsetX !== undefined || state.offsetY !== undefined) {
    const dx = (state.offsetX ?? 0) * x;
    const dy = (state.offsetY ?? 0) * y;
    const [a, b, c, d] = base.inverse;
    parts.push(`translate(${round(a * dx + c * dy)}px, ${round(b * dx + d * dy)}px)`);
  }
  if (state.rotate !== undefined) parts.push(`rotate(${round(state.rotate * x)}deg)`);
  if (state.scaleX !== undefined || state.scaleY !== undefined) {
    parts.push(`scale(${round(1 + ((state.scaleX ?? 100) / 100 - 1) * m)}, ${round(1 + ((state.scaleY ?? 100) / 100 - 1) * m)})`);
  }
  if (state.skewX !== undefined || state.skewY !== undefined) parts.push(`skew(${round((state.skewX ?? 0) * x)}deg, ${round((state.skewY ?? 0) * y)}deg)`);
  const key: Keyframe = {};
  if (parts.length) key.transform = parts.join(" ");
  if (state.opacity !== undefined) key.opacity = round(base.opacity * (state.opacity / 100 - 1) * m);
  return key;
};

/** Tetikleyicinin hız eğrisi. `linear()` bilmeyen tarayıcıda yay, yavaşlayarak biten eğriye düşer */
const easing = (trigger: MotionTrigger): string => {
  springs ??= CSS.supports("animation-timing-function", "linear(0, 1)");
  return trigger.ease === "spring" && !springs ? "ease-out" : easingCss(trigger.ease, trigger.bounce);
};

const timing = (trigger: MotionTrigger, options: KeyframeAnimationOptions = {}): KeyframeAnimationOptions => ({
  duration: trigger.duration * 1000,
  easing: easing(trigger),
  composite: "add",
  ...options,
});

/** Yalnız tam tur (360°'nin katı) dönen hâl: tur sonunda blok başladığı hâldedir, geri sarılmadan aynı yöne döner */
const turns = (state: MotionState): boolean => state.rotate !== undefined && state.rotate % 360 === 0 && Object.keys(state).length === 1;

/**
 * Ögenin tasarımdaki kutusu, görünüm alanına göre. Yerleşimden okunur (`offsetTop`), ögenin dönüşümü sayılmaz:
 * kaydırırken ve imleci izlerken çizilen hâl ölçümü değiştirseydi ikisi birbirini kovalardı, aynı ögedeki döngü de
 * ölçümü titretirdi. Yerleşimde atası olmayan (sabit konumlu) öge ekrandaki kutusuyla ölçülür.
 */
const layoutBox = (element: HTMLElement): { left: number; top: number; width: number; height: number } => {
  const parent = element.offsetParent;
  if (!parent) return element.getBoundingClientRect();
  const rect = parent.getBoundingClientRect();
  return {
    left: rect.left + parent.clientLeft - parent.scrollLeft + element.offsetLeft,
    top: rect.top + parent.clientTop - parent.scrollTop + element.offsetTop,
    width: element.offsetWidth,
    height: element.offsetHeight,
  };
};

/**
 * Kaydırmada ve boyut değişiminde, sonraki karede bir kez yapılan ölçümler (kaydırırken, bekleyen "görününce"). Her iş
 * önce ölçer ve bir çizim döndürür; çizimler bütün ölçümlerden sonra çalışır: ölçümle çizim sırayla gelseydi her ölçüm
 * stili yeniden hesaplatırdı. Dinleyiciler yalnız iş varken durur: son iş çıkınca kalkar.
 */
type Task = () => (() => void) | undefined;

interface Watch {
  add: (task: Task) => void;
  remove: (task: Task) => void;
  /** Ölçümleri hemen yapar (başlarken: ekrandaki bloklar ilk karede doğru çizilsin) */
  run: () => void;
}

const createWatch = (): Watch & { stop: Stop } => {
  const tasks = new Set<Task>();
  let raf = 0;
  let resize: ResizeObserver | undefined;
  const run = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    const draws = [...tasks].map((task) => task());
    for (const draw of draws) draw?.();
  };
  const schedule = () => {
    raf ||= requestAnimationFrame(run);
  };
  const detach = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    resize?.disconnect();
    resize = undefined;
    removeEventListener("scroll", schedule);
    removeEventListener("resize", schedule);
  };
  return {
    add: (task) => {
      if (!resize) {
        // Görseller yüklendikçe sayfa uzar: bloklar sayfa kaymadan da yer değiştirir
        resize = new ResizeObserver(schedule);
        resize.observe(document.documentElement);
        addEventListener("scroll", schedule, { passive: true });
        addEventListener("resize", schedule);
      }
      tasks.add(task);
    },
    remove: (task) => {
      tasks.delete(task);
      if (!tasks.size) detach();
    },
    run,
    stop: () => {
      tasks.clear();
      detach();
    },
  };
};

/**
 * Görününce: blok hâlinde bekler, ekrana girince tasarımına varır, bir kez. İki işaretten önce geleni oynatır:
 *   - IntersectionObserver: ucuzdur, ama bloğun hâliyle kaydırılmış kutusunu görür. Hâli bloğu taşanı kırpan bir
 *     atanın (köşesi yuvarlak kart, bölüm) tamamen dışına iten blok onun için hiç görünmez; yatayda ekranın dışı da
 *     görünür sayılır (sayfa dikeyde kayar);
 *   - yerleşim: bekleyen blok varken her kaydırma karesinde bloğun tasarımdaki kutusu (`layoutBox`) ekranla dikeyde
 *     kesişiyor mu bakılır. Dönüşümü ve kırpan ataları saymaz: hâli ne olursa olsun blok bir kez ekrana gelince oynar.
 * Kutusu olmayan blok (gizli bir atanın içinde) kutusu olana dek bekler. Bekleyen kalmayınca ikisi de bırakılır.
 */
const bindAppear = (items: Item[], watch: Watch): Stop => {
  if (!items.length) return noop;
  const holds = new Map<Element, Animation>();
  const pending = new Set<Element>();
  const settle = () => {
    observer.disconnect();
    watch.remove(check);
  };
  const play = (element: Element) => {
    if (!pending.delete(element)) return;
    holds.get(element)?.play();
    observer.unobserve(element);
    if (!pending.size) settle();
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) if (entry.isIntersecting) play(entry.target);
    },
    { rootMargin: "0px 100% 0px 100%" },
  );
  const check: Task = () => {
    const view = innerHeight;
    const seen = items.filter(({ element }) => {
      if (!pending.has(element) || !element.offsetParent) return false;
      const box = layoutBox(element);
      return box.top <= view && box.top + box.height >= 0;
    });
    return () => {
      for (const { element } of seen) play(element);
    };
  };
  for (const { element, trigger, base } of items) {
    // Gecikmesinde de hâlinde bekler; bitince hiçbir etkisi kalmaz
    const hold = element.animate([frame(trigger.state, base, 1), frame(trigger.state, base, 0)], timing(trigger, { delay: trigger.delay * 1000, fill: "backwards" }));
    hold.pause();
    holds.set(element, hold);
    pending.add(element);
    observer.observe(element);
  }
  watch.add(check);
  return () => {
    settle();
    for (const hold of holds.values()) hold.cancel();
  };
};

/**
 * Hâle gidip dönen tetikleyici (üzerine gelince, basınca). Yön her değiştiğinde yeni animasyon eskisinin kaldığı
 * yerden başlar: yarıda dönen blok sıçramaz, dönüşte de eğri (yay) ileri yönde çalışır. Gecikme yalnız gidiştedir.
 */
const toggler = ({ element, trigger, base }: Item): { go: (target: number) => void; stop: Stop } => {
  let animation: Animation | undefined;
  let from = 0;
  let to = 0;
  const go = (target: number) => {
    if (target === to) return;
    // Eğri uygulanmış ilerleme: yay hedefi aşarken 1'i geçer, blok tam o yerden döner
    const progress = animation?.effect?.getComputedTiming().progress;
    const now = animation ? from + (to - from) * (progress ?? (animation.playState === "finished" ? 1 : 0)) : 0;
    animation?.cancel();
    from = now;
    to = target;
    animation = element.animate([frame(trigger.state, base, now), frame(trigger.state, base, target)], timing(trigger, target ? { delay: trigger.delay * 1000, fill: "both" } : {}));
  };
  return { go, stop: () => animation?.cancel() };
};

const bindHover = (item: Item): Stop => {
  const { go, stop } = toggler(item);
  // Dokunmatik ekranda üzerine gelmek yoktur: dokunuşun ürettiği giriş ve çıkış sayılmaz
  const enter = (event: PointerEvent) => {
    if (event.pointerType !== "touch") go(1);
  };
  const leave = (event: PointerEvent) => {
    if (event.pointerType !== "touch") go(0);
  };
  item.element.addEventListener("pointerenter", enter);
  item.element.addEventListener("pointerleave", leave);
  return () => {
    item.element.removeEventListener("pointerenter", enter);
    item.element.removeEventListener("pointerleave", leave);
    stop();
  };
};

const RELEASE = ["pointerup", "pointercancel", "pointerleave"] as const;

const bindPress = (item: Item): Stop => {
  const { go, stop } = toggler(item);
  const press = (event: PointerEvent) => {
    if (event.button === 0) go(1);
  };
  const release = () => go(0);
  item.element.addEventListener("pointerdown", press);
  for (const type of RELEASE) item.element.addEventListener(type, release);
  return () => {
    item.element.removeEventListener("pointerdown", press);
    for (const type of RELEASE) item.element.removeEventListener(type, release);
    stop();
  };
};

const bindLoop = ({ element, trigger, base }: Item): Stop => {
  const animation = element.animate(
    [frame(trigger.state, base, 0), frame(trigger.state, base, 1)],
    timing(trigger, { delay: trigger.delay * 1000, iterations: Infinity, direction: turns(trigger.state) ? "normal" : "alternate" }),
  );
  return () => animation.cancel();
};

/**
 * Kaydırırken: ilerleme bloğun ekrandaki yolundan gelir. Üst kenarı ekranın alt kenarındayken hâlinde, ortası ekranın
 * ortasına varınca tasarımındadır; aradaki yolu eğri (`ease`) biçimler, süre ve gecikme kullanılmaz. Sayfa o kadar
 * kaymıyorsa (sayfanın sonundaki blok) yol sayfanın sonunda biter: blok her durumda tasarımına varabilir. Ölçüm ve
 * çizim kaydırma olayında değil, sonraki karede ve karede bir kez yapılır (`Watch`).
 */
const bindScroll = (items: Item[], watch: Watch): Stop => {
  if (!items.length) return noop;
  const tracks = items.map(({ element, trigger, base }) => {
    const animation = element.animate([frame(trigger.state, base, 1), frame(trigger.state, base, 0)], { duration: SPAN, easing: easing(trigger), composite: "add", fill: "both" });
    animation.pause();
    return { element, animation };
  });
  const update: Task = () => {
    const view = innerHeight;
    const y = scrollY;
    const end = document.documentElement.scrollHeight - view;
    const progress = tracks.map(({ element }) => {
      if (!element.isConnected) return null;
      const box = layoutBox(element);
      const start = y + box.top - view;
      const stop = Math.min(y + box.top + (box.height - view) / 2, end);
      return stop > start ? clamp((y - start) / (stop - start), 0, 1) : 1;
    });
    return () =>
      tracks.forEach(({ animation }, index) => {
        const value = progress[index];
        if (value !== null) animation.currentTime = SPAN * value;
      });
  };
  watch.add(update);
  return () => {
    watch.remove(update);
    for (const { animation } of tracks) animation.cancel();
  };
};

/**
 * İmleci izlerken: blok imlece doğru yönelir. İmlecin bloğun ortasından uzaklığı her eksende −1 … 1'e çevrilir (±1,
 * ekranın bloğa en uzak köşesinin uzaklığı); hâl bu oranla çizilir: kaydırma X, dönüş ve eğim X yatay orana, kaydırma Y
 * ve eğim Y dikey orana, ölçek ve saydamlık uzaklığın büyüklüğüne uyar. Poz imlece `duration` içinde yetişir (üstel
 * yumuşatma); imleç pencereden çıkınca blok tasarımına döner. Poz yerine oturunca kare döngüsü durur.
 */
const bindFollow = (items: Item[]): Stop => {
  if (!items.length) return noop;
  const tracks = items.map(({ element, trigger, base }) => {
    const rest = frame(trigger.state, base, 0);
    const effect = new KeyframeEffect(element, [rest, rest], { duration: 1, fill: "both", composite: "add" });
    const animation = new Animation(effect, document.timeline);
    animation.pause();
    return { element, trigger, base, effect, animation, now: [0, 0, 0] as Pose };
  });
  let pointer: { x: number; y: number } | null = null;
  let raf = 0;
  let last = 0;
  const tick = (time: number) => {
    raf = 0;
    // Uzun bir aradan sonraki ilk kare bir kare sayılır
    const dt = last ? Math.min(time - last, 100) : 16;
    last = time;
    let moving = false;
    // Önce hepsi ölçülür, sonra hepsi çizilir (kaydırırkendeki gibi)
    const aims = tracks.map(({ element }): Pose => {
      if (!pointer || !element.isConnected) return [0, 0, 0];
      const box = layoutBox(element);
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const x = clamp((pointer.x - cx) / Math.max(cx, innerWidth - cx, 1), -1, 1);
      const y = clamp((pointer.y - cy) / Math.max(cy, innerHeight - cy, 1), -1, 1);
      return [x, y, Math.min(1, Math.hypot(x, y) / Math.SQRT2)];
    });
    tracks.forEach((track, index) => {
      const aim = aims[index];
      const k = 1 - Math.exp(-dt / (track.trigger.duration * 250));
      const near = (axis: number) => (Math.abs(aim[axis] - track.now[axis]) < 0.001 ? aim[axis] : track.now[axis] + (aim[axis] - track.now[axis]) * k);
      const now: Pose = [near(0), near(1), near(2)];
      if (now.some((value, axis) => value !== aim[axis])) moving = true;
      track.now = now;
      const key = frame(track.trigger.state, track.base, ...now);
      track.effect.setKeyframes([key, key]);
    });
    if (moving) raf = requestAnimationFrame(tick);
    else last = 0;
  };
  const schedule = () => {
    raf ||= requestAnimationFrame(tick);
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  };
  const out = (event: PointerEvent) => {
    if (event.relatedTarget) return;
    pointer = null;
    schedule();
  };
  // Sayfa kayınca blok imlecin altında yer değiştirir
  const scroll = () => {
    if (pointer) schedule();
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerout", out);
  addEventListener("scroll", scroll, { passive: true });
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", move);
    removeEventListener("pointerout", out);
    removeEventListener("scroll", scroll);
    for (const { animation } of tracks) animation.cancel();
  };
};

/** `root` içindeki bütün animasyonları bağlar; dönen fonksiyon hepsini söker */
export const startMotion = (root: ParentNode): (() => void) => {
  if (!supported() || matchMedia("(prefers-reduced-motion: reduce)").matches) return noop;
  const elements = [...root.querySelectorAll<HTMLElement>("[data-pfm]")];
  if (!elements.length) return noop;
  const kinds: Record<MotionOn, Item[]> = { appear: [], hover: [], press: [], loop: [], scroll: [], follow: [] };
  // Önce bütün ögelerin hâli okunur, sonra animasyonlar başlar: hiçbir ölçüme bir animasyon karışmasın
  for (const element of elements) {
    const base = readBase(element);
    bases.set(element, base);
    for (const trigger of parseMotion(element.dataset.pfm)) {
      if (Object.keys(trigger.state).length) kinds[trigger.on].push({ element, trigger, base });
    }
  }
  const watch = createWatch();
  const stops = [
    bindAppear(kinds.appear, watch),
    bindScroll(kinds.scroll, watch),
    bindFollow(kinds.follow),
    ...kinds.loop.map(bindLoop),
    ...kinds.hover.map(bindHover),
    ...kinds.press.map(bindPress),
  ];
  // Ekrandaki bloklar ilk karede doğru çizilsin: kaydırırken ilerlemesi, görününce oynaması beklemez
  watch.run();
  return () => {
    for (const stop of stops) stop();
    watch.stop();
    for (const element of elements) bases.delete(element);
  };
};

/**
 * Tek bir tetikleyiciyi, tetiklenmesini beklemeden bir kez oynatır (düzenleyicideki "Önizle"): görününce ve kaydırırken
 * hâlden tasarıma; üzerine gelince, basınca ve imleci izlerken hâle gidip döner; sürekli iki tur. Aynı ögedeki önceki
 * önizlemeyi keser, bitince iz bırakmaz. Azaltılmış hareket istense de oynar: kişi görmek için bastı.
 */
export const playMotion = (element: Element, trigger: MotionTrigger): void => {
  previews.get(element)?.cancel();
  if (!supported()) return;
  const base = bases.get(element) ?? readBase(element);
  const { on, state } = trigger;
  const arrives = on === "appear" || on === "scroll";
  const turning = on === "loop" && turns(state);
  const animation = element.animate(
    arrives ? [frame(state, base, 1), frame(state, base, 0)] : [frame(state, base, 0), frame(state, base, 1)],
    timing(trigger, {
      // Kaydırırken ve imleci izlerken gecikme yoktur
      delay: on === "scroll" || on === "follow" ? 0 : trigger.delay * 1000,
      // Bir tur: gidiş ve dönüş; tam tur dönen döngüde bir dönüş
      iterations: arrives ? 1 : on !== "loop" ? 2 : turning ? 2 : 4,
      direction: turning ? "normal" : "alternate",
      // Hâlden başlayan, gecikmesinde de hâlinde bekler
      fill: arrives ? "backwards" : "none",
    }),
  );
  previews.set(element, animation);
};
