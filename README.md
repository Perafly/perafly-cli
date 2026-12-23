# perafly-cli

**`perafly` komutu (kısa adı `pf`): bir klasörü canlı adrese çevirir, ajanları Perafly'a bağlar.**

> **Durum (23 Aralık 2026): Faz 3–14 komutları çalışıyor. Bu belge `perafly@0.11.0` içindir.** Faz 3: `login`
> (cihaz akışı, `--token-stdin`), `logout`, `whoami`, `teams ls`, `profiles`, `switch`, `init`, `link`, `unlink`,
> `status`, `open`, `publish` (hesapsız yayın dahil), `versions`, `promote`, `rollback`, `operations get|wait`,
> `projects ls|get|create|update|rm|claim`, `logs build`. Faz 4: onay bekleme (`publish`, `promote`, `rollback`;
> `--no-wait` → `approval_required`), `operations resume`, `login --handoff`, `api-keys ls|create|revoke`, `mcp`
> (yerel MCP), `mcp proxy`, `mcp install`, `setup agent`, `skills/perafly`, `plugins/`. Faz 5: `usage`. Faz 6: `agent`, `agent ls|attach|say|stop|budget|allow|deny`. Faz 7: `logs [access|runtime|build]` (`--follow`), `metrics`, `top`. Faz 8: `share`, `share public|private|link|password|add|rm`, `domains ls|add|check|rm`. Faz 9: `data collections`,
> `data ls|get|add|update|rm|export|keys|hooks`, `env ls|set|rm`, `storage ls|put|get|mv|rm|sync`, `sftp ls|add|rm`. Faz 10:
> `git [status]`, `git remote`, `git credential`, `git set|disconnect|builds|approve`, `git create|sync` (yayını GitHub'a yazma), `branches`, CI'da `publish`'in dal
> ve işleme algılaması (`--branch`, `--commit`). Faz 11: `api`, `inspect`, `docs`, `doctor` (§2.9),
> `publish --access`, `agent --session|--new|--detach`. Faz 12: `data apply`, `data publish|unpublish`,
> `data revisions ls|get|restore`, `data ls|get --draft`, `data add|update --publish`, `users`, `roles`, `studio` (§2.10)
> ve sitelerin kullandığı `@perafly/site` paketi (`packages/site`), örnek tema (`examples/content-site`). Faz 13:
> sitelerin yönetim paketi `@perafly/admin` (`packages/admin`; kendi komutu `perafly-admin init|routes|doctor`). Faz 14
> (0.11.0): `store summary`, `store products|categories|tags|discounts|customers|orders`, `extensions` (§2.11),
> `init --template <shop|content>` ve `templates` (§2.12), `data apply --no-hooks`.
> Planlananlar (kodda yok): `projects transfer` (backend ucu yok),
> `publish --build-command` ve diğer `build` bayrakları, `skills status|remove` ve `plugins` komutları (beceri bugün
> `setup agent` ile kurulur). Kurulum:
> `npm install && npm run build`, sonra `node dist/cli.js`. Denetim: `npm run typecheck && npm test && npm run build`.

npm paketi `perafly`; Node + TypeScript. Açık API `https://api.perafly.com/v1` ile konuşur ve yerel MCP sunucusunu aynı
pakette taşır. Spacefast'in `sf` komutunun ([belgeler](https://spacefast.com/docs/cli/)) Perafly karşılığıdır; davranış
uyarlanır, metin kopyalanmaz. Bağlayıcı kaynak [`perafly-backend/README.md`](../perafly-backend/README.md)'dir (aşağıda
"backend"): kavramlar (takım, proje, sürüm, canlı kanal, önizleme, çalışma alanı, ajan oturumu, işlem, sahiplenme),
kimlikler, yayın akışı, izinler, açık API ve faz numaraları oradan gelir; çelişkide backend geçerlidir. Komut adları,
bayraklar ve CLI'a özgü davranışlar öneridir; Faz 3 başında OpenAPI işlem adlarıyla birlikte kesinleşir. Karara
bağlanmamış konular [Açık sorular](#açık-sorular) bölümündedir.

| Repo | Rol | Yayın |
| --- | --- | --- |
| `perafly-backend` | API, yayın hattı, barındırılan MCP, ajan oturumları; ortak belgeler | backend §14 karar 5 |
| `perafly-frontend` | Web: tanıtım sitesi, belgeler, panel, Drop, sahiplenme, admin | Vercel |
| `perafly-app` | Mobil: izleme ve yönetim uygulaması (Expo) | EAS, mağazalar |
| `perafly-cli` | Bu repo: `perafly` komutu, yerel MCP, `perafly.jsonc` şeması, ajan eklentileri ve becerisi | npm |

## 1. Hızlı başlangıç

```bash
npm install -g perafly        # komutlar: perafly ve pf (Homebrew ve ikililer sonra, §8)
perafly login                 # kod yazdırır, tarayıcıyı açar; onaylayınca API anahtarı (pfa_…) saklanır
perafly publish ./dist
```

Örnek çıktı (biçim öneridir; CLI çıktısı İngilizcedir):

```text
Published: https://my-site.perafly.app

  Live URL     https://my-site.perafly.app
  Version URL  https://my-site--v1.perafly.app
  Project      my-site (prj_…)
  Access       Private: team, shared people, link or password. Open it to everyone: perafly share public
  Version      v1 (ready)
  Files        42 uploaded, 0 reused (3 ignored)
  Duration     9.8s
```

İlk yayın klasöre `.perafly/project.json` (projeye bağlantı, işlenir) yazar; sonraki yayınlar aynı projeyi günceller.
Takımın yeni projesi, takımın varsayılan erişimi herkese açık değilse özel açılır: yalnız takım, paylaşılan kişiler,
bağlantı ya da parola açar. `perafly share` bugünkü erişimi gösterir, `perafly share public` herkese açar (onay ister;
`--yes`). Mağazada bu iki kez önemlidir: alıcı özel mağazayı açamaz, ödemeden sonra döndüğü sayfa da aynı özel sitededir.

```bash
perafly publish ./dist -m "Fiyat tablosu"   # v2; yalnız değişen dosyalar yüklenir, gerisi yeniden kullanılır
perafly publish ./dist --target preview     # v3 önizleme: https://my-site--v3.perafly.app; live yerinde kalır
perafly versions ls
perafly promote v3                          # live → v3; hiçbir şey yeniden derlenmez
perafly rollback v2 --yes                   # live → v2; geri alma onay ister (§4.3)
perafly domains add example.com             # Faz 8: girilecek DNS kayıtlarını gösterir; `domains check` doğrulamayı izler
```

Bildirim canlı sürümle bayt bayt aynıysa sürüm oluşmaz; CLI `No changes` der (`noop_publish`). Özel alan adı canlı
sürümü sunar, `perafly.app` adresi çalışmaya devam eder.

### Hesapsız yayın ve sahiplenme

```bash
npx perafly publish ./dist          # giriş yok: sahipsiz bir proje açılır
perafly projects claim              # aynı klasörden; gerekirse girişi başlatır
```

Girişsiz `publish` yalnız statik çıktı içindir; derleme, fonksiyon ve yerleşik ajan hesap ister. Çatı kullanan proje
hesapsız yayınlanacaksa önce kendi makinende derlenir, çıktı klasörü yayınlanır. Sunucu proje
anahtarını (`pfc_…`) bir kez döner; CLI onu `.perafly/state.json`'a yazar, dosyayı `.gitignore`'a ekler ve anahtarı
ekrana yazmaz. Çıktıda canlı adres, sahiplenme bağlantısı (anahtar URL parçasında) ve bitiş zamanı bulunur; süre ve
sınırlar backend §3'tedir. `projects claim` projeyi bir takıma bağlar (`--team`): adresler değişmez, süre kalkar.
`--keep-publishing` yayınlayan ajana projeye bağlı bir API anahtarı verir.

## 2. Komut başvurusu

Faz sütunu backend §13'tür. Uzak işlem yapan her komut bir açık API işlemine karşılık gelir (§7). "Planlanan" satırlar
kodda yoktur; komut ya da bayrak verilirse CLI onu tanımaz.

| Komut | Ne yapar | Faz |
| --- | --- | --- |
| **Kimlik ve kurulum** | | |
| `login` | Cihaz akışı (`perafly.com/authorize`); `pfa_` anahtarı (30 gün, 7 gün kullanılmazsa düşer); `--access`, `--token-stdin`, `--handoff` | 3 |
| `logout` | Yerel kimliği siler, sunucuda iptal eder; elle oluşturulan API anahtarlarına dokunmaz | 3 |
| `whoami`, `teams ls` | Etkin kimlik ve üyelikler (`GET /v1/me`); üyelik değişikliği yalnız panelden (backend §8) | 3 |
| `init` | `perafly.jsonc` yazar (`$schema` ile); istenirse proje açar ve bağlar; `--create --github` depo da açar (§2.6) | 3 |
| `init --template <ad>`, `templates` | Paketteki site şablonunu (`shop`, `content`) klasöre kopyalar, sonra `perafly.jsonc` yazar ve sonraki adımları verir; `templates` şablonları listeler (§2.12) | 14 |
| `link [proje]`, `unlink` | Klasörü projeye bağlar (`.perafly/project.json`) ya da bağlantıyı kaldırır | 3 |
| `switch [takım]`, `profiles` | Varsayılan takım; adlandırılmış profiller (hesap, API adresi, takım) | 3 |
| `status`, `open` | Giriş, takım, bağlı proje, canlı sürüm, hesapsız proje bitişi (çıplak `perafly`); adresi açar | 3 |
| **Yayın, sürümler, projeler** | | |
| `publish [DIR]` | Klasörü, tek HTML dosyasını ya da arşivi yayınlar (§2.1); CI'da dalı ve işlemeyi kendisi gönderir (§2.6); `--access` yeni projenin ilk erişimi | 3; CI 10; `--access` 11 |
| `versions ls\|get\|rm` | Sürümleri listeler (numara, durum, adres), birini gösterir; `rm` canlı olmayan sürümü siler (`--yes`) | 3 |
| `promote <sürüm>`, `rollback <sürüm>` | `live`'ı hazır bir sürüme taşır; aynı işlem, `rollback` onay ister | 3 |
| `operations get\|wait <opr_…>` | Uzun işin durumunu gösterir ya da bitmesini bekler | 3 |
| `operations resume <exe_…>` | Onaylanan bekleyen çağrıyı sürdürür (`POST /v1/executions/{id}/resume`) | 4 |
| `projects ls\|get\|create\|update\|rm` | Projeler; `rm` `--yes` ister, ajan kimliğiyle yapılamaz (backend §4.3); `create --github` (`--github-public`) projeyle birlikte GitHub deposu açar (§2.6) | 3; `--github` 10 |
| `projects claim` | Hesapsız projeyi takıma bağlar; `--team`, `--keep-publishing` | 3 |
| `projects transfer <takım>` | **Planlanan** (backend'de uç yok): projeyi başka takıma devreder (sahip ve yönetici; `--yes`) | planlanan |
| **Alan adları, paylaşım, yapılandırma** | | |
| `domains add\|check\|ls\|rm` | Özel alan adı ekler, kurulacak DNS kaydını ve durumunu gösterir, listeler, kaldırır (onaylı) | 8 (bitti) |
| `share`, `share public\|private\|link\|password\|add\|rm` | Erişim modu; bağlantı (bir kez gösterilir), parola (stdin), kişi ile paylaşım; istekler panelde ve mobilde onaylanır | 8 (bitti) |
| `env ls\|set\|rm` | Ortam değişkenleri (§2.8); değer stdin'den ya da yankısız sorudan, argümandan asla; `--plain` görünür değer; değişiklik sonraki sürümde; `rm` onaylı | 9 (bitti) |
| `data collections [ls]\|show\|create\|update\|rm` | Headless veri katmanı: koleksiyon şemaları (backend §5, API §20.1, §23.1); şema dosyadan ya da stdin'den (`--schema`: `{ kind?, label?, drafts?, fields, rules?, hook? }`); `rm` kayıtlarla birlikte siler (onaylı) | 9 (bitti); içerik alanları 12 |
| `data ls\|get\|add\|update\|rm\|export` | Kayıtlar (§2.8): `--filter alan=değer`, `--filter alan:op=değer`, `--sort`, sayfalama; kayıt JSON'u dosyadan ya da stdin'den; `export` CSV ya da JSON; taslaklı koleksiyonda `--draft` (okuma) ve `--publish` (yazma) | 9 (bitti); `--draft`, `--publish` 12 |
| `data keys`, `data hooks` | Yayınlanabilir anahtar (sır değil), gizli anahtar (`--create-secret`, bir kez gösterilir), `--rotate-publishable`, `--revoke-secret`; son kanca teslimleri | 9 (bitti) |
| `storage ls\|put\|get\|mv\|rm\|sync` | Proje depolaması: yol adresli dosyalar (§2.7); `sync` eksik ya da boyutu farklı dosyaları yükler, silmez; `rm` onaylı | 9 (bitti) |
| **İçerik: şema, yayın, site kullanıcıları, Stüdyo** | | |
| `data apply [dosya]` | İçerik şeması dosyasındaki (`{ collections: [...] }`, şeması `schemas/content.json`) koleksiyonları oluşturur ya da günceller; hiçbir şeyi silmez; `--dry-run`; `--no-hooks` dosyadaki değişiklik kancalarını dışarıda bırakır (kancasız plan için) (§2.10) | 12 (bitti) |
| `data publish\|unpublish <koleksiyon> <kayıt>` | Taslağı yayınlar; yayından alır (onaylı). Tekil koleksiyonun kaydı `single` | 12 (bitti) |
| `data revisions ls\|get\|restore` | Kaydın yayın geçmişi (son 20); `restore` sürümü taslağa yazar, yayınlamaz (onaylı) | 12 (bitti) |
| `users [ls]\|get\|invite\|update\|rm\|password-link` | Site kullanıcıları (Perafly hesabı değil; yalnız projenin içeriği): davet e-postayla gider, parola bağlantısı çıktıya yazılmaz (`--show-link` yalnız insan çıktısında); `<kullanıcı>` `usr_…` ya da e-posta (§2.10) | 12 (bitti) |
| `roles [ls]\|show\|create\|update\|rm` | Site kullanıcılarının rolleri: koleksiyon başına işler, medya, kullanıcı yönetimi; `--content`, `--media`, `--manage-users` ya da `--grants <dosya>` (§2.10) | 12 (bitti) |
| `studio` | Stüdyo'nun (içerik editörü) adresi; terminalde tarayıcıda açar. `--local [adres]` görsel düzenlemeyi bu bilgisayardaki siteyle açar; `--preview-path`, `--set-password-path` içerik ayarları (§2.10) | 12 (bitti) |
| `store setup`, `store summary`, `store settings`, `store payments connect\|disconnect` | Mağazayı açar (ayarlar ve `store-manager` site rolü; tekrar güvenli), özet ve kurulum listesi; para birimi, kargo, vergi, ödeme sayfası ve diğer ayar grupları (`--data`); site sahibinin Efespay anahtarı (stdin'den) (§2.11) | 13 (bitti); `summary`, `--data` 14 |
| `store products ls\|get\|create\|update\|rm\|duplicate\|stock\|bulk\|import\|export` | Ürünler ve varyantlar; stok yalnız `stock` ile (`--delta`, `--set`, `--expected`); en çok 100 ürüne tek değişiklik (`bulk`, silme onaylı); CSV içe aktarma (`--dry-run`; satır hatasında çıkış 2) ve dışa aktarma (`--out`); `rm` onaylı (§2.11) | 14 (bitti) |
| `store categories ls\|create\|update\|rm`, `store tags` | Kategori ağacı (en çok üç düzey) ve kullanılan etiketler; `rm` onaylı | 14 (bitti) |
| `store discounts ls\|get\|create\|update\|rm`, `store customers ls\|get\|update` | İndirimler (kod ya da otomatik; `--percent`, `--amount`, `--free-shipping`); ödenmiş sipariş veren müşteriler | 14 (bitti) |
| `store orders ls\|get\|fulfill\|cancel\|refund\|note\|export`, `store fulfill <sipariş>` | Siparişler (varsayılan liste ödenmişler; `--view pending`); kısmi kargo (`--line satır=adet`); iptal ve iade onaylı, `Idempotency-Key` taşır ve kişinin tam girişini ister; `export` müşteri bilgisi taşır (§2.11) | 13; 14 (bitti) |
| `extensions ls\|get\|connect\|disconnect\|action\|deliveries` | Uzantılar: değişiklik kancaları, ürün akışı, sipariş raporu, site asistanı; bağlamak kişinin işidir; imza sırrı bir kez, yalnız stderr'e (§2.11) | 14 (bitti) |
| **Gözlem** | | |
| `logs [access\|runtime\|build]` | Logları gösterir ve izler (§2.2); `logs build` barındırıcının derleme logu | `build` 3; diğerleri 7 |
| `metrics`, `top` | Projenin trafiği (istek, görüntüleme, ziyaretçi, yollar) ve çalışma ölçümleri (§2.3); `top` takımın projelerini sıralar | 7 |
| `usage` | Dönemin kullanımı: dahil kullanım, aşım, harcama sınırı | 5 |
| **Ajanlar** | | |
| `agent ["<tarif>"]` | Yerleşik ajan oturumunu başlatır (`--new`, varsayılan) ya da sürdürür (`--session <ags_…>`), olayları izler; `--detach` izlemez (§2.4) | 6; `--session`, `--new`, `--detach` 11 |
| `setup agent` | Ajan istemcilerini bulur, MCP yapılandırmasını yazar, beceriyi kurar (§2.5) | 4 |
| `mcp`, `mcp proxy`, `mcp install` | Yerel MCP, barındırılan sunucuya köprü, yalnız MCP yapılandırması (§2.5) | 4 |
| `skills [status\|remove]`, `plugins` | **Planlanan** (komut olarak yok). Bugün beceri `setup agent` ile kurulur (`--skip-mcp` yalnız beceri), kurulu becerinin bu sürümle aynı olup olmadığını `doctor` söyler; eklentiler `plugins/` klasöründe dosyadır (§6.3) | planlanan |
| **Anahtarlar, yardımcılar, Git** | | |
| `api-keys create\|ls\|revoke` | Anahtar bir kez gösterilir; ajan kimliğiyle üretilemez | 4 |
| `api <METHOD> <yol>` | Açık API'ye ham istek; kimlik ve API adresi CLI'dan gelir, mutlak adres reddedilir; `DELETE` onaylı (§2.9) | 11 (bitti) |
| `inspect <adres>` | Adresten projeyi ve sürümü bulur (`lookupUrl`): canlı, sürüm, dal önizlemesi, özel alan adı, depolama dosyası (§2.9) | 11 (bitti) |
| `docs <sorgu>` | Belgelerde arar (`searchDocs`); giriş gerekmez, kimlik gönderilmez; `--lang`, `--limit` (§2.9) | 11 (bitti) |
| `doctor` | Yerel kurulumu denetler: Node, API erişimi, giriş, kimlik deposu, proje bağı, `perafly.jsonc`, Git yardımcısı, ajan istemcileri; OK/WARN/FAIL (§2.9) | 11 (bitti) |
| `sftp ls\|add\|rm` | Proje depolamasının SFTP hesapları (§2.7); parola bir kez gösterilir; ajan kimliğiyle üretilemez; ücretli planlarda | 9 (bitti) |
| `git [status]`, `git set\|disconnect` | GitHub bağlantısı, üretim dalı, otomatik yayın, itme adresi ve son 5 derleme; depo bağlama ve dal ayarları; bağlantıyı kesme (onaylı) (§2.6) | 10 (bitti) |
| `git remote`, `git credential` | Projenin itme adresini depoya uzak olarak ekler (doğrudan itme, `origin`'e dokunmaz) ve Git'in kimlik yardımcısını yalnız o adres için kurar; anahtar adrese ve git yapılandırmasına yazılmaz | 10 (bitti) |
| `git create`, `git sync` | Proje için GitHub'da boş depo açar, bağlar ve yayınları ona yazar; canlı sürümü şimdi üretim dalına yazar (`--wait` sonucu bekler). Ayar `git set --sync on\|off`, `--sync-previews`, `--preview-branch` (§2.6) | 10 (bitti) |
| `git builds`, `git approve <gbd_…>`, `branches` | Git derlemeleri; çataldan gelen çekme isteğinin derlemesini onaylar (onaylı; ajan kipinde yalnız açık `--yes`); dal adresleri | 10 (bitti) |

Bilerek olmayanlar: `perafly dev` yoktur (çatının kendi geliştirme sunucusu kullanılır). Spacefast'in kendi çalışma
zamanına bağlı komutlarının (Zero, Functions, `runtime`) karşılığı yoktur; derleme ve çalıştırma Vercel'dedir.

### 2.1 `publish`

Akış backend §3'tür: bildirim (yol, boyut, `sha256`) → yalnız eksik dosyalar yüklenir → derleme → `ready` → `live`
taşınır. **CLI derleme çalıştırmaz**: kaynağı Vercel algılar ve derler; `--prebuilt` hazır çıktıyı derlemesiz gönderir.
Spacefast'teki `--build` ve `--remote` bu yüzden yoktur. Derleme düşerse CLI derleme logunun son satırlarını gösterir
ve `recovery` alanına `perafly logs build --version vN` yazar. Kaynak yayınında klasördeki `.gitignore` kuralları da
uygulanır. Her yayın bir `Idempotency-Key` taşır, yeniden deneme güvenlidir.

| Bayrak | Varsayılan | Açıklama |
| --- | --- | --- |
| `[DIR]` | `.` | Klasör, tek HTML dosyası ya da `.zip` / `.tar.gz` arşivi |
| `--project`, `--team` | bağlı proje | Hedef (§3.3); çözülmezse yeni proje açılır |
| `-n, --name <ad>` | üretilir | Yeni projenin adı (slug); yalnız proje açılırken |
| `-m, --message <metin>` | son git iletisi | Sürüm notu |
| `--target live\|preview` | `live` | `preview`: sürüm hazır olur, `live` yerinde kalır. Dal biliniyorsa (CI ya da `--branch`) ve hedef verilmediyse gönderilmez: projenin dal kuralı seçer (§2.6) |
| `--branch <dal>`, `--commit <sha>` | CI'dan | Bu derlemenin Git dalı ve işlemesi; GitHub Actions, GitLab CI, Bitbucket ve CircleCI'da kendiliğinden (§2.6). Yalnız takım projesinde |
| `--publish-mode snapshot\|additive` | `snapshot` | `snapshot` bildirilmeyen yolu siler, `additive` bırakır |
| `--prebuilt` | kapalı | Hazır çıktı; Vercel derlemesi atlanır |
| `--build-command` ve diğer `build` alanları | `perafly.jsonc` | **Planlanan** (bayrak yok): bu yayın için `build` alanlarının üzerine yazar. Bugün `build` yalnız `perafly.jsonc`'den okunur (§5) |
| `--access private\|public` | takım varsayılanı | Yeni projenin ilk erişimi; `perafly.jsonc` `access`'inin önüne geçer. Yalnız yayın proje açarken: klasör bağlıysa, `--project` verildiyse ya da hesapsız yayında istemcide `validation_error` (çıkış 2). Yeni siteleri özel açan takımda `public` paylaşım izni ve tam profilli giriş ister; yoksa proje açılmadan 403 `access_change_forbidden` (çıkış 10): özel yayınla, erişimi sonra panelden değiştir |
| `--dry-run` | kapalı | Dosyaları, atlananları ve hedefi yazar; yüklemez |
| `--wait` / `--no-wait` | `--wait` | Hazır olana (canlıda `live` taşınana) dek bekler; `--no-wait` = `?async=1` |
| `--wait-timeout <sn>` | 900 (öneri) | Aşılırsa çıkış 50; işlem sunucuda sürer |

İnsan özetinde `Project` satırından hemen sonra `Access` satırı gelir: özel projede "Private: team, shared people, link
or password. Open it to everyone: perafly share public", açıkta "Public: anyone with the address" (API erişimi
söylemediyse satır yazılmaz).

`--json` çıktısı: `data.project` (`{ id, name, teamId, urls, access }`; `access` `{ "mode": "private" | "public" }` ya
da API söylemediyse `null`), `data.version` (kimlik, numara, durum, sürüm adresi),
`data.live` (işaretçi taşındı mı), varsa `data.operation`; hesapsız yayında `data.claim` (anahtarın kendisi yok).
Dal bilgisiyle yayında `data.version.git` (`{ trigger, branch, commit, pullRequest, branchUrl }`) ve sunucu dal adresi
verdiyse `data.branchUrl` (`https://<ad>--br-<dal>.perafly.app`) eklenir.

### 2.2 `logs`

| Bayrak / argüman | Varsayılan | Açıklama |
| --- | --- | --- |
| `[kind]` | hepsi | `access` (istekler), `runtime` (kodun yazdığı satırlar), `build` (sürüm olayları ve derleme satırları; backend §18); virgülle birleşebilir (`access,runtime`). `logs build` alt komutu ise barındırıcının tek sürümlük derleme logudur |
| `--version <vN\|ver_…>` | — | Tek sürümün satırları |
| `-f, --follow` | kapalı | Yeni satırları izler (`after` imleciyle yoklama, 2 sn'de bir); Ctrl-C ile çıkılır. `--json`'da her satır ayrı bir JSON satırıdır (NDJSON) |
| `--follow-timeout <sn>` | — | İzlemeyi bu kadar saniye sonra bırakır (betik ve CI için) |
| `--since <zaman\|süre>` | — | Başlangıç: `2026-11-13T10:00Z` ya da `15m`, `2h`, `3d` |
| `--level <düzey>` | — | `info`, `warn`, `error`: bu düzey ve üstü |
| `--search <metin>` | — | İletide geçen metin (büyük-küçük harf duyarsız) |
| `--limit <n>` | 100 | Gösterilecek son satır sayısı (en çok 500) |

Satırlar eskiden yeniye yazılır. IP, tarayıcı kimliği ve sorgu dizesi sunucuda saklanmaz. Saklama süresi plana bağlıdır;
sunucu süreyi aşan sorguyu kırpar (`truncated: true`), CLI bunu söyler ve `--json`'da aynen geçirir.

### 2.3 `metrics` ve `top`

`perafly metrics` projenin ölçümlerini okur (backend §18.4): trafik (istek, sayfa görüntüleme, gün içi tekil ziyaretçi,
bant genişliği, durum kodları, önbellek, en çok açılan yollar ve yönlendirenler) ve kod çalıştıran projede fonksiyonlar
(çağrı, hata oranı, süre yüzdelikleri, CPU süresi, en yüksek ve ayrılan bellek). `perafly top` takımın projelerini
aralıkta istek sayısına göre sıralar (hata, bant genişliği, ziyaretçi, çağrı, derleme süresi).

| Bayrak | Varsayılan | Açıklama |
| --- | --- | --- |
| `--range <1h\|24h\|7d\|30d>` | `metrics` 24h, `top` 1h | Aralık |
| `-w, --watch` | kapalı | Yalnız `top`: ekranı tazeler (`--interval`, varsayılan 5 sn); `--count <n>` n tazelemeden sonra biter; `--json`'da her tazeleme bir satır |

Statik proje kod çalıştırmaz: CLI "bu proje kod çalıştırmıyor" der, sıfır göstermez. Ölçüm alınamazsa değer "—" yazılır
(`--json`'da `null`); ölçülmemiş ile sıfır ayrıdır. Çalışma alanının anlık CPU ve belleği backend Faz 6.6'da (Vercel
Sandbox) gelir; o güne kadar `workspace: null`.

### 2.4 `agent`

Yerleşik ajan oturumunu başlatır (`POST /v1/agent/sessions`) ya da var olan oturuma ileti gönderir
(`POST /v1/agent/sessions/{ags}/messages`) ve olayları izler (`GET …/events?after=<seq>`, 2 sn'de bir yoklama; SSE
planlanan). Aynı sohbet panelde ve mobilde sürer (backend §4.2). Alt komutlar: `agent ls`, `attach <ags>`,
`say <ags> "<ileti>"`, `stop`, `budget`, `allow`, `deny`.

| Bayrak / argüman | Varsayılan | Açıklama |
| --- | --- | --- |
| `["<tarif>"]` | — | Yeni oturumun tarifi; `--session` ile oturuma gidecek ileti. `-` stdin'den okur. `--session` verilip ileti yoksa oturumu izler (`attach`) |
| `--project <proje>` | — | Yeni oturum var olan projede çalışır; verilmezse proje ajanın ilk önizlemesiyle açılır. Klasörün bağlı projesi kendiliğinden kullanılmaz (planlanan) |
| `--new` | — | Yeni oturum açar (bayraksız da böyledir); `--session` ile birlikte verilemez |
| `--session <ags_…>` | — | Var olan oturumu sürdürür: iletiyi gönderir ve izler. `--project` ve `--budget` yalnız yeni oturumdadır (bütçe: `perafly agent budget <ags> <dolar>`) |
| `--detach` | kapalı | İletiyi gönderir, oturum kimliğini yazar, izlemez; `--no-wait` ile aynı (ikisi de geçerli) |
| `--budget <dolar>` | takım ayarı (5) | Yeni oturumun harcama tavanı |
| `--wait-timeout <sn>` | 3600 | İzlemeyi bırakır (çıkış 50); oturum sunucuda sürer |

- Terminalde ajan iletileri, araç çağrıları, alt ajan işleri, önizleme adresi, harcanan ve tavan bütçe görünür. `--json`
  ve ajan kipinde çıktı ajan durunca tek nesnedir (`{ session, events }`); olay başına satır (JSONL) planlanan.
  Ctrl-C yalnız izlemeyi bırakır.
- Ajan yalnız önizleme sürümü çıkarır. CLI canlıya almayı sormaz (soru planlanan): `perafly promote <sürüm> --project
  <ad>` komutunu yazar (`versions.promote` izni gerekir). Bütçe varsayılanı takım ayarından gelir; oturuma özel tavan
  `--budget <dolar>` ve `perafly agent budget <ags> <dolar>` ile yalnız tam profilli kişi anahtarıyla verilir (ajan
  profili 403: ajan kredisini başka bir ajan harcamaz, backend `docs/API.md` §17.6). Dolunca oturum duraklar, silinmez
  ve CLI bütçeyi yükseltme komutunu yazar.
- Veri bildirimi (içerik Anthropic'e gider; Fable 5.2 için 30 günlük saklama, backend §11) takım başına bir kez panelde
  onaylanır ve sunucuda kayıtlıdır. Onay yoksa sunucu `agent_consent_required` döner ve komut düşer (CLI'da sorma
  planlanan).

### 2.5 `setup agent` ve `mcp`

`setup agent` kurulu istemcileri bulur, MCP yapılandırmasını yazar, `perafly` becerisini kurar; CLI girişini kullanır.

| Bayrak | Varsayılan | Açıklama |
| --- | --- | --- |
| `--agent <id>` | algıla | `claude-code`, `cursor`, `codex`, `auto`, `all`; tekrarlanabilir |
| `--local`, `--remote`, `--oauth` | `--local` | Bağlantı türü (§6.1); `--oauth` yalnız `--remote` ile |
| `--skip-mcp`, `--skip-skill` | kapalı | MCP yazmaz, yalnız beceriyi kurar; beceriyi kurmaz, yalnız MCP'yi yazar |
| `--scope user\|project` | `user` | Beceriyi kullanıcı dizinine ya da bu projeye kurar |
| `--handoff` | kapalı | **Planlanan** (`setup agent`'ta bayrak yok): devir bağlantısı bugün `perafly login --handoff` ile stdin'den okunur ve klasöre tek projeye bağlı anahtar verir |
| `--force`, `--dry-run` | kapalı | Değiştirilmiş beceri dosyalarının üzerine yazar; yazmadan gösterir |

| Komut | Bayrak | Varsayılan | Ortam değişkeni |
| --- | --- | --- | --- |
| `perafly mcp` | `--workspace-root <dizin>` | çalışma klasörü | `PERAFLY_MCP_WORKSPACE_ROOT` |
| `perafly mcp proxy` | `--endpoint <url>` (yalnız HTTPS) | `https://mcp.perafly.com` | `PERAFLY_MCP_URL` |
| `perafly mcp install` | `--agent`, `--local`, `--remote`, `--oauth` | `setup agent` ile aynı | — |

Varsayılan yereldir: çalışma klasörünü doğrudan okur, dosyaları satır içi taşımaz. Köprüde barındırılan MCP CLI
anahtarını kabul eder (backend §9). `mcp` ve `mcp proxy` `--json` desteklemez; stdout MCP protokolünü taşır.

`login --access full|agent|read` istenen profili seçer (backend §4.3): varsayılan `full`, ajan kipinde `agent`.
Kullanıcı yetkilendirme sayfasında profili ve takımları daraltabilir; `projects rm` ve `api-keys create` yalnız `full`
profille çalışır.

### 2.6 `git`

Git'ten yayının iki yolu vardır (backend API §21): GitHub Uygulaması ve doğrudan itme. İkisinde de yalnız işlenmiş
içerik yayınlanır, dosyalar yayının süzgeçlerinden geçer ve sonuç bir sürümdür; derlemeyi Vercel yapar, CLI derleme
çalıştırmaz. Üçüncü yol CI'dan `perafly publish`'tir.

```bash
perafly git                             # GitHub bağlantısı, üretim dalı, otomatik yayın, itme adresi, son 5 derleme
perafly git set --repository acme/site  # depoyu bağla (Perafly GitHub Uygulaması önce panelden kurulur)
perafly git set --repository acme/site --installation 4823   # depo birden çok kurulumda görünüyorsa
perafly git set --production-branch main --auto-previews off
perafly git builds --status awaiting_approval
perafly git create                      # GitHub'da boş özel depo aç, bağla, her yayını ona işleme olarak yaz
perafly git create --name my-site --public --installation 4823
perafly git set --sync on               # bağlı depoya yazmayı aç (--sync-previews off, --preview-branch staging)
perafly git sync --wait                 # canlı sürümü şimdi üretim dalına yaz ve sonucu bekle
perafly projects create --name my-site --github   # projeyle birlikte depo (init --create --github da)
perafly git approve gbd_…               # çatal çekme isteği: önce isteği oku (onay ister)
perafly branches                        # dal adresleri ve sundukları sürüm

# Doğrudan itme: GitHub gerekmez
perafly git remote                      # "perafly" adında uzak adres ve yalnız o adres için kimlik yardımcısı
git push perafly HEAD:main              # üretim dalı canlıya
git push perafly HEAD:feature-login     # diğer dallar önizlemeye: https://<ad>--br-feature-login.perafly.app
```

| Kural | Açıklama |
| --- | --- |
| Uzak adres | `GET /v1/projects/{p}/git` → `push.url` (ör. `https://git.perafly.com/<proje>.git`; yerelde `<API>/git/<proje>.git`). Adres kimlik taşımaz; `.git/config`'e sır yazılmaz. `origin`'e hiç dokunulmaz (`--name origin` reddedilir); başka ad `--name` ile |
| Kimlik yardımcısı | `git remote` depo yapılandırmasına yalnız itme adresinin kökü için `credential.<köken>.helper` yazar: önce boş değer (bu adres için genel yardımcıları, ör. `osxkeychain`, sıfırlar; anahtar başka yardımcıya sorulmaz ve onda saklanmaz), sonra `!<perafly> git credential`. Varsayılan dışı API adresi ve açıkça seçilen profil satıra eklenir |
| `git credential get` | Git'in protokolü: stdin'den `anahtar=değer`; yalnız yapılandırılmış API'nin ana bilgisayarı ve onun `git.` kardeşi sorulursa (`api.perafly.com` → `git.perafly.com`, https) stdout'a tam iki satır: `username=perafly`, `password=<pfa_…>`. Anahtar `PERAFLY_TOKEN` ya da kayıtlı girişten; yoksa çıktı yok, çıkış 0 (Git sıradaki yolu dener). `store` ve `erase` bir şey yapmaz. Tanılama (`PERAFLY_DEBUG`) anahtarı yazmaz |
| Dallar | Üretim dalı canlıya (otomatik canlı yayın kapalıysa önizlemeye), diğerleri önizlemeye ve dal adresine (`<ad>--br-<dal>`; dal adı küçük harf, harf ve rakam dışı `-`). `--auto-production` ve `--auto-previews` `on\|off` |
| Canlıyı açmak | `--auto-production on` `versions.promote` ister; ajan profiliyle üretim dalına itiş canlıya alınırken onay bekler (§4.3). Bağlantı ayarlarını ajan profili değiştiremez |
| Çatal | Çataldan gelen çekme isteği `awaiting_approval` bekler. `git approve` çatalın kodunu projenin ortam değişkenleriyle (gizli anahtarlar dahil) derler: her kipte onay ister, ajan kipinde yalnız açık `--yes` geçer (`PERAFLY_YES` sayılmaz) |
| `disconnect` | GitHub'dan yeni derleme olmaz; sürümler ve dal adresleri kalır, doğrudan itme çalışır (onay ister) |
| Depoya yazma | Backend API §21.8. Git'ten gelmeyen her hazır sürüm (CLI, API, MCP, Drop, ajan) bağlı depoya işleme olarak yazılır: canlıya geçen üretim dalına (`vN: <not>`), geçmeyen `sync.previews` açıksa önizleme dalına (varsayılan `preview`); `promote`/`rollback` üretim dalına `Make vN live` yazar. Yayın yazımı beklemez, yazım düşerse yayın düşmez. Dalın ucu Perafly'ın bilmediği bir işlemeyse, dal korunuyorsa ya da dalda kaynak duruyorsa `perafly/vN` yan dalına yazılır; birleştirme kişinindir (`compareUrl`). `.github/workflows` yazılmaz |
| `git set --sync` | `--sync on\|off`, `--sync-previews on\|off`, `--preview-branch <dal>` → `PUT …/git` gövdesinde `sync: { enabled?, previews?, previewBranch? }`. Açmak için depo bağlı (409 `git_not_connected`) ve uygulama yazabilmeli (409 `github_permission_missing`, `permission: "contents"`) |
| `git create` | `createGitRepository`: `--name` (varsayılan proje adı, sunucu seçer), `--public` (`private: false`; varsayılan özel), `--installation <kimlik>` (takımın birden çok kurulumu varsa zorunlu), `--no-sync` (`sync: false`). Canlı sürüm varsa ilk işleme olarak kuyruğa alınır. 409 `git_already_connected`, `git_repository_exists`, `github_permission_missing` (`permission: "repository_creation"`) yol gösteren iletiyle döner |
| `git sync` | `syncProjectGit`: canlı sürümü üretim dalına yazar (`reason: "manual"`), 202 yazım nesnesi. `--wait` (isteğe bağlı; ajan kipi açmaz) `getProjectGit`'i 2 saniyede bir, en çok 60 saniye okur; `failed` → `git_sync_failed` (çıkış 1, `details.sync`), süre biterse `wait_timeout` (çıkış 50). `--json`: yazım nesnesi (beklenince son hali) |
| `projects create --github`, `init --create --github` | Proje açıldıktan sonra `createGitRepository` (varsayılanlarla; `--github-public` herkese açık depo). Depo açılamazsa proje silinmez: uyarı ve yeniden deneme komutu (`perafly git create --project <ad>`); `--json`'da `git` (Git görünümü ya da `null`) ve `gitError` (`{ code, message, recovery }` ya da `null`) eklenir |
| Durum ve çıktı | `perafly git`: yazma açık mı, hedef dallar, son yazım (işleme ve adresi; yan dal ve karşılaştırma adresi; hata), `setupError`; `sync.available: false` ise GitHub Uygulamasının güncel izinlerini onaylama ipucu. `publish` sürümün `sync`'i doluysa `GitHub  acme/site → main @ 9f2c1a2  <adres>` satırını yazar; yalnız etkileşimli terminalde yazım kuyruktaysa sürümü ~10 saniye yeniden okur, `--json`/ajan/CI beklemez (`data.version.sync` olduğu gibi). `versions get` aynı satırı, `versions ls` bir sürüm yazıldıysa `GITHUB` sütununu gösterir |

**CI'dan yayın.** `perafly publish` GitHub Actions (`GITHUB_HEAD_REF` ya da `GITHUB_REF_NAME`, `GITHUB_SHA`), GitLab CI
(`CI_COMMIT_REF_NAME`, `CI_COMMIT_SHA`, `CI_COMMIT_MESSAGE`, `CI_COMMIT_AUTHOR`), Bitbucket (`BITBUCKET_BRANCH`,
`BITBUCKET_COMMIT`) ve CircleCI'da (`CIRCLE_BRANCH`, `CIRCLE_SHA1`) dalı ve işlemeyi bulur ve gövdeye `git: { branch,
commit, message?, author? }` ekler; ileti ve yazar ortamda yoksa çekilmiş depodaki işlemeden okunur, yazarın e-postası
gönderilmez. `--branch` ve `--commit` her ortamda çalışır ve CI'ın önüne geçer. Dal bilinmiyorsa (etiket derlemesi
dahil) `git` gönderilmez. `--target` verilmediyse gönderilmez: sunucu projenin dal kuralını uygular; verilirse o kazanır.
Üretim dalı ayarlanmamışsa `main`'dir; ana dalı başka adlıysa `perafly git set --production-branch <dal>`.
Sürüm bir dal adresine yayınlandıysa sunucunun verdiği adres yazılır (`version.git.branchUrl` → `Branch URL`,
`--json`'da `data.branchUrl`); canlı ve üretim dalı yayınında yoktur ve CLI adresi kendisi kurmaz.

```yaml
# .github/workflows/perafly.yml
name: Perafly
on: [push]
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci && npm run build
      # PERAFLY_TOKEN: deponun gizli değişkeni (perafly api-keys create ile üretilen pfa_… anahtarı). Proje depoya
      # işlenmiş .perafly/project.json'dan (perafly link) ya da PERAFLY_PROJECT / --project ile
      - run: npx perafly publish ./dist
        env:
          PERAFLY_TOKEN: ${{ secrets.PERAFLY_TOKEN }}
```

Üretim dalına (`main`) itiş canlıya, diğer dallar `https://<ad>--br-<dal>.perafly.app` önizlemesine gider. CI ajan kipidir
(`--json` açık, soru yok; `--yes` anlamına gelmez).

### 2.7 `storage` ve `sftp`

Proje depolaması sürüm dosyalarından ayrıdır: yol adresli, yaşayan dosyalar (backend §5 "Proje depolaması ve SFTP").
`public/` altı `https://<proje>.perafly.app/_files/<yol>` adresinden sunulur, `private/` yalnız anahtarla okunur.

```bash
perafly storage ls public/images
perafly storage put ./hero.jpg public/images/        # sonu / ise dosya adı korunur
perafly storage sync ./media public/media --dry-run
perafly storage get private/exports/2026-11.csv ./exports/
perafly storage mv public/old/ public/new/ && perafly storage rm public/tmp/ --yes

perafly sftp add deploy --key ~/.ssh/id_ed25519.pub --folder public/media --ip 203.0.113.0/24
perafly sftp ls
perafly sftp rm deploy --yes
```

| Kural | Açıklama |
| --- | --- |
| `put`, `get` | `put` iki istektir: yükleme adresi (`createStorageUpload`), sonra baytlar imzalı adrese (32 MB üstü akışla). `get` dosyayı imzalı adresten indirir; `-` stdout'a yazar. İmzalı adresler hiçbir çıktıya yazılmaz |
| `sync` | Eksik ya da boyutu farklı dosyaları yükler; uzakta hiçbir şey silinmez; `--dry-run` ne yükleneceğini gösterir. Yalnız yerelde karşılığı olan uzak klasörler okunur |
| Yerel dosyalar | Yayının dışlama kuralları geçerlidir (§9): `.env*`, anahtarlar, `.git`, `node_modules` hiçbir yoldan yüklenmez; sembolik bağ izlenmez |
| `rm`, `mv` | Sonu `/` olan yol klasördür (en çok 1000 dosya); `rm` onay ister, `mv` var olan hedefin üzerine yalnız `--overwrite` ile yazar |
| Sınırlar | Depolama boyutu, dosya başına boyut ve SFTP hesabı sayısı plana göredir; aşım 402 ve sınırın adını taşıyan `code` ile döner (çıkış kodu §4.2) |
| `sftp add` | `--key <dosya.pub>` (önerilen) ya da `--password` (üretilir, `pfs_…`, yalnız insan çıktısında bir kez gösterilir; `--json` ve ajan kipinde istek atılmadan reddedilir); `--readonly` ya da `--folder <klasör>`, `--ip <cidr>` (tekrarlanabilir), `--expires <ISO tarih>`. Çıktıda sunucu adı, port ve kullanıcı adı yazar |
| Kimlik üretimi | `sftp add` ve `sftp rm` yalnız `full` profille çalışır; ajan kimliğiyle yapılamaz (backend §4.3). Yalnız `.pub` dosyası okunur; özel anahtar açılmaz |
| Bağlanmak | CLI SFTP istemcisi değildir: bağlantı FileZilla, Cyberduck, WinSCP, `sftp` ya da `rsync` ile kurulur |

### 2.8 `data` ve `env`

Koleksiyon ve kayıtlar projenin headless veri katmanıdır (backend API §20.1–§20.4); ortam değişkenleri sonraki sürümde
geçerlidir (§20.5). İkisi de yalnız takım projesindedir.

```bash
perafly data collections create posts --schema posts.schema.json     # { kind?, label?, drafts?, fields, rules?, hook? }
perafly data ls posts --filter status=published --filter views:gte=100 --sort -createdAt --limit 20
echo '{"title":"Hello"}' | perafly data add posts
perafly data export posts --format csv --out posts.csv
perafly data keys                      # yayınlanabilir anahtar (pfp_…, tarayıcıda durur)
perafly data keys --create-secret      # gizli anahtar (pfk_…): bir kez gösterilir

printf %s "$DATABASE_URL" | perafly env set DATABASE_URL
perafly env ls
```

| Kural | Açıklama |
| --- | --- |
| Süzgeç | `--filter alan=değer` → `filter[alan]=değer`; `--filter alan:op=değer` → `filter[alan][op]=değer` (`eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `in`: virgülle). Yalnız dizinli alanlarda ve `id`, `createdAt`, `updatedAt`'te |
| JSON girdisi | Şema ve kayıt `--schema`/`--file <dosya>` ya da stdin'den (`-`) okunur; terminalde dosya verilmezse sorulmaz |
| Anahtarlar | Yayınlanabilir anahtar sır değildir, `--json`'da görünür. Gizli anahtar yalnız insan çıktısında bir kez yazılır; `--create-secret` `--json` ve ajan kipinde istek atılmadan reddedilir. Site onu `PERAFLY_SECRET_KEY` olarak alır. Var olanı değiştirmek, yayınlanabilir anahtarı yenilemek ve gizliyi iptal etmek onay ister |
| `export` | Dosyadır, JSON çıktısı değildir: `--out` yoksa stdout'a akar; `--json` ile `--out` gerekir; dosya `0600` açılır |
| `env set` | Değer stdin'den ya da yankısız sorudan okunur, komut argümanından asla; değer çıktıya yazılmaz. Boşluk korunur (borudan gelende yalnız sondaki satır sonu atılır). `--plain` değeri ekipçe görünür kılar (`sensitive: false`) |

### 2.9 `api`, `inspect`, `docs`, `doctor`

```bash
perafly api GET /v1/me                                   # ham istek; yol /v1/… ya da /… (önüne /v1 eklenir)
perafly api GET '/projects?q=site' --json                # yanıt gövdesi tek satır
perafly api PATCH /projects/my-site --data '{"title":"My site"}'
perafly api POST /projects --data @project.json          # gövde dosyadan; --data - stdin'den
perafly api DELETE /projects/my-site/versions/v2 --yes   # DELETE onay ister
perafly inspect https://my-site--v3.perafly.app          # hangi proje, hangi sürüm
perafly docs custom domain --lang tr                     # belgelerde arama; giriş gerekmez
perafly doctor                                           # yerel kurulum denetimi
```

```text
$ perafly doctor
  OK    Node.js           22.11.0
  OK    CLI               0.9.0, npm package (/usr/local/lib/node_modules/perafly/dist/cli.js)
  OK    API               https://api.perafly.com reachable (142 ms)
  OK    Profile           default, team Acme (~/.perafly)
  OK    Credential store  system keyring
  OK    Sign-in           valid: Ada <ada@example.com>, team Acme, full access, expires 2026-12-14T10:00:00Z
  OK    Project link      my-site  https://my-site.perafly.app
  OK    perafly.jsonc     valid
  WARN  Git remote        perafly → https://git.perafly.com/my-site.git has no Perafly credential helper: git push will ask for a password
                          → perafly git remote --name perafly
  OK    Agent clients     claude-code: MCP (user), skill current; cursor: MCP (user)

No failures, 1 warning(s).
```

| Komut | Kural |
| --- | --- |
| `api <METHOD> <yol>` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`. Kimlik: takım anahtarı, yoksa klasörün hesapsız proje anahtarı, yoksa kimliksiz. Yol yapılandırılmış API'de ve `/v1` altında kalır: mutlak adres, `//`, `\`, `.`/`..` parçası ve `#` istek atılmadan reddedilir (`validation_error`, çıkış 2). Gövde `--data <json>`, `--data @dosya` (dışlama kuralları geçerli, §9) ya da `--data -`; `GET` gövde almaz. `DELETE` etkileşimli kipte sorar, değilse açık `--yes` ister (ajan kipi onay değildir). Çıktı yanıt gövdesinin kendisidir (`{ data }` zarfı yok): güzel biçimli JSON, `--json` ile tek satır. 2xx dışı yanıt hata nesnesidir (stderr; sunucunun ek alanları `details`'te), stdout boş kalır, çıkış kodu §4.2. `-i, --include` durum ve başlıkları stderr'e yazar. Gövde, başlık ve hata karartılır: anahtar ve sır alanları `[redacted]` |
| `inspect <adres>` | `GET /v1/lookup?url=` (`lookupUrl`, `projects.read`; proje anahtarı da olur): tür (canlı, sürüm, dal önizlemesi, özel alan adı, depolama dosyası), proje, canlı sürüm, adresin gösterdiği sürüm ve dal. Başka takımın projesi ve bilinmeyen adres 404: "bu kimliğin göreceği bir Perafly projesi değil" (çıkış 20); biçimsiz adres çıkış 2. `--json` sunucunun nesnesi |
| `docs <sorgu>` | `GET /v1/docs/search` (`searchDocs`): kimlik gönderilmez. `--lang en\|tr` (varsayılan sistem dili: `LC_ALL`, `LC_MESSAGES`, `LANG`, `LANGUAGE` `tr` ile başlıyorsa tr, değilse en), `--limit 1–20` (varsayılan 8). Sonuç başlık, bağlam, adres ve kısa alıntı; `--json` liste. Dizin alınamazsa 503 `docs_unavailable` (çıkış 1) anlaşılır iletiyle |
| `doctor` | Satırlar: Node.js (≥ 22), CLI sürümü ve kurulum türü (npm paketi, npx, tek dosya ikili, yerel derleme), API adresi ve erişimi (kimliksiz `GET /v1/plans`, süre), profil ve takım, kimlik deposu (anahtar zinciri, düz dosya ve izni `0600` mı, `PERAFLY_TOKEN`, klasör anahtarı), giriş geçerli mi (`GET /v1/me`), proje bağı (`GET /v1/projects/{id}`), `perafly.jsonc` şemaya uygun mu, Git'te Perafly itme adresi ve kimlik yardımcısı, ajan istemcilerinde (Claude Code, Cursor, Codex) MCP yapılandırması, becerinin bu sürümle aynılığı ve `perafly`'ın PATH'te olup olmadığı. Ağ isteği yalnız API'ye gider; anahtarın değeri hiçbir satıra, `--json`'a ya da hataya yazılmaz. `--json`: `{ data: { ok, summary, checks: [{ id, title, status: ok\|warn\|fail, message, hint }] } }`. FAIL varsa rapordan sonra `doctor_check_failed` (çıkış 1); WARN çıkış kodunu değiştirmez. Yapılandırma dosyası bozuksa rapor yine yazılır (`Settings` FAIL) |

### 2.10 İçerik: `data apply`, yayın, `users`, `roles`, `studio`

Bir sitenin içeriği projenin veri katmanında durur (backend API §23): koleksiyonlar içerik türleridir (`kind: list`
çok kayıt, `single` tek kayıt), `drafts: true` koleksiyonda yazım taslağa gider ve site yayınlanana dek eski hâli
sunar. İçeriği **Stüdyo** (Perafly'ın hazır editörü) ya da sitenin kendi admin paneli düzenler; ikisi de aynı açık
API'yi kullanır (`@perafly/site`, `packages/site/README.md`). Düzenleyenler **site kullanıcılarıdır**: Perafly hesabı
değildirler, yalnız o projenin içeriğine rolleri kadar erişirler.

```bash
perafly data apply content.schema.json --dry-run      # ne oluşturulacak, ne güncellenecek
perafly data apply content.schema.json                # koleksiyonları oluşturur ya da günceller; hiçbir şeyi silmez
perafly data apply content.schema.json --no-hooks     # değişiklik kancası olmayan planda: kancalar dışarıda kalır

echo '{"title":"Hello"}' | perafly data add posts     # taslak
perafly data publish posts rec_…                      # yayınla (ya da: data add posts --publish)
perafly data get home single --draft                  # tekil koleksiyonun taslağı
perafly data revisions ls posts rec_…                 # yayın geçmişi
perafly data revisions restore posts rec_… rev_…      # sürümü taslağa geri yükler (yayınlamaz)

perafly roles create writer --label Writer --content '*=read' --content posts=read,create,update --media write
perafly users invite ada@example.com --role writer    # davet e-postayla gider
perafly users update ada@example.com --disable

perafly studio                                        # Stüdyo'yu açar
perafly studio --local                                # görsel düzenleme, http://localhost:3000 ile
perafly studio --preview-path /api/perafly/preview    # sitenin taslak önizleme rotası
```

| Kural | Açıklama |
| --- | --- |
| İçerik şeması | `{ "$schema": "https://perafly.com/schemas/content.json", "collections": [{ "name", "kind"?, "label"?, "drafts"?, "fields", "rules"?, "hook"? }] }`. Şema bu repoda `schemas/content.json`'dadır (editör tamamlaması; son sözü sunucu söyler). Alan türleri: `text`, `number`, `boolean`, `date`, `select`, `json`, `file`, `relation`, `richtext`, `image`, `link`, `object`, `list`, `blocks` |
| `data apply` | Dosyada olup projede olmayan koleksiyon oluşturulur (ilişki hedefi önce; birbirini gösterenler önce alansız açılır, sonra alanları yazılır), ikisinde de olan güncellenir, yalnız projede olana dokunulmaz (silme `data collections rm` ile, onaylı). `fields` tam listedir: listeden çıkan alan koleksiyondan kalkar. `kind` ve alan türü değişmez (sunucu 409 verir). Yarıda kalırsa yapılanlar stderr'e yazılır; komut yinelenebilir. `--json`: `{ project, created, updated, untouched, hooksSkipped, dryRun }` |
| Değişiklik kancası | Kanca plana bağlıdır (ücretsiz planda yoktur). `--no-hooks` dosyadaki her `hook`'u dışarıda bırakır: yeni koleksiyon kancasız açılır, var olan koleksiyonun kancası olduğu gibi kalır. `hooksSkipped` kancası dışarıda bırakılan koleksiyonlardır (her zaman var; bayraksız `[]`); insan çıktısı bir satır ekler: "Left out the change hooks in the file (--no-hooks): settings, home. Hooks that are already set stay. Without a hook, a site that caches its reads shows a change when the cache runs out." (`--dry-run`'da "Would leave out" ile başlar). Bayraksız uygulamada API kancayı plan yüzünden reddederse (402 `plan_feature_unavailable`, `details.feature` `changeHooks`) kod, durum ve çıkış kodu (30) aynı kalır; ileti "Change hooks are not included in your plan (the individual plan includes them). Everything else in the file can be applied without them: run the command again with --no-hooks." (parantez `details.upgradeTo`'dan), `recovery` koşulan komutun aynısıdır: `perafly data apply <dosya> --project <proje> --no-hooks`, `--cwd` verildiyse o da eklenir (dosya yolu ona göre çözülür, proje bağı o klasörden okunur); boşluk ya da kabuğun yorumlayacağı karakter taşıyan dosya yolu tek tırnak içinde yazılır, şema stdin'den geldiyse dosya yerine düz `<file>`. Plan yükselince komut bayraksız yinelenir ve kancalar eklenir. Kancasız site değişikliği önbellek dolunca gösterir: `@perafly/site/next`'in `serverClient()`'ı içerik okumalarını varsayılan olarak 60 saniye önbellekte tutar, yani değişiklik hemen değil bir dakika içinde görünür |
| Taslak ve yayın | `drafts: true` koleksiyonda `data add\|update` taslağa yazar; `--publish` aynı istekte yayınlar. `data ls\|get` yayındaki hâli verir, `--draft` çalışma kopyasını. `_status`: `draft`, `published`, `changed`. `unpublish` ve `revisions restore` onay ister |
| Site kullanıcısı | `users invite` parola almaz: sunucu kişiye parola belirleme bağlantısı yollar (davet 7 gün, sıfırlama 1 saat). Bağlantı tek kullanımlık kimlik bilgisidir: `--json` verisine hiç girmez, loglarda karartılır; `--show-link` yalnız insan çıktısında bir kez yazar ve `--json` ile ajan kipinde istek atılmadan reddedilir. Kullanıcı ve rol yazmak kişinin işidir: ajan girişiyle sunucu 403 verir |
| Rol izinleri | `--content <koleksiyon\|*>=<işler>` yinelenir. İşler: `read`, `create`, `update`, `delete`, `publish`; ya da `all`, `none`, `inherit`. `*` kendi satırı olmayan bütün koleksiyonlardır; koleksiyonun satırı `*`'ın yerine geçer (`posts=none` kapatır, `posts=inherit` satırı kaldırır). `--media none\|read\|write`, `--manage-users` / `--no-manage-users`. Sunucuya her zaman tam `grants` gider: `roles update` bayrakla çağrılınca rolün bugünkü izinlerini okur ve üstüne uygular (verilmeyen bölüm sunucuda en dar değere çekildiği için). `--grants <dosya\|->` izinlerin tamamıdır. `admin` yerleşik roldür, değişmez |
| `studio` | Adres sunucudan gelir (`getContentSettings`'in `studioUrl`'i; `?team=` taşır). Etkileşimli terminalde tarayıcıda açılır, değilse yalnız yazılır. `--local [adres\|port]` yalnız geri döngü `http` adresi alır (`localhost`, `127.0.0.1`, `[::1]`); Stüdyo çerçevede açmadan önce ekranda onay ister. `--preview-path` ve `--set-password-path` sitenin içindeki yoldur (`/` ile başlar; `none` kaldırır) |

### 2.11 Mağaza: `store` ve `extensions`

Site satış yapabilir (backend `docs/API.md` §24–§25). Ödeme site sahibinin kendi Efespay hesabına gider; para Perafly'a
uğramaz. Ürün, varyant, kategori, indirim, müşteri ve sipariş ayrı mağaza kaynaklarıdır (`prd_`, `var_`, `cat_`,
`dsc_`, `cus_`, `ord_`); ilk mağazadan aktarılan sipariş kendi `rec_` kimliğini korur. Vitrin, sepet fiyatı, sipariş
açma ve teşekkür sayfası sitenin kendi anahtarınındır (`@perafly/site`: `store.storefront`, `store.products`,
`store.quote`, `store.checkout`, `store.order`, `createCart`); komutları yoktur.

```bash
perafly store setup                                   # ayarlar, store-manager rolü, yayınlanabilir veri anahtarı (tekrar güvenli)
printf %s "$EFESPAY_KEY" | perafly store payments connect   # anahtar stdin'den; argümanda verilmez
perafly store settings --shipping 4990 --free-above 100000 --success-path /siparis --cancel-path /sepet
perafly store settings --data settings.json           # her gönderilen grup o grubu bütünüyle değiştirir
perafly store summary                                 # kargolanacaklar, stok uyarıları, satışlar, kalan kurulum
perafly store products create --name "Kupa" --price 24900 --stock 10
perafly store products create --data urun.json        # varyantlı ürün: optionNames + variants
perafly store products stock prd_… --delta -2 --reason "kırık"
perafly store products import urunler.csv --dry-run   # satır hatası varsa çıkış 2; sonra --dry-run olmadan
perafly store products bulk set-visibility prd_1 prd_2 --visibility hidden
perafly store products bulk delete prd_1 prd_2 --yes  # en çok 100 ürün; silme onaylı
perafly store products export --out urunler.csv --on-sale --no-featured
perafly store discounts create --name "Hoş geldin" --code HOSGELDIN10 --percent 10
perafly store orders ls --view unfulfilled
perafly store orders fulfill ord_… --line l1=1 --carrier "Kargo" --tracking-number 123456
perafly store orders refund ord_… --amount 4990 --reason "hasarlı" --yes
perafly store orders export --out siparisler.csv
perafly extensions connect webhooks --set url=https://shop.example/kanca --set events=order.paid
perafly extensions deliveries webhooks --limit 20 --offset 20
```

| Konu | Kural |
| --- | --- |
| Para | Her tutar tamsayı küçük birimdir (`--price 24900` = 249,00); ondalıklı değer `validation_error` (çıkış 2). Vergi oranı baz puan (`2000` = %20). İnsan çıktısı tutarı kayan nokta kullanmadan biçimler; para birimini taşımayan yanıtta (ürün, indirim, müşteri) simgesiz ondalık yazar |
| Liste | `--limit` (1–100) ve `--offset` (en çok 5000); `--json` `{ "data": [...], "pagination": { "total", "limit", "offset", "nextOffset" } }` (`nextOffset` son sayfada `null`). Çok değerli süzgeçler virgülle (`--visibility public,hidden`) |
| Gövde | `create` ve `update` bayraklardan ya da `--data <dosya\|->`'den (JSON nesnesi; ikisi birlikteyse bayrak kazanır); hiçbiri yoksa stdin. Argümanda JSON alınmaz |
| Stok | `products update` stok yazmaz (`--stock` reddedilir, gövdedeki `stock` için uyarı); `products stock` `--delta` ya da `--set <n\|none>`, `--expected` ile koşullu; `409 store_stock_conflict` `details.available` taşır |
| Kurulum | `store setup` (`setupStore`) tekrar güvenlidir: ayarları, `store-manager` site rolünü ve vitrinin okuduğu yayınlanabilir veri anahtarını (`pfp_…`; sır değil, `perafly data keys` gösterir) eksikse açar. Yanıtın `created` ve `existing` listeleri `settings`, `role:store-manager`, `key:publishable` adlarını taşır. Ödeme anahtarını yalnız kişi, takım girişiyle bağlar: `perafly store payments connect` anahtarı stdin'den ya da gizli sorudan okur, argümandan asla |
| Ödeme anahtarı | Bağlı mağazada başka hesabın (ya da test ↔ canlı) anahtarı verilirse açık ödeme oturumları önce eski anahtarla kapatılır ya da sonuçlandırılır: bekleyen sipariş iptal edilir, ödenmiş çıkan işlenir. Aynı hesabın yenilenmiş anahtarı oturumlara dokunmaz. `payments disconnect` da ödeme bekleyen siparişleri iptal eder (stok ve indirim kullanımı geri gelir). Müşteri o anda ödüyorsa 409 `store_payment_in_progress` (çıkış 30), Efespay'e ulaşılamazsa 503 `store_payment_unavailable` (çıkış 1): ikisinde de eski bağlantı yerinde kalır ve sipariş almayı sürdürür; hata `retryable: true`, `recovery` aynı komut, birkaç dakika sonra yineleyin. Ödenmemiş siparişin `orders cancel`'ı aynı iki hatayı alabilir; sipariş o zaman iptal edilmez. Anahtar bağlı değilken (ya da o an kaldırılırken, değiştirilirken) iade ve ödenmiş siparişin iptali 409 `store_payments_not_configured` alır, `recovery` `perafly store payments connect` |
| İçe aktarma | `products import <csv>` dosyayı `{ csv, dryRun, mode }` olarak yollar. Dosya sunucunun sınırı kadar olabilir: en çok 1.572.864 bayt (1,5 MB; backend `CSV_MAX_BYTES`) ve 2000 satır (`CSV_MAX_ROWS`). 1,5 MB'tan büyük dosya ağa gitmeden `validation_error` (çıkış 2) alır; 2000 satırı aşan dosyayı sunucu geri çevirir, hiçbir şey yazılmaz (`import_rows_invalid`, çıkış 2). Oluşturulan, güncellenen, atlanan ve satır hataları yazılır. **Satır hatası varsa** sonuç yine yazılır (`--json`'da stdout'ta `{ data: { dryRun, rows, created, updated, skipped, errors } }`), ardından `import_rows_invalid` hatası (stderr, `details: { rowErrors, dryRun }`; `recovery` koşulan komutun `--dry-run`'ıdır) ve **çıkış 2**; `--dry-run`'da da. Kuru çalıştırma değilse hatasız satırlar yazılmıştır. Hatasız içe aktarma çıkış 0 |
| Toplu iş | `products bulk <eylem> <ürün…>` (`bulkStoreProducts`): en çok 100 `prd_…`. Eylemler `delete`, `set-visibility` (`--visibility public\|hidden`), `set-featured` (`--featured` / `--no-featured`), `add-tags`, `remove-tags` (`--tags a,b`, 1–50), `add-categories`, `remove-categories` (`--categories cat_…,…`, 1–20); alt çizgili ad da geçer. Eyleme ait olmayan bayrak `validation_error`. `delete` onay ister (`--yes`). Her ürün kendi sonucunu döner (`results[]`: `ok`, `code` `not_found` ya da `store_conflict`); diğerleri yine değişir, komut çıkış 0'dır |
| Dışa aktarma | `products export` ve `orders export` CSV'yi `--out`'a yazar; yoksa stdout'a (CSV), `--json`'da `{ data: { filename, csv, count } }`. `--out` ile `--json` birlikteyse CSV dosyadadır ve çıktı `{ data: { file, filename, count } }` olur (`file` yazılan mutlak yol). `products export` liste süzgeçlerini alır; `--on-sale` / `--no-on-sale` ve `--featured` / `--no-featured` gövdeye `true` / `false` yazar, verilmezse süzmez. Sipariş dökümü müşteri bilgisi taşır: plan özelliği ister ve araç değildir |
| Sipariş | `orders ls` varsayılan olarak ödenmiş siparişleri listeler (`--view pending` ödeme bekleyen, `abandoned` terk edilmiş). `<sipariş>` `ord_…` ya da `rec_…`. `fulfill` ve eski adı `store fulfill` `--line <satır>=<adet>` ile kısmi kargolar; satır kimlikleri siparişe özgüdür, `l1`, `l2`, … (`orders get`'in `LINE` sütunu; ör. `--line l1=2`); verilmezse kalan her şey |
| İptal ve iade | `orders cancel` önce siparişi okur ve onay ister (ödenmişse soruda iade tutarı). `orders refund` onay ister (`--amount` verilmezse kalanın tamamı; `--restock <satır>=<adet>`). İkisi de `Idempotency-Key` gönderir. İade ve ödenmiş siparişin iptali kişinin işidir (`projects.write` ve `billing.manage` ile tam giriş): ajan ve salt okunur anahtar 403 alır (çıkış 10); `recovery` `perafly login --access full`'dür, yinelenecek komut iletidedir. Önerilen komut (onay sorusunun `recovery`'si de) koşulan komutun bayraklarını taşır: `--amount`, `--reason`, `--restock`, `--no-restock`, `--no-notify`. Askıdaki takımın 403'ü (`team_suspended`) olduğu gibi geçer. İade Efespay onaylayana dek `pending`'dir |
| Uzantı | `extensions connect <ad>` `--set ad=değer` (ayar formundaki türe göre: onay kutusu `true\|false`, çoklu seçim virgüllü; verilmeyen ayarlar korunur) ya da `--data`. İmza sırrı (`pfw_…`) yalnız oluşturulduğunda gelir (uzantının `hasSecret`'i): insan kipinde bir kez stderr'e uyarıyla yazılır, stdout'a ve `--json` verisine hiç girmez; `--json`'da yalnız `--show-secret` ile stderr'e. `action <ad> rotate-secret` ve `disconnect` onaylı. Bilinmeyen uzantı ya da iş 404 `not_found` (çıkış 20); bağlı olmayan uzantıda iş 409 `extension_not_connected` (çıkış 30, `recovery` bağlama komutu). `manageable: false` (salt okunur anahtar ya da ajan profili) uzantıyı yalnız gösterir: `settings` ve `lastError` boş, `info` yalnız herkese açık adresler; `get` bunu `Manage` satırında yazar, `ls` durumun yanına `(read only)` ekler, yönetme uçları (bağlama, ayırma, iş, teslimler) 403 alır (çıkış 10, `recovery` `perafly login --access full`; yinelenecek komut iletidedir, `connect`'in ayarları iletiye yazılmaz: ileti aynı komutu yinelemeyi söyler). `action <ad> rotate-secret`'ın önerdiği komut `--show-secret`'ı taşır. `action <ad> test` uzantı başına 10 dakikada 10 kez, `order-report`'un deneme raporu ayrıca günde (UTC) 5 kez çalışır ve yeniden bağlamak sıfırlamaz: aşınca 429 `rate_limited` (çıkış 40), ileti `details.retryAfterSeconds`'tan bekleme süresini yazar |
| Teslimler | `extensions deliveries <ad>` olay gönderen uzantının (`hasDeliveries`) teslimlerini yeniden eskiye listeler; 30 gün tutulur. `--limit` (1–100, varsayılan 50), `--offset` (0–5000). İnsan çıktısı toplamı ve sonraki `--offset`'i yazar; `--json` API sayfasını olduğu gibi verir: `{ "data": [...], "total", "limit", "offset" }` |
| Asistan | `extensions connect assistant` sitenin MCP adresini açar (`info.mcpUrl`: üretimde `https://mcp.perafly.com/sites/<proje>`, yerelde `<api>/mcp/sites/<proje>`; her zaman `info.mcpUrl`'i kullanın). Site yöneticisi bu adresi kendi asistanının bağlayıcı ayarlarına yapıştırır ve site hesabıyla girer; asistan o kişinin site rolüyle çalışır. Bağlantılar sitenin `/admin`'inde listelenir ve kesilir (CLI komutu yok: `perafly api GET /v1/projects/<proje>/assistant/connections`) |

Anahtar şifreli saklanır ve hiçbir çıktıda görünmez (sunucu son dört karakteri döner). Ajan (MCP) mağazayı kurar;
ürünleri (toplu iş dahil), kategorileri, stoğu ve indirimleri yazar; siparişi kargoya verir, not düşer, ödenmemiş siparişi iptal eder.
Ödeme anahtarını bağlayamaz, iade edemez, siparişleri dışa aktaramaz, uzantı bağlayamaz.

### 2.12 Site şablonları: `init --template`

```bash
perafly templates                                   # şablonlar: ad ve tek satırlık açıklama
perafly init --template shop --cwd my-shop          # mağaza: katalog, ürün sayfası, sepet, ödeme, sipariş sayfası
perafly init --template content                     # içerik sitesi, bu klasöre
perafly init --template shop --create --github      # kopya, sonra proje ve depo (init --create gibi)
```

| Konu | Kural |
| --- | --- |
| Kaynak | Şablonlar npm paketinin içindedir (`dist/templates.json`; `npm run build` `scripts/templates-pack.mjs` ile `examples/shop-site` ve `examples/content-site`'tan üretir). Tek dosya ikili (`npm run build:binary`) aynı yükü derlemede gömer. Ağ yok; şablondan hiçbir şey çalıştırılmaz. Yükü olmayan bir derleme `templates_unavailable` (çıkış 1) verir, `recovery`: `npx perafly init --template <ad>` |
| Paketlenmeyen | `node_modules`, `.next`, `.git`, `.perafly`, `.vercel`, kökteki `out`/`build`/`dist`, kilit dosyaları, `next-env.d.ts`, `*.tsbuildinfo`, bütün `.env*` dosyaları, `.npmrc`, arşivler, kökteki `perafly.jsonc` |
| `.env.example` | Kaynaktaki örnek dosyası okunmaz. Paketleme betiği kökte yalnız değişken adlarından yenisini üretir (`PERAFLY_PROJECT_ID=`, `PERAFLY_API_URL=`, `PERAFLY_PUBLISHABLE_KEY=`; isteğe bağlılar açıklama satırı), kopyalanan README'nin `cp .env.example .env.local` adımı çalışsın diye. CLI yükte bu dosyayı yalnız kökte ve yalnız boş satır, `#` açıklaması ya da değersiz `ADI=` satırlarıyla kabul eder; değer taşıyan satır yükü `invalid_install` ile reddettirir |
| Yazım | Yalnız hedef klasöre (`--cwd` ya da bulunulan klasör; yoksa açılır). Her yol yeniden denetlenir: mutlak yol, `..`, ters bölü ve paketlenmemesi gereken ad yükü bütünüyle reddettirir (`invalid_install`, çıkış 1). Bağlantı (symlink) izlenmez ve oluşturulmaz: yolda ya da hedefte bağlantı `--force` ile bile `template_unsafe_target` (çıkış 30). Dosyalar 0644 yazılır, çalıştırılabilir bit kalmaz |
| Var olan dosya | Şablonun bir dosyası klasörde varsa hiçbir şey yazılmaz: `template_files_exist` (çıkış 30; `details.files` ilk 20 yol, `details.count`; `recovery` boştur, çünkü üzerine yazmak kişinin kararıdır: ileti boş klasörü ya da `--force`'u söyler). `--force` üzerine yazar. `perafly.jsonc` varsa korunur ve doğrulanır, yoksa `init` gibi çatıya göre yazılır |
| Çıktı | `--json`: `{ "data": { "template", "files", "overwritten", "next": [{ "command", "description" }], "framework", "project" } }` (`--github` ile `git`, `gitError` de). `files` yazılan yollardır (`perafly.jsonc` yazıldıysa o da). `next` bu sırayla: `npm install`, klasör bağlı değilse `projects create --name <name> --link`, `data apply content/schema.json` (açıklaması değişiklik kancası olmayan planda `--no-hooks` eklemeyi söyler), `npm run seed`; mağazada `store setup`, `store settings --data content/store-settings.json`, `store products import content/products.csv --dry-run`, `store products import content/products.csv`; sonra `npx @perafly/admin init --no-builder`, `publish`, `share public` (yeni proje önce özeldir; §1); mağazada `store payments connect` (Efespay gizli anahtarı gizli sorudan ya da stdin'den, argümandan asla), içerik şablonunda `studio --preview-path /api/perafly/preview` (Stüdyo'nun taslak önizlemesi); en son `users invite <email> --role admin` (`/admin` panelinin ilk kişisi; parola belirleme bağlantısı alır). Şablonun `npm run seed`'i CLI hatasını bir cümleyle anlatır; koleksiyonlar yoksa önce `perafly data apply content/schema.json` (gerekirse `--no-hooks`) der |
| Şablonsuz | `init` eskisi gibidir; `--force` yalnız `--template` ile geçerlidir (değilse `validation_error`, çıkış 2) |

## 3. Genel bayraklar, ortam değişkenleri, dosyalar

### 3.1 Genel bayraklar ve ortam değişkenleri

| Bayrak | Ortam değişkeni | Açıklama |
| --- | --- | --- |
| `--json` | — | Makine çıktısı (§4) |
| `--project <hedef>` | `PERAFLY_PROJECT` | `prj_…`, ad, canlı adres ya da özel alan adı |
| `--team <takım>` | `PERAFLY_TEAM` | Takım adı ya da kimliği |
| `--api-url <url>` | `PERAFLY_API_URL` | Varsayılan `https://api.perafly.com` |
| `--profile <ad>` | `PERAFLY_PROFILE` | Adlandırılmış profil |
| `-y, --yes` | `PERAFLY_YES` (`1`, `true`, `yes`) | Yerel onayları geçer (§4.3) |
| `--cwd <yol>` | — | Komuttan önce klasör değiştirir; hedef çözümlemeyi etkiler |
| `--wait`, `--no-wait`, `--wait-timeout` | — | Kuyruklayan komutlarda (publish, promote, rollback, domains) |
| — | `PERAFLY_TOKEN` | API anahtarı (`pfa_…`); kayıtlı girişin önüne geçer; CI için önerilen yol |
| — | `PERAFLY_CLAIM_TOKEN` | Hesapsız projenin anahtarı (`pfc_…`); `.perafly/state.json`'ın önüne geçer |
| — | `PERAFLY_NON_INTERACTIVE` | Herhangi bir değer: hiç soru sorulmaz |
| — | `PERAFLY_AGENT` | `1`, `true`, `yes`: ajan kipi (§4.3) |
| — | `PERAFLY_AGENT_ALLOW_DESTRUCTIVE` | Ajan kipinde yalnız yerel koruma kaldıran işi (`unlink`) onaylar |
| — | `PERAFLY_HOME` | Durum dizini; varsayılan `~/.perafly` |
| — | `PERAFLY_CREDENTIAL_STORE` | `keyring` anahtar zincirini, `plaintext` düz dosyayı zorlar |
| — | `PERAFLY_MCP_WORKSPACE_ROOT`, `PERAFLY_MCP_URL` | §2.5 |
| — | `PERAFLY_DEBUG` | stderr'e tanılama; sır yazılmaz |
| — | `PERAFLY_TELEMETRY_DISABLED`, `DO_NOT_TRACK` | Telemetriyi kapatır (varsayılan zaten kapalı, §9) |
| — | `CI`, `NO_COLOR`, `FORCE_COLOR` | `CI` ajan kipi gibi davranır; diğerleri renk |
| — | `GITHUB_ACTIONS`, `GITLAB_CI`, `BITBUCKET_*`, `CIRCLECI` ve sağlayıcının dal/işleme değişkenleri | `publish` dalı ve işlemeyi buradan okur (§2.6); `--branch` ve `--commit` önüne geçer |

Spacefast'ten farklı olarak `--token <değer>` ve `--claim-token <değer>` yoktur: argüman kabuk geçmişine ve süreç
listesine düşer. Belirteç `PERAFLY_TOKEN` ya da `perafly login --token-stdin` ile verilir (§9).

### 3.2 Yapılandırma ve kimlik bilgisi konumları

| Konum | İçerik |
| --- | --- |
| `~/.perafly/config.json` | Profiller, varsayılan takım, API adresi |
| macOS Keychain, Linux Secret Service, Windows Credential Manager | Giriş anahtarı; önceliklidir. Kilitliyse `credential_keyring_unavailable` |
| `~/.perafly/credentials/<profil>.json` | Anahtar zinciri yoksa düz dosya, izin `0600`. Tek dosya ikilide her zaman burası (§8) |
| `perafly.jsonc` | Proje yapılandırması (§5); işlenir, yayınlanır, sunulmaz |
| `.perafly/project.json` | İşlenir: proje kimliği, takım, API adresi |
| `.perafly/state.json` | İşlenmez: hesapsız projenin anahtarı, önbellek. CLI `.gitignore`'a ekler |

### 3.3 Hedef çözümleme

Proje, ilk eşleşen kazanacak biçimde seçilir:

1. `--project` ya da `PERAFLY_PROJECT`.
2. `.perafly/state.json`'daki hesapsız proje; `.perafly/project.json` başka projeyi gösteriyorsa atlanır.
3. `.perafly/project.json`. Proje kimliğinin tek yeri burasıdır; `perafly.jsonc` kimlik taşımaz (§5).
4. `.perafly/state.json` önbelleği.
5. Hesapta tek proje varsa o; birden çoksa etkileşimli kipte sorulur, değilse `no_project_selected` (çıkış 2).
   `publish` bu adımda sormaz, yeni proje açar.

Takım: `--team` → `.perafly/project.json` → profilin varsayılanı → tek takım; çoksa sorulur ya da `no_team_selected`.
API adresi: `--api-url` → `PERAFLY_API_URL` → `.perafly/project.json` → profil → `https://api.perafly.com`. Kimlik
bilgisi yalnız verildiği API adresine gönderilir.

## 4. Makine çıktısı ve ajan kipi

### 4.1 `--json` sözleşmesi ve hata nesnesi

- Başarı: stdout'a yalnız `{ "data": … }`; liste uçları `{ "data": [...], "pagination": … }` olarak aynen geçer.
- Hata: stderr'e yalnız `{ "error": … }`; stdout boş kalır. İki istisna sonucu önce stdout'a yazar, sonra hatayla
  çıkar: `doctor` (`doctor_check_failed`) ve satır hatalı `store products import` (`import_rows_invalid`). Akış komutları (`logs -f`, `agent`) satır başına bir nesne
  yazar. Gizli değerler (anahtarlar, imzalı yükleme adresleri) `[redacted]` olur.

| Alan | Anlam |
| --- | --- |
| `code` | Kararlı kod (ör. `confirmation_required`); sunucu hatasında RFC 9457 yanıtındaki `code` aynen taşınır |
| `message` | İnsan için: ne oldu, ne yapılmalı |
| `status`, `type`, `title` | Sunucu hatasında HTTP durumu ve RFC 9457 alanları |
| `retryable`, `recovery` | Yeniden denenebilir mi; çalıştırılabilir sonraki komut (ör. `perafly rollback v2 --yes`), önerilecek tek komut yoksa `null`. Komutun bilemediği değer yer tutucuyla yazılır (`perafly link <project>`). Komut dışında açıklama taşımaz: açıklama `message`'dadır |
| `requestId`, `suggestions` | Destek için istek kimliği (yerel hatada `null`); yakın eşleşmeler (ör. proje adları) |
| `pointer` | Doğrulama hatasında hatalı girdiye RFC 6901 JSON Pointer (`perafly.jsonc` dahil) |

Sunucu kodları OpenAPI'de tanımlanır (ör. `noop_publish`). CLI'ın kendi kodları bu repoda tanımlanır: `auth_required`,
`credential_expired`, `credential_keyring_unavailable`, `confirmation_required`, `no_project_selected`,
`no_team_selected`, `validation_error`, `handoff_link_in_argv`; mağaza için `import_rows_invalid` (çıkış 2; §2.11); şablonlar
için `template_files_exist`, `template_unsafe_target` (çıkış 30) ve `templates_unavailable` (çıkış 1; §2.12); Git için `not_a_git_repository` (çıkış 2), `git_not_found`
ve `git_command_failed` (çıkış 1), `git sync --wait`'te düşen yazım için `git_sync_failed` (çıkış 1); `doctor` için `doctor_check_failed` (çıkış 1). Onay kodları (`approval_required`,
`approval_declined`) sunucudan gelir (§4.3).

### 4.2 Çıkış kodları

| Kod | Ad | Ne zaman |
| --- | --- | --- |
| 0 | ok | Başarı |
| 1 | unknown | Beklenmeyen hata; `doctor`'da düşen denetim |
| 2 | validation | Hatalı bayrak ya da argüman, HTTP 422, eksik onay; `store products import`'ta satır hatası (`import_rows_invalid`) |
| 10 | auth | HTTP 401/403, süresi dolmuş ya da eksik kimlik, kilitli anahtar zinciri |
| 20 | not-found | HTTP 404/410 (kapsam dışı kayıt da 404 döner, backend §11) |
| 30 | conflict | HTTP 409; plan ya da kredi sınırı (HTTP 402, sınırı adlandıran `code`); `init --template`'te var olan dosya ya da güvensiz hedef (`template_files_exist`, `template_unsafe_target`) |
| 40 | network | Ağ hatası ve hız sınırı (HTTP 429, `Retry-After`); yeniden denenebilir |
| 50 | timeout | `--wait-timeout` aşıldı; iş sunucuda sürer. `git sync --wait` 60 saniyede sonuç alamazsa da (`wait_timeout`) |
| 130 | cancelled | Ctrl-C ya da reddedilen soru |

Onay bekleyen çağrı `--no-wait` ile `approval_required` (çıkış 2), reddedilen onay `approval_declined` (çıkış 10) verir.

### 4.3 Ajan kipi ve onaylar

- Soru yalnız stdin ve stdout terminalse, `--json` yoksa, `CI` ve `PERAFLY_NON_INTERACTIVE` tanımsızsa sorulur.
- `PERAFLY_AGENT=1` ya da `CI` varsa `--json` kendiliğinden eklenir ve sorular kapanır (`mcp`, `mcp proxy`, `api`,
  `--help`, `--version` hariç).
- Ajan kipi **asla `--yes` anlamına gelmez.** Yıkıcı uzak işlem her çağrıda açık `--yes` ister; yoksa
  `confirmation_required` (çıkış 2). `PERAFLY_AGENT_ALLOW_DESTRUCTIVE=1` yalnız yerel işleri (`unlink`) onaylar.

Onayın iki katmanı vardır, biri diğerinin yerine geçmez:

| Komut | Yerel onay (`--yes`) | Sunucu onayı (ajan profili, backend §4.3) |
| --- | --- | --- |
| `publish` (canlı hedef) | Hayır | Evet: canlı sürümün üzerine yayın (yeni proje ve önizleme hariç) |
| `promote` | Hayır | Evet |
| `rollback` | Evet | Evet |
| `domains add`, `domains rm` | `rm` için evet | Evet |
| `env set`, `env rm` | `rm` için evet | Ajan profiliyle yapılamaz (backend API §20.5) |
| `data collections rm`, `data rm`, `storage rm` | Evet | — |
| `data keys --rotate-publishable\|--revoke-secret`, `--create-secret` (var olanı değiştirirken), `sftp rm` | Evet | Ajan profiliyle yapılamaz |
| `projects rm`, `projects transfer` (planlanan), `api-keys create` | Evet (`api-keys create` hariç) | Ajan profiliyle yapılamaz |
| `versions rm`, `api-keys revoke`, `share revoke` | Evet | — |
| `git disconnect` | Evet | Ajan profiliyle yapılamaz |
| `git approve` | Evet; ajan kipinde yalnız açık `--yes` (`PERAFLY_YES` sayılmaz) | Ajan profiliyle yapılamaz |
| `git set`, `git create`, `git sync` | Hayır | Ajan profiliyle yapılamaz (403) |
| `api DELETE …` | Evet | Uç neyse onun kuralı (ham istek sunucu onayını beklemez; `approval_required` hata olarak döner) |

Sunucu onayı yalnız ajan profilli kimlikte aranır; `full` profilli kişi girişi beklemez. İstek panele ve mobile
bildirim olarak düşer, yaklaşık 10 dakika geçerlidir. CLI `--wait` ile kararı bekler; `--no-wait` ile
`approval_required` hatasında yürütme kimliğini (`exe_…`) ve onay bağlantısını döner, onaydan sonra
`perafly operations resume <exe_…>` işi sürdürür (MCP'de `resume_execution`). Bekleyen işin yerine ikinci iş
başlatılmaz.

## 5. `perafly.jsonc`

Derleme ve çatı algılama Vercel'indir; bu dosya yalnız üzerine yazar. Dosya yayınlanır ama sunulmaz. Kendi çalışma
zamanımız olmadığından `runtime` anahtarı yoktur.

| Anahtar | Tür | Anlam | Faz |
| --- | --- | --- | --- |
| `$schema` | string | Editör için şema adresi: `https://perafly.com/schemas/perafly.json` | 3 |
| `build` | object | `rootDirectory`, `installCommand`, `buildCommand`, `outputDirectory`, `framework` | 3 |
| `redirects` | array | Yönlendirmeler: `source`, `destination`, kalıcılık | 3 |
| `rewrites` | array | Adres yeniden yazma: `source`, `destination` | 3 |
| `headers` | array | Yanıt başlıkları: `source`, `headers: [{ key, value }]` | 3 |
| `crons` | array | Zamanlanmış işler (Vercel Cron): `path`, `schedule` | 9 |
| `access` | string | Projenin ilk erişimi: `private` ya da `public`; yalnız proje açılırken okunur | 8 |

Dosya proje kimliği taşımaz (`project`, `name` anahtarları yoktur): klasörün hangi projeye bağlı olduğu
`.perafly/project.json`'dadır, yeni projenin adı `publish --name` ile verilir (backend §3).

```jsonc
{
  "$schema": "https://perafly.com/schemas/perafly.json",
  "build": { "framework": "astro", "buildCommand": "npm run build", "outputDirectory": "dist" },
  "redirects": [{ "source": "/blog/:slug", "destination": "/yazilar/:slug", "permanent": true }],
  "headers": [{ "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "max-age=31536000" }] }],
  "crons": [{ "path": "/api/gunluk-ozet", "schedule": "0 6 * * *" }]
}
```

Şema bu repoda `schemas/perafly.json` olarak tutulur ve tek kopyadır; npm paketiyle birlikte dağıtılır, backend
doğrulama için aynı dosyayı paketten okur (backend §3). `perafly init` dosyayı `$schema` ile yazar; CLI yüklemeden önce
doğrular, hatayı `validation_error` ve `pointer` ile verir. `redirects`, `rewrites` ve `headers` Vercel'in `vercel.json`
alan adlarını kullanır; sunucu kuralları olduğu gibi geçirir.

## 6. Ajanlar

### 6.1 Bağlantı türleri

| Tür | Yazılan yapılandırma | Kimlik | Dosya sistemi |
| --- | --- | --- | --- |
| Yerel (varsayılan) | `perafly mcp` (stdio) | CLI girişi ya da `PERAFLY_TOKEN` | Çalışma klasörünü okur |
| Köprü (`--remote`) | `perafly mcp proxy` (stdio → HTTPS) | CLI girişi (`pfa_` anahtarı) | Yok; dosyalar satır içi |
| OAuth (`--remote --oauth`) | `https://mcp.perafly.com` (Streamable HTTP) | Editör, OAuth | Yok; dosyalar satır içi |

Köprü kimlik bilgisini yalnız onu veren API'nin ve MCP'nin adreslerine ya da yerel döngü adresine gönderir. Devir
bağlantısı (`pfh_…`, tek kullanımlık, 15 dakika) `login --handoff` ile stdin'den okunur (`setup agent --handoff`
planlanan) ve tek projeye bağlı anahtar verir; argüman olarak verilirse `handoff_link_in_argv` ile reddedilir.

### 6.2 Araçlar ve dosya erişimi

MCP araçları açık API'nin işlem adlarını taşır (`listProjects`, `promoteProjectVersion`, `lookupUrl`, `searchDocs`…);
buna şu üçü eklenir (backend §4.1). Liste elle yazılmaz, OpenAPI'den üretilir (§7); izinler barındırılan MCP'yle
aynıdır (`lookupUrl` `projects.read` ister, `searchDocs` ve `listPlans` her kimliğe açıktır). İçerikte ajan taslağı
yazar, yayınlar ve geçmişi okur (`publishRecord`, `unpublishRecord`, `listRecordRevisions`, `getRecordRevision`,
`restoreRecordRevision`), içerik ayarlarını okur ve yazar, site kullanıcılarını ve rolleri yalnız görür
(`listSiteUsers`, `getSiteUser`, `listSiteRoles`). Kişi eklemek, rol vermek, parola bağlantısı üretmek ve site oturumu
uçları araç değildir. Mağazada ajan okur (`getStoreSummary`, `listStoreProducts`, `listStoreOrders`,
`getStoreOrderDetails`, `exportStoreProducts`, `listExtensions` …) ve yazar (`createStoreProduct`, `adjustStoreStock`,
`bulkStoreProducts`, `importStoreProducts`, `createStoreDiscount`, `fulfillStoreOrder`, `cancelStoreOrder`,
`addStoreOrderNote` …); vitrin ve sepet fiyatı (sitenin anahtarı), `refundStoreOrder`, `exportStoreOrders`, uzantı
bağlama ve işleri, asistan bağlantıları araç değildir.

- `publish`: yerelde `path` (klasör, dosya, arşiv) ya da çalışma klasörü; barındırılanda satır içi dosyalar.
- `operation_status`: `opr_…` durumunu sorgular; başarı yalnız uç durum başarılıysa bildirilir.
- `resume_execution`: onay bekleyen işi sürdürür; yerine ikinci iş başlatılmaz.

Yerel MCP'de kök sırası `--workspace-root` / `PERAFLY_MCP_WORKSPACE_ROOT` → istemcinin bildirdiği kök → başlangıç
klasörüdür. Kök dışındaki mutlak yol, köke kaçan yol (`..`), sembolik bağ, düzenli olmayan dosya ve kimlik bilgisi
benzeri dosya reddedilir; hiçbir yoldan yüklenmeyen dosyalar (§9) burada da dışlanır. Hesapsız yayında anahtar
`.perafly/state.json`'a yazılamazsa çağrı düşer; anahtar araç sonucuna yazılmaz.

### 6.3 Eklentiler ve beceri

Öneri: eklentiler `plugins/claude-code/`, `plugins/cursor/`, `plugins/codex/` altında, beceri `skills/perafly/`
(`SKILL.md` ve başvuru dosyaları) altında tutulur; her eklenti MCP yapılandırmasını ve beceriyi taşır. Beceri backend
§4.1'in kurallarını yazılı taşır: şemayı okumadan çağırma, yazmayı okuyarak doğrulamadan başarı bildirme, bekleyen
onayın yerine ikinci iş başlatma (`resume_execution` ile sürdür), `--yes`'i kendiliğinden ekleme. Beceri CLI ile
birlikte paketlenir.

## 7. Mimari ve önerilen repo yapısı

Node + TypeScript (backend §9). CLI ince bir istemcidir; sözleşme `GET https://api.perafly.com/openapi.json`'dadır.
OpenAPI'nin anlık görüntüsü repoda tutulur, tipli istemci ondan üretilir; CI'da canlı sözleşmeyle fark varsa iş düşer.
Uzak işlem yapan her komut bir `operationId` taşır (`perafly projects ls` → `listProjects`); MCP araç adları aynıdır.
CLI'a özgü mantık yalnız bildirim ve yükleme, kimlik saklama, hedef çözümleme, çıktı ve MCP dosya erişimidir.

```text
perafly-cli/
├── src/
│   ├── commands/          # komut başına bir dosya: bayrakları okur, işlemi çağırır, sonucu çıktıya verir
│   ├── api/               # openapi.json anlık görüntüsü ve ondan üretilen istemci (elle düzenlenmez)
│   ├── publish/           # bildirim (yol, boyut, sha256), dışlama kuralları, yükleme, işlem bekleme
│   ├── mcp/               # yerel MCP sunucusu (stdio), köprü, araç kaydı, dosya erişim denetimi
│   ├── auth/              # cihaz akışı, anahtar zinciri ve düz dosya deposu, belirteç seçimi
│   ├── config/            # profiller, hedef çözümleme, perafly.jsonc okuma ve doğrulama
│   ├── git/               # CI algılama, dal kuralları, uzak adres ve Git kimlik yardımcısı
│   └── output/            # insan çıktısı, --json zarfı, hata nesnesi, çıkış kodları
├── schemas/perafly.json   # perafly.jsonc JSON Şeması (tek kaynak)
├── schemas/content.json   # içerik şeması dosyasının JSON Şeması (`data apply`; tek kaynak)
├── packages/site/         # @perafly/site: sitelerin içerik istemcisi, site kullanıcısı girişi, Stüdyo köprüsü
├── packages/admin/        # @perafly/admin: sitelerin yönetim paneli ve sayfa düzenleyicisi (TypeScript kaynağı)
├── examples/content-site/ # örnek tema: içerik şeması, önizleme, görsel düzenleme, @perafly/admin paneli (İngilizce)
├── plugins/               # claude-code/, cursor/, codex/
├── skills/perafly/        # beceri
└── test/                  # birim, sözleşme (OpenAPI) ve uçtan uca testler
```

`packages/site` ayrı bir pakettir (`@perafly/site`; kendi `package.json`'ı, testleri ve derlemesi vardır) ve CLI'ın
`dist`'ine girmez. Bağımlılığı yoktur, yalnız açık API'yi çağırır; Stüdyo aynı istemcinin kopyasını kullanır
(`perafly-frontend` `npm run studio:sdk`). İçerik şemasının kopyası da `perafly-frontend/public/schemas/`'tadır
(`https://perafly.com/schemas/content.json`).

`packages/admin` da ayrı bir pakettir (`@perafly/admin`): Perafly'da yayınlanan Next.js sitelerinin kendi `/admin`'i.
Her sitede aynı panel (ana sayfa, web sitesi, sitenin tarif ettiği bölümler, dosyalar, SEO, ayarlar) ve isteğe bağlı
sayfa düzenleyicisi. CLI'ın `dist`'ine girmez ve derlenmez: TypeScript kaynağı olarak dağıtılır, çünkü sitenin
modüllerini (`@site/*`) içe aktarır ve onu sitenin derleyicisi derler. Mimarisi, kurulumu ve sözleşmesi
`packages/admin/docs/`'tadır (`architecture.md`, `install.md`, `adapters.md`); kararlar backend
`docs/DEVELOPMENT_STEPS.md` §17'dedir. Çalışma komutları:

| Komut | İş |
| --- | --- |
| `npm run admin:test` | Paketin testleri: kurulum komutu ve çekirdek (React ve Next.js'siz yarısı) |
| `npm run admin:pack [-- --to <site> [--install]]` | Testleri koşar, `.tgz` üretir; `--to` ile onu ve site SDK'sını (`@perafly/site`) sitenin `vendor/` klasörüne koyar, `--install` ile sitede kurar (kilit dosyasındaki özeti de yeniler). Yayınlanmamış bir değişikliği sitede denemek içindir: siteler paketleri npm'den kurar, deneme bitince site npm sürümüne döner |
| `npm run admin:routes -- <site>/app` | Rota haritasını (`packages/admin/routes.json`) başvuru sitenin `app/admin` ağacından üretir |
| `npm run admin:dev -- --site <site>` | Geliştirirken: kaynağı sitenin `node_modules/@perafly/admin` klasörüne kopyalar ve değiştikçe eşitler (`next dev` canlı görür) |

İki paket npm'e kendi etiketleriyle gider (`.github/workflows/packages.yml`; belirteçsiz, aşamalı ve kaynak
doğrulamalı, §8.3): `site-v<sürüm>` `@perafly/site`'ı, `admin-v<sürüm>` `@perafly/admin`'i npm'de onaya düşürür;
etiketteki sürüm paketin `package.json`'ıyla aynı olmalıdır. Önce `@perafly/site` yayımlanır (panelin eş bağımlılığı).
Elle yayın: paketin klasöründe `npm publish` (ya da onaya düşürmek için `npm stage publish`).

Paketin kendi komutu sitede çalışır: `npx @perafly/admin init` (rota dosyaları, boş sitede başlangıç bağdaştırıcıları,
`tsconfig` yolu), `routes`, `doctor`.
`perafly` komutunun sözleşmesine (§2–§5) girmez.

MCP sunucusu ve köprü resmî TypeScript SDK'sıyla (`@modelcontextprotocol/sdk`) yazılır. Diğer seçimler karar değil,
öneridir: argüman ayrıştırıcı `commander` (hafif) ya da `oclif` (yardım ve komut haritası verir); OpenAPI istemcisi
`openapi-typescript` + `openapi-fetch`; paketleyici `tsup` (tek ESM çıktı); test koşucusu `vitest`; anahtar zinciri
`@napi-rs/keyring`; tek dosya ikili için Node SEA ya da `bun build --compile`.

## 8. Dağıtım ve sürümleme

- **npm** (Faz 3): paket `perafly`; ad 13 Kasım 2026'da npm'de boştu. `bin`: `perafly` ve `pf`. Yayın CI'dan, npm'in
  güvenilir yayıncısıyla (belirteçsiz) ve kaynak doğrulamasıyla (provenance) yapılır (§8.3). En düşük Node sürümü 22'dir.
- **Tek dosya ikililer** (Faz 11): `perafly-darwin-arm64`, `perafly-darwin-x64`, `perafly-linux-x64`,
  `perafly-linux-arm64`, `perafly-windows-x64.exe`. Node SEA ile yapılır: içinde resmî Node derlemesi (şu an 24;
  macOS Intel ikilisinde 22, §8.2) ve bütün bağımlılıklar vardır, makinede Node gerekmez. Linux ikilileri glibc ister
  (musl, ör. Alpine: npm). macOS ikilileri yalnız ad-hoc imzalıdır (notarization yok); Windows ikilisi imzasızdır.
  **İkilide işletim sisteminin anahtar zinciri yoktur**: yerel modül (`@napi-rs/keyring`) ikiliye girmez, kimlik
  `~/.perafly/credentials/` altındaki `0600` dosyaya yazılır (`perafly login` "Stored in the credentials file" der,
  `--json`'da `store: "plaintext"`); `PERAFLY_CREDENTIAL_STORE=keyring` ikilide `credential_keyring_unavailable` verir.
  Anahtar zinciri isteyen npm paketini kullanır.
- **Homebrew**: tap deposundan, aynı ikililerle (macOS ve Linux).
- **Yapılandırma**: GitHub deposu ve tap adı `packaging/release.json`'dadır (tek kaynak). GitHub örgütü henüz karar
  değildir; değişirse burası ve kurulum betiklerindeki varsayılan depo satırı değişir (test eşliği denetler).

### 8.1 Kurulum

```bash
npm install -g perafly                     # Node 22+; anahtar zincirini kullanır
brew install perafly/tap/perafly           # macOS, Linux
curl -fsSL https://github.com/perafly/perafly-cli/releases/latest/download/install.sh | sh   # macOS, Linux
```

Windows: `irm https://github.com/perafly/perafly-cli/releases/latest/download/install.ps1 | iex`.

**Kurulum betiği** (`packaging/install.sh`, POSIX sh): platformu algılar (Rosetta altındaki kabukta yerel arm64),
ikiliyi ve `SHA256SUMS`'u indirir, **SHA-256 özetini doğrular, uymazsa hiçbir şey kurmaz**; ikiliyi kurulum klasöründe
çalıştırıp sürümünü denetler, `~/.perafly/bin/perafly`'a kurar (`pf` kısa adıyla, yoksa) ve PATH talimatı verir. sudo
istemez, kabuk dosyalarına dokunmaz; yalnız iki dosya indirir, belirteç ya da kişisel veri göndermez. Ortam
değişkenleri: `PERAFLY_VERSION` (ör. `0.9.0`; yoksa en son yayımlanan), `PERAFLY_INSTALL_DIR` (mutlak yol),
`PERAFLY_DOWNLOAD_BASE` (ayna ya da yerel deneme: dosyalar bu adresin altından alınır; https, http yalnız localhost).
`install.ps1` aynı değişkenleri okur ve `%USERPROFILE%\.perafly\bin`'e kurar.

**El ile**: GitHub Releases'ten ikiliyi ve `SHA256SUMS`'u indir, özeti doğrula, çalıştırılabilir yap ve PATH'teki bir
klasöre `perafly` adıyla taşı:

```bash
sha256sum -c SHA256SUMS --ignore-missing            # macOS: shasum -a 256 -c SHA256SUMS --ignore-missing
chmod +x perafly-linux-x64 && mv perafly-linux-x64 ~/.local/bin/perafly
```

Windows'ta `Get-FileHash -Algorithm SHA256 perafly-windows-x64.exe` çıktısı `SHA256SUMS`'taki satırla aynı olmalı.

### 8.2 Yerel derleme

- `npm run build:binary`: geçerli platformun ikilisi, `dist-bin/perafly-<os>-<arch>[.exe]` (işlenmez). Gömülen Node
  betiği çalıştıran Node'dur; resmî derleme olmalı (nodejs.org, nvm, `actions/setup-node`), paylaşımlı kütüphaneye bağlı
  Node (ör. Homebrew'unki) taşınabilir ikili vermez. Başka bir Node: `--node <yol>` ya da `PERAFLY_SEA_NODE`.
  `--expect-target <hedef>` makine başka hedef derlerse düşer.
- macOS Intel (darwin-x64): Node ikilisinin Mach-O başlığındaki boş yer sürümden sürüme değişir, gömme 152 bayt ister.
  Node 24.24.0'da yer yok (112 bayt): öyle derlenen ikili açılmaz (`dyld: … unsupported thread-local, larger than 4GB`);
  22.24.0 ve 24.23.0 ile açılır. Yayın hattı bu hedefi 22.24.0'a sabitler (`release.yml`, ikili matrisindeki `node`;
  24.24.0'la aynı güvenlik sürümünün Node 22 karşılığı), öteki hedefler `BINARY_NODE_VERSION`'ı kullanır. Sabit
  kendiliğinden yükselmez: Node 22'nin her güvenlik sürümünde elle yükseltilir, önce dry run'la denenir (§8.3, adım 2).
  Node 24 bu hedefte yeniden çalışınca sabit kalkar; Node 22'nin bakımı Nisan 2027'de biter.
- `npm run checksums`: `dist-bin/SHA256SUMS` (GNU `sha256sum` biçimi).
- `npm run homebrew:formula`: `packaging/homebrew/perafly.rb` şablonunu sürüm, depo ve `SHA256SUMS` ile doldurur →
  `dist-bin/perafly.rb` (macOS ve Linux'un dört ikilisinin özeti gerekir).

### 8.3 Yayın süreci

Yayımlamak kişinin kararıdır: iş akışı yalnız taslak açar; taslağı yayımlamak, tap'i güncellemek ve npm paketini açmak
(`package.json` `private`, karar 12) elle yapılır.

1. `package.json` sürümünü yükselt; `CHANGELOG.md`'de "Unreleased" başlığını sürüme çevir; ana dala birleştir.
2. İsteğe bağlı prova: Actions → Release → Run workflow (dry run açık, varsayılan). Typecheck, test, build; beş
   platformda ikili ve duman testi; `SHA256SUMS`, `perafly.rb` ve kurulum betikleri yapıt olarak kalır, hiçbir şey
   yayımlanmaz.
3. Etiketi it: `git tag v<sürüm> && git push origin v<sürüm>`. İş akışı etiketi `package.json` sürümüyle karşılaştırır,
   aynı denetimleri yapar ve dosyaları **taslak** GitHub Release'e yükler (yayımlanmış sürümün dosyalarını değiştirmez).
4. npm yayını yalnız etikette yapılır ve belirteç kullanmaz: npm'in güvenilir yayıncısı (OIDC) ile aşamalı yayın
   (`npm stage publish`). Sürüm npm'de onaya düşer; paket sahibi npmjs.com'da **Staged Packages** sekmesinden ya da
   `npm stage approve <kimlik>` ile iki adımlı doğrulamayla açar. Kaynak doğrulaması kendiliğinden eklenir. Sürüm npm'de
   zaten varsa ya da `package.json` `private: true` ise adım atlanır.
   **Bir kez kurulur** (paket başına, hesapta iki adımlı doğrulama gerekir): npmjs.com → Packages → paket →
   Settings → Trusted publishing → GitHub Actions: kuruluş `Perafly`, depo `perafly-cli`, iş akışı dosyası
   `release.yml` (`perafly`) ya da `packages.yml` (`@perafly/site`, `@perafly/admin`), ortam boş. Yeni tanım aşamalı
   yayına kendiliğinden izinlidir; doğrudan `npm publish` iznini açmayın. Komut satırından aynısı npm 11.15 ister
   (Node 24.15'ten eski Node'da npm 12 kurulmaz: `npm install -g npm@11`):
   `npm trust github <paket> --file <dosya> --repo Perafly/perafly-cli --allow-stage-publish`; denetim
   `npm trust list <paket>`. Paket başına bir tanım vardır: değiştirmek için `npm trust revoke --id=<kimlik> <paket>`.
   Yeni tanım iki gün içinde bir yayınla kullanılmazsa düşer: tanımı etiketi atmadan hemen önce yapın.
5. Taslağı gözden geçir: bir ikiliyi indir, `SHA256SUMS` ile doğrula, `--version`'ı dene; sonra el ile yayımla.
6. Homebrew: taslaktaki `perafly.rb`'yi tap deposundaki `Formula/perafly.rb`'ye kopyala ve işle.

- **Sürümleme**: anlamsal. `--json` biçimi, hata `code`'ları, çıkış kodları, ortam değişkenleri ve `perafly.jsonc`
  şeması sözleşmedir; bunları bozan değişiklik ana sürüm ister. Faz 4 bitene dek `0.x`. Değişiklik günlüğü
  `CHANGELOG.md`'dedir ve sözleşme değişikliğini ayrıca yazar (araç önerisi: Changesets).

## 9. Güvenlik

- **Kimlik bilgisi**: önce işletim sisteminin anahtar zinciri, yoksa `0600` izinli düz dosya. Yalnız verildiği API
  adresine gider; profil ya da `--api-url` değişince başka adrese gönderilmez.
- **Belirteç argümanda verilmez**: API anahtarı `PERAFLY_TOKEN` ya da `perafly login --token-stdin`; devir bağlantısı,
  `env set` değeri ve paylaşım parolası stdin'den ya da sorudan okunur. Sır belirteci (`pfa_`, `pfc_`, `pfs_`, `pfk_`,
  `pfw_`, `pfo_`, `pfr_`, `pfl_`, `pfh_`, site oturumu `pfu_`, site kullanıcısının parola belirteci `pfi_`, sitenin
  asistan bağlantısının belirteçleri `pfm_` ve `pfn_`) taşıyan argüman komut çalışmadan reddedilir; yayınlanabilir
  anahtar (`pfp_`) sır değildir.
- **Hiçbir yoldan yüklenmeyen dosyalar**: `.env*`, `.git`, `node_modules`, `*.pem`, `*.key`, `id_rsa`,
  `.perafly/` (state.json dahil); ayrıca kimlik dosyaları (`.npmrc`, `.netrc` …), kimlik klasörleri (`.ssh`, `.aws`),
  Git dosyaları (`.gitignore` …) ve işletim sistemi artıkları (`src/publish/exclude.ts`). Ev klasörü ve dosya sistemi
  kökü yayınlanmaz. CLI bunları bildirime koymaz, sunucu da reddeder (backend §11). Sembolik bağlar atlanır, kök
  dışına çıkan yol izlenmez; `--dry-run` atlananları gösterir.
- **Git kimliği adrese gömülmez**: `git remote` uzak adrese ve git yapılandırmasına belirteç yazmaz; yardımcıyı yalnız
  itme adresinin kökü için kurar ve o adresteki başka yardımcıları sıfırlar (anahtar Git'in başka bir deposunda
  saklanmaz). Yardımcı anahtarı yalnız yapılandırılmış API'nin ana bilgisayarına ve `git.` kardeşine
  (`git.perafly.com`), yalnız Git istediğinde verir. SFTP parolası bir kez gösterilir, diske yazılmaz.
- **Çıktı**: anahtarlar ve imzalı adresler ekrana, `--json`'a ve `PERAFLY_DEBUG` loglarına yazılmaz; OAuth belirteçleri
  (`pfo_`, `pfr_`) ile asistan bağlantısının belirteçleri (`pfm_`, `pfn_`) de karartılır. Site kullanıcısının
  parola belirleme bağlantısı (`setPasswordUrl`, `pfi_`) ve site oturumu (`pfu_`) da öyle: bağlantı yalnız açık
  `--show-link` ile, yalnız insan çıktısında bir kez yazılır; `perafly api` ve yerel MCP sonuçlarında karartılır.
  Hesapsız projenin anahtarı yalnız `.perafly/state.json`'da (izin `0600`) durur. Ajan tavanı, izinler ve onaylar backend §4.3'e göre
  sunucuda uygulanır; CLI yalnız gösterir.
- **Telemetri**: varsayılan kapalıdır; ilk sürümlerde hiç toplanmaz. İleride eklenirse açık rızayla açılır; dosya
  içeriği, yol adı ve belirteç toplanmaz; `PERAFLY_TELEMETRY_DISABLED` ya da `DO_NOT_TRACK` her durumda kapatır.

## 10. Fazlara göre CLI işi

Faz 0–2'de bu repoda kod yazılmaz (Faz 0'da repo git'e alınır); CLI, Faz 2'deki `POST /v1/publish`, işlemler ve
OpenAPI'ye dayanır. Bitti ölçütleri backend §13'ten kısaltılmıştır; 5 ve 7 CLI'a göre daraltılmıştır.

| Faz | CLI işi | Bitti ölçütü |
| --- | --- | --- |
| 3 | §2'deki Faz 3 komutları; hesapsız yayın, sahiplenme; şema | `npx perafly publish ./dist` hesapsız çalışıyor |
| 4 | §2'deki Faz 4 komutları; sunucu onay akışı | Claude Code MCP ile yayınlıyor; riskli iş onay bekliyor |
| 5 | `usage` | Dönem kullanımı ve harcama sınırı görünüyor |
| 6 | `agent` | Tariften önizleme sürümü çıkıyor; onayla canlıya alınıyor |
| 7 | `logs`, `metrics`, `top` (bitti) | Loglar izleniyor; CPU ve RAM backend §6'daki gibi görünüyor |
| 8 | `domains`, `share` (bitti); `perafly.jsonc` `access` ve `publish --access` Faz 11'de (bitti) | Özel proje yalnız yetkiliye açılıyor; alan adı SSL ile canlı |
| 9 | `env`, `data`, `storage`, `sftp`, `perafly.jsonc` `crons` | Koleksiyon şeması dosyadan uygulanıyor; `storage sync` bir klasörü depolamaya eşitliyor; `sftp create` ile açılan hesap bağlanıyor |
| 10 | `git` (durum, ayarlar, uzak adres, kimlik yardımcısı, derlemeler, çatal onayı, depo açma ve yayını depoya yazma: `git create\|sync`, `git set --sync`), `branches`; CI'dan yayın (`PERAFLY_TOKEN` + `perafly publish`, dal algılama) (bitti; elle derleme ucu yok) | Ana dala itiş canlıya, diğer dal önizlemeye gidiyor; `git push perafly HEAD:main` GitHub olmadan yayınlıyor |
| 11 | `api`, `inspect`, `docs`, `doctor`, `publish --access`, `agent --session\|--new\|--detach`, yerel MCP'de `lookupUrl` ve `searchDocs` (bitti); tek dosya ikililer ve kurulum betikleri (§8). Planlanan: `projects transfer`, `publish --build-command` ve diğer `build` bayrakları, `skills status\|remove`, `plugins` | `perafly doctor` kurulumu açıklıyor; `perafly inspect <adres>` projeyi buluyor |
| 12 | `data apply`, `data publish\|unpublish`, `data revisions`, `--draft`, `--publish`, `users`, `roles`, `studio` (§2.10); `schemas/content.json`; `@perafly/site` (`packages/site`); örnek tema (`examples/content-site`); yerel MCP'de içerik araçları (bitti) | Şema dosyası tek komutla uygulanıyor; davet edilen site kullanıcısı Stüdyo'da rolü kadarını düzenliyor; `perafly studio --local` yerel siteyi görsel düzenlemede açıyor |
| 13 | `@perafly/admin` (`packages/admin`): yönetim paneli ve sayfa düzenleyicisi, `withPeraflyAdmin`, `perafly-admin init\|routes\|doctor`, paketleme ve eşitleme betikleri, başlangıç bağdaştırıcıları, boş sitede kurulum kanıtı ve örnek temanın pakete geçmesi (bitti; örnek yalnız panel ve İngilizcedir, `@perafly/admin` ile `@perafly/site`'ı npm'den kurar) | Boş bir Next.js sitesi `npx @perafly/admin init` ile panele kavuşuyor |
| 14 | `store` ve `extensions` (§2.11); site şablonları: `init --template shop\|content`, `templates` (§2.12), `examples/shop-site`; yerel MCP'de mağaza araçları; `@perafly/site` 0.3.0 ve `@perafly/admin` 0.4.0 (bitti; `perafly` 0.11.0 ile npm'de, 23 Aralık 2026) | Hazır mağaza şablondan kuruluyor, ürün ekleniyor, sipariş alınıyor ve kargolanıyor |

## 11. Geliştirme düzeni

Backend §10 burada da geçerlidir: lider ve alt ajan iş bölümü, önce sözleşme (uç OpenAPI'ye girmeden komutu yazılmaz),
özellik sırasında CLI'ın web ve mobilden sonra gelmesi, tip denetimi ve testler temiz olmadan işin bitmiş sayılmaması.
Güvenlik sınırı olan kod (`src/auth/`, `src/publish/` dışlama kuralları, `src/mcp/` dosya erişimi) alt ajana verilmez.

## Açık sorular

1. **Açık kaynak ve lisans**: CLI açık kaynak mı olacak, lisansı ne (backend §14 karar 12)? Eklentiler ve beceri aynı
   repoda mı kalır, ayrı bir `plugins` reposuna mı çıkar?
2. **`access` kapsamı**: `perafly.jsonc`'de yalnız `private` / `public` mi kalır, Faz 8'de yol bazlı kurallara
   (ör. yalnız `/docs/**` herkese açık) genişler mi?
3. **`perafly agent` oturumunu durdurma**: Ctrl-C yalnız izlemeyi bırakır; çalışan oturumu terminalden kesmek için
   ayrı bir komut gerekli mi, panel yeterli mi?
4. **Yerel derleme seçeneği**: CLI derleme çalıştırmaz (karar). Hesapsız kullanıcı için `perafly publish --build`
   benzeri bir kolaylık ileride istenir mi?

Bu README'nin ilk taslağındaki diğer sorular backend README'de karara bağlandı: giriş profilleri ve onay kapsamı
(§4.3), köprünün kimliği, yürütme sürdürme, devir, sürüm silme ve takım kullanımı uçları, derleme logunun fazı, hız ve
plan sınırı kodları (§9), yapılandırma dosyasının kimlik taşımaması ve şemanın tek kopyası (§3).

## Şirket bilgileri (yasal)

```
AKSUNGUR SOFTWARE LLC
FEI/EIN Number: 30-1281565
7901 4TH ST N, STE 300
ST. PETERSBURG, FL 33702, USA
Telefon: +90 850 305 17 32
E-posta: info@perafly.com
```

Aksion hariç tüm Aksungur ürünleri AKSUNGUR SOFTWARE LLC (ABD) adına işletilir (26 Kasım 2026).

Kodda nerede: CLI şirket künyesi taşımaz. Künye `perafly-frontend/components/site/company.ts` ve `perafly-backend/app/src/company.ts`'tedir.
