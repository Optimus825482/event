# Eventflow OMS (Sahip İzleme Paneli) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merit Royal sahibinin iPhone'dan ve masaüstünden kullandığı, etkinlik bazlı, salt-okunur "Eventflow OMS" izleme panelini mevcut `web/` uygulamasının içinde `/oms` altında kurmak.

**Architecture:** Yeni `owner` rolü `can()` içinde yalnızca `view` fiilini alır; böylece mevcut okuma fonksiyonları olduğu gibi çalışır, yazma servisleri kendiliğinden reddeder. `features/monitor` tek okuma modeli `getEventMonitor` üretir (rakamlar mevcut fonksiyonlardan gelir); sayfalar veriyi istemcide `/api/oms/*` üzerinden çeker, canlılık mevcut etkinlik SSE akışını yalnızca "yeniden çek" sinyali olarak kullanır. Rapor, arşiv anlık görüntüsünden (genişletilmiş `ArchiveDetails`) üretilir ve `@react-pdf/renderer` ile PDF olur.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, drizzle-orm + PostgreSQL, better-auth, TanStack Query, react-three-fiber, @react-pdf/renderer, recharts (yeni), vitest (+ jsdom, Testing Library), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-eventflow-oms-sahip-paneli-design.md`

## Global Constraints

- Panel adı "Eventflow OMS" (Operation Monitoring System). Kodda ad yalnızca `web/src/features/monitor/constants.ts` içindeki `PANEL_NAME` (ve `PANEL_FULL_NAME`) sabitinden okunur; başka yerde ad yazılmaz.
- Rotalar `/oms/*` (sayfalar, `web/src/app/(oms)/oms/…`) ve `/api/oms/*` (`web/src/app/api/oms/…`). Özellik klasörü `web/src/features/monitor`.
- Panel salt-okunurdur: OMS kodu (`features/monitor`, `app/(oms)`, `app/api/oms`) hiçbir yazma servisini, server action'ı, `publish`'i ya da `.insert(`/`.update(`/`.delete(` çağrısını kullanmaz (Task 2'deki lint testi bunu zorlar).
- Saat dilimi `Asia/Famagusta` (`APP_TIME_ZONE`, `web/src/lib/time-zone.ts`). `Europe/Istanbul` asla yazılmaz.
- Para bigint kuruş + string: aritmetik `features/archive/money.ts` (`toCents`, `fromCents`, `addMoney`, `subMoney`) ile, gösterim `features/archive/format.ts` `formatMoney` / `formatRate` ile. Grafik geometrisi dışında `Number`/`parseFloat` ile para hesabı yapılmaz.
- Arayüz metinleri Türkçe; commit mesajları İngilizce conventional commits.
- Butonlar dolu renkli yüzeydir (`components/ui/button.tsx` varyantları); zeminle aynı renkte ya da çıplak ikon buton yok; emoji yok. Mevcut tasarım sistemi (`components/ui`, `components/layout`, `app/globals.css` token'ları) korunur; tek ekleme altın vurgu token'ı (Task 3).
- Tek yeni bağımlılık `recharts` (kullanıcı onayladı, Task 15). Başka bağımlılık eklenmez.
- Arayüz görevlerinde (Task 3, 4, 11, 13, 14, 15, 17) uygulayıcı işe başlamadan şu skill'leri yükler ve uygular: `emil-design-eng` (her zaman); ilgili olanlar `mobile-native`, `animate`, `animation-performance`, `break-ui`. Görev raporunda hangilerini kullandığını ve hangi görsel kontrolleri yaptığını yazar; yüklenemeyen skill'i açıkça belirtir.
- iPhone kuralları (tasarım §10, birebir): kabuk `min-height: 100svh`; üst ve alt çubuklarda `env(safe-area-inset-top|bottom)` boşlukları; tüm form alanları 16 px; dokunma hedefleri en az 44 px; `:hover` stilleri yalnızca `@media (hover: hover)` içinde; dokunma vurgusu kapalı (`-webkit-tap-highlight-color: transparent`); yatay taşma yok. 3B: yalnızca butona basınca yüklenir, `dpr` en fazla 2, antialias kapalı, `frameloop="demand"`, gölgeler kapalı, `webglcontextlost` olayında 2B krokiye dönülür ve kısa not gösterilir; WebGL kullanılır, WebGPU'ya geçilmez. `prefers-reduced-motion` desteklenir.
- Test: her görev yalnızca kendi hedefli testlerini koşar; tam paket yalnızca Task 18'de. Veritabanına dokunan testler paralel koşturulmaz (vitest `fileParallelism: false` zaten; `--pool`/`-n` gibi paralellik bayrağı eklenmez). Yerel veritabanını yedekten geri yükleme ya da toplu silme (`truncateAll`, `TRUNCATE`, koşulsuz `DELETE`) yeni testlerde yasak: yeni DB testleri ya `tests/db/isolation.ts` `inRollback` içinde çalışır (hiç satır kalmaz) ya da yalnızca kendi oluşturduğu satırları kimliğiyle siler (`tests/helpers/cleanup.ts`, Task 1). Mevcut test dosyalarının ve e2e `global-setup.ts`'in davranışı değiştirilmez.
- DB testleri yerel Postgres ister (`npm run db:start` geliştiricinin ortamında açık olmalı); test veritabanı vitest `globalSetup` ile göç eder. Uygulayıcı geliştirme veritabanına `db:migrate` çalıştırmaz; yalnızca `npm run db:generate -- --name <ad>` ile migrasyon dosyası üretir.
- Migrasyon kuralı (`web/drizzle/README.md` Kural 2): `ALTER TYPE … ADD VALUE 'owner'` eklenen değeri hiçbir SQL migrasyonunda kullanmaz.
- Canlı sistem boş başlar: geri doldurma / veri taşıma yazılmaz. Alanı olmayan eski arşivlerde ilgili bölüm "Kayıt yok" gösterilir.
- Demo etkinlikler (`events.isDemo = true`) OMS listesinde, rakamlarında ve API'lerinde görünmez (404).
- OMS sayfalarının HTML'i finansal veri taşımaz: veriler istemcide `/api/oms/*`'den çekilir (service worker yalnızca kabuğu önbelleğe alır, Task 3).
- `EventMonitor` ve tüm `/api/oms/*` yanıtları JSON-güvenlidir: `Date`, `Map`, `bigint` yok; zamanlar ISO dizge.
- Komutlar `web/` klasöründe çalışır. Tek test: `npx vitest run <dosya>`. E2E: `npx playwright test <spec> --project=chromium --project=oms-iphone` (yapılandırma iki web sunucusu başlatır; ilk koşu uzun sürer). Lint: `npm run lint`. Tip: `npm run typecheck`.

## Review Focus

1. **Boş etkinlik** (masa, satış, finans kalemi, personel yok): tüm sayılar 0, oranlar "—", grafikler "Henüz veri yok", dikkat şeridi "Her şey yolunda"; hiçbir bölme sıfıra bölmez. → Task 5 (`sellableSeats: 0`), Task 6 (`baseInput` boş), Task 8 (boş etkinlik snapshot'ı) testleri.
2. **iPhone arka plandan dönüş / uyku:** sekme saatlerce gizli kaldıktan sonra görünür olunca gösterge "Canlı" değil "Yeniden bağlanıyor" der, snapshot hemen yeniden çekilir. → Task 10 `resume` testi.
3. **Oturum süresi dolması:** `/api/oms/*` 401 dönünce istemci `/login?next=<mevcut yol>`'a gider, sonsuz yeniden deneme yapmaz. → Task 4 `fetchOmsJson` testi, Task 10 sağlayıcı testi.
4. **Gün sınırı ve saat dilimi:** UTC 22:30'da ödenen sipariş Asia/Famagusta'da ertesi güne sayılır; satış eğrisi ve kapı akışı aynı dilimi kullanır. → Task 7 `readDailySales` testi, Task 5 `openedAt` testi.
5. **Geçersiz / demo / iptal edilmiş etkinlik:** `/oms/e/<bozuk-uuid>` 404, demo etkinlik snapshot'ı 404, iptal edilmiş etkinlik listede ayrı grupta ve dikkat kuralı üretmez. → Task 6 (`cancelled` → `[]`), Task 8 (demo/uuid) testleri.

---

## Dosya Haritası

```
web/src/features/monitor/
  constants.ts        PANEL_NAME, OMS_TABS, omsHref                       (T2)
  access.ts           canMonitor, requireMonitorActor, monitorActorFromRequest… (T2)
  components/oms-shell.tsx, oms-top-bar.tsx, oms-tab-bar.tsx, oms-rail.tsx (T3)
  icon-art.tsx        OMS ikon çizimi (ImageResponse)                      (T3)
  event-list.ts       listMonitorEvents                                     (T4)
  keys.ts, client-fetch.ts, format.ts                                       (T4, T10)
  components/event-list-view.tsx, event-card.tsx                            (T4)
  sales-curve.ts, gate-flow.ts, no-show.ts, readiness.ts  (saf)             (T5)
  attention.ts        ATTENTION_THRESHOLDS, evaluateAttention (saf)         (T6)
  queries.ts          yeni okumalar                                         (T7, T13)
  snapshot.ts         getEventMonitor                                       (T8, T13)
  live-controller.ts, use-monitor-live.ts                                   (T10)
  components/live-indicator.tsx, monitor-event-provider.tsx                 (T10)
  summary.ts, components/summary-view.tsx, attention-strip.tsx, stage-line.tsx, oms-event-chrome.tsx (T11)
  stage-timeline.ts, components/stages-view.tsx                             (T13)
  salon-colors.ts, components/salon-view.tsx, table-sheet.tsx               (T14)
  finance-charts.ts, components/finance-view.tsx, components/charts/*       (T15)
  report.ts                                                                 (T16)
  report-pdf.tsx, components/report-view.tsx, share-report-button.tsx      (T17)
web/src/app/(oms)/oms/layout.tsx, page.tsx, manifest.webmanifest/route.ts, icons/[name]/route.tsx
web/src/app/(oms)/oms/e/[eventId]/layout.tsx, page.tsx, salon/, finans/, asamalar/, rapor/
web/src/app/api/oms/events/route.ts, [eventId]/snapshot/route.ts, [eventId]/report/route.ts, [eventId]/report.pdf/route.ts
web/src/features/events/status-history.ts                                   (T12)
```

---

## Faz 1 — Temel (rol, sınır, kabuk, manifest, Etkinlikler)

Paralellik: Task 1 → 2 → 3 → 4 sıralıdır (her biri öncekinin adlarını kullanır).

### Task 1: `owner` rolü, `can()` dalı, migrasyon ve kullanıcı formu

**Files:**
- Modify: `web/src/features/auth/roles.ts` (ROLES)
- Modify: `web/src/features/auth/policy.ts:91-99` (`can`)
- Generate: `web/drizzle/0046_oms_owner_role.sql` + `web/drizzle/meta/*` (`user_role` enum'u `ROLES`'tan türer: `web/src/db/schema/auth.ts:20`)
- Modify: `web/src/components/layout/role-labels.ts` (`OWNER_LABEL`, `actorLabel`)
- Modify: `web/src/features/users/access-rules.ts` (`ACCESS_MESSAGES`, `checkAccess`, `effectivePermissions`)
- Modify: `web/src/features/users/form-model.ts` (`ROLE_CHOICES`, `accessSummary`)
- Modify: `web/src/features/users/service.ts:243-261` (`role === "admin"` dalları → `role !== "user"`)
- Modify: `web/src/features/users/components/effective-permissions.tsx:23-30`
- Modify: `web/tests/helpers/actors.ts` (`ownerActor`)
- Create: `web/tests/helpers/cleanup.ts`
- Test: `web/tests/features/auth/owner-policy.test.ts`, `web/tests/features/users/owner-access.test.ts`

**Interfaces:**
- Consumes: `can(actor: PolicyActor, module: Module, verb: Verb, resource?: PolicyResource): boolean`, `MODULES`, `VERBS` (`features/auth/policy.ts`); `checkAccess(role, memberships, permissions): string | null`, `effectivePermissions(role, memberships, permissions): EffectiveRow[]` (`features/users/access-rules.ts`).
- Produces:
  - `ROLES = ["admin", "user", "owner"] as const` → `Role` artık `"owner"` içerir.
  - `can()`: `actor.role === "owner"` ise `verb === "view" && module !== "users" && module !== "settings"`; aksi halde mevcut davranış.
  - `OWNER_LABEL = "Sahip (OMS)"` (`components/layout/role-labels.ts`); `actorLabel(owner) === OWNER_LABEL`.
  - `ACCESS_MESSAGES.ownerNoAccess = "Sahip hesabına departman ya da izin atanmaz"`.
  - `ROLE_CHOICES` üçüncü öğe `{ value: "owner", label: OWNER_LABEL }`; `accessSummary("owner", []) === OWNER_LABEL`; `usesDepartments("owner") === false` (değişmez).
  - `ownerActor(o?: Partial<Actor>): Actor` (`tests/helpers/actors.ts`, `build("owner", [], [], o)`).
  - `deleteEventsById(ids: readonly string[]): Promise<void>` ve `deleteUsersById(ids: readonly string[]): Promise<void>` (`tests/helpers/cleanup.ts`): yalnızca verilen kimlikleri, yabancı anahtar sırasıyla siler — `event_archives`, `notifications` (eventId), `check_in_events`/`tickets`/`orders`/`reservations` (eventId) → `events`; kullanıcılar en son. Hiçbir koşulsuz silme yok.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/features/auth/owner-policy.test.ts
import { describe, expect, it } from "vitest";
import { can, MODULES, VERBS } from "@/features/auth/policy";
import { ROLES } from "@/features/auth/roles";
import { actorLabel } from "@/components/layout/role-labels";
import { ownerActor } from "../../helpers/actors";

const owner = ownerActor();
const viewable = MODULES.filter((m) => m !== "users" && m !== "settings");

describe("owner rolü", () => {
  it("ROLES owner içerir", () => expect(ROLES).toContain("owner"));
  it.each(viewable)("%s modülünü görüntüler", (m) => expect(can(owner, m, "view")).toBe(true));
  it.each(MODULES.flatMap((m) => VERBS.filter((v) => v !== "view").map((v) => [m, v] as const)))(
    "%s:%s reddedilir", (m, v) => expect(can(owner, m, v)).toBe(false));
  it.each(["users", "settings"] as const)("%s görüntülenemez", (m) => expect(can(owner, m, "view")).toBe(false));
  it("etiket", () => expect(actorLabel(owner)).toBe("Sahip (OMS)"));
});
```

```ts
// tests/features/users/owner-access.test.ts
it("owner üyeliksiz ve satırsız geçerli", () => expect(checkAccess("owner", [], [])).toBeNull());
it("owner'a departman verilemez", () =>
  expect(checkAccess("owner", [{ department: "fnb", level: "manager" }], [])).toBe(ACCESS_MESSAGES.ownerNoAccess));
it("owner etkin yetkileri yalnızca görüntüleme", () => {
  const rows = effectivePermissions("owner", [], []);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((r) => r.canView && !r.canCreate && !r.canEdit && !r.canDelete)).toBe(true);
});
it("rol seçenekleri", () => expect(ROLE_CHOICES).toContainEqual({ value: "owner", label: "Sahip (OMS)" }));
it("özet", () => expect(accessSummary("owner", [])).toBe("Sahip (OMS)"));
it("user → owner güncellemesi üyelikleri temizler", async () => {
  // `tests/features/users/users.test.ts`'teki createUser/updateUser çağrı biçimiyle; oluşturulan kullanıcı
  // afterEach'te deleteUsersById([...]) ile silinir.
  // beklenen: updateUser(..., { role: "owner" }) sonrası özet role === "owner", memberships === []
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/features/auth/owner-policy.test.ts tests/features/users/owner-access.test.ts`
Expected: FAIL (`ownerActor` / `ownerNoAccess` tanımsız, `ROLES` owner içermiyor).

- [ ] **Step 3: Implement**

`ROLES`'a `"owner"` ekle; `can()` başına owner dalını yaz (`departmentAllows`'a hiç girmez). `checkAccess`: owner, admin gibi üyelik/satır kabul etmez ama kendi mesajıyla. `effectivePermissions("owner", …)`: `PERMISSION_MODULES` her modül için yalnızca `canView: true` (users/settings listede varsa hariç). `service.ts` güncellemede `role === "admin"` olan iki dal `role !== "user"` olur (owner'a geçişte üyelik/izin satırları temizlenir); `demoting` mantığı değişmez. `effective-permissions.tsx` owner için `OWNER_LABEL · yalnızca görüntüleme` yazar.

- [ ] **Step 4: Generate the migration**

Run: `npm run db:generate -- --name oms_owner_role`
Expected: yeni dosya yalnızca `ALTER TYPE "public"."user_role" ADD VALUE 'owner';` içerir.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/features/auth/owner-policy.test.ts tests/features/users/owner-access.test.ts tests/features/auth/policy.test.ts tests/features/users/access-rules.test.ts tests/features/users/form-model.test.ts tests/scripts/migration-journal.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add web/src/features/auth web/src/components/layout/role-labels.ts web/src/features/users web/drizzle web/tests
git commit -m "feat(auth): add read-only owner role for the monitoring panel"
```

---

### Task 2: OMS erişim sınırı ve salt-okunur kuralı

**Files:**
- Create: `web/src/features/monitor/constants.ts`, `web/src/features/monitor/access.ts`
- Modify: `web/src/app/(app)/layout.tsx` (owner → `/oms`)
- Modify: `web/src/app/api/check-in/route.ts`, `web/src/app/api/reports/organization/[eventId]/pdf/route.ts`, `web/src/app/api/site-analytics/live/route.ts` (owner → 403)
- Test: `web/tests/features/monitor/access.test.ts`, `web/tests/features/monitor/stream-access.test.ts`, `web/tests/lint/monitor-read-only.test.ts`

**Interfaces:**
- Consumes: `Role`, `ownerActor` (Task 1); `requirePolicyActor()` (`features/auth/permissions.ts`), `getActorFromHeaders(headers): Promise<Actor | null>` (`features/auth/session.ts`), `authorizeStream(headers, eventId): Promise<StreamAccess>` (`features/realtime/access.ts`, değişmez).
- Produces (`features/monitor/constants.ts`):
  ```ts
  export const PANEL_NAME = "Eventflow OMS";
  export const PANEL_FULL_NAME = "Eventflow OMS (Operation Monitoring System)";
  export const OMS_BASE_PATH = "/oms";
  export const OMS_API_PATH = "/api/oms";
  export const OMS_THEME_COLOR = "#0f172a";
  export const OMS_TABS = [
    { key: "ozet", label: "Özet", segment: "" },
    { key: "salon", label: "Salon", segment: "salon" },
    { key: "finans", label: "Finans", segment: "finans" },
    { key: "asamalar", label: "Aşamalar", segment: "asamalar" },
    { key: "rapor", label: "Rapor", segment: "rapor" },
  ] as const;
  export type OmsTab = (typeof OMS_TABS)[number]["key"];
  export function omsHref(eventId: string, tab: OmsTab): string; // "ozet" → /oms/e/<id>, diğerleri /oms/e/<id>/<segment>
  ```
- Produces (`features/monitor/access.ts`):
  ```ts
  export function canMonitor(actor: { role: Role }): boolean;      // owner | admin
  export function isMonitorOnly(actor: { role: Role }): boolean;   // owner
  export function operationRedirect(actor: { role: Role }): string | null; // owner → "/oms", diğerleri null
  export async function requireMonitorActor(): Promise<Actor>;     // oturum yok → redirect("/login?next=/oms"); canMonitor değil → notFound()
  export async function monitorActorFromRequest(request: Request): Promise<Actor | Response>; // 401 {message:"Oturum gerekli"}, 403 {message:"Bu işlem için yetkiniz yok"}; Cache-Control: no-store
  export function rejectMonitorOnly(actor: { role: Role }): Response | null; // owner → 403 JSON, diğerleri null
  ```

- [ ] **Step 1: Write the failing tests**

```ts
// tests/features/monitor/access.test.ts
it("owner operasyon kabuğundan /oms'e yönlenir", () => expect(operationRedirect(ownerActor())).toBe("/oms"));
it.each([adminActor(), managerActor("fnb")])("diğerleri yönlenmez", (a) => expect(operationRedirect(a)).toBeNull());
it("canMonitor", () => {
  expect(canMonitor(ownerActor())).toBe(true);
  expect(canMonitor(adminActor())).toBe(true);
  expect(canMonitor(managerActor("entertainment"))).toBe(false);
});
it("rejectMonitorOnly", () => {
  expect(rejectMonitorOnly(ownerActor())?.status).toBe(403);
  expect(rejectMonitorOnly(adminActor())).toBeNull();
});
it("omsHref", () => {
  expect(omsHref("e1", "ozet")).toBe("/oms/e/e1");
  expect(omsHref("e1", "finans")).toBe("/oms/e/e1/finans");
});
// monitorActorFromRequest: vi.mock("@/features/auth/session") → getActorFromHeaders
//   null → status 401; managerActor → 403; ownerActor → aynı aktör nesnesi döner.
```

```ts
// tests/features/monitor/stream-access.test.ts
// vi.mock("@/features/auth/session", getActorFromHeaders → ownerActor()) ve
// vi.mock("@/features/events/service", getEventOrThrow → {}) ile:
it("owner etkinlik akışına bağlanabilir", async () => {
  const res = await authorizeStream(new Headers(), "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f");
  expect(res.ok).toBe(true);
});
```

```ts
// tests/lint/monitor-read-only.test.ts — actions-use-define-action.test.ts'teki walk() kalıbıyla
// src/features/monitor, src/app/(oms), src/app/api/oms altındaki .ts/.tsx dosyalarında (testler hariç):
const FORBIDDEN = [
  /["']use server["']/,
  /from\s+["'][^"']*\/(actions|action-defs|[\w-]+-actions)["']/,
  /from\s+["']@\/features\/realtime\/publish["']/,
  /\.(insert|update|delete)\(/,
];
it("OMS kodu yazma yapmaz", () => expect(violations()).toEqual([]));
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/features/monitor/access.test.ts tests/features/monitor/stream-access.test.ts tests/lint/monitor-read-only.test.ts`
Expected: FAIL (modüller yok). `stream-access` zaten geçebilir (owner `can()` dalıyla geçer) — bu beklenen; test regresyon kilididir.

- [ ] **Step 3: Implement**

`access.ts` ve `constants.ts`'i yaz. `(app)/layout.tsx`: `currentActorOrLogin()` sonrası `const target = operationRedirect(actor); if (target) redirect(target);` (redirect try bloğu dışında). Üç operasyon API rotasında aktör çözüldükten hemen sonra `const blocked = rejectMonitorOnly(actor); if (blocked) return blocked;`. `src/proxy.ts` değişmez (veritabanına bakmaz).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/features/monitor tests/lint/monitor-read-only.test.ts tests/features/auth/route-guards.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/features/monitor web/src/app/(app)/layout.tsx web/src/app/api web/tests
git commit -m "feat(monitor): confine the owner role to the OMS panel"
```

---

### Task 3: OMS kabuğu, manifest, ikonlar, service worker, altın token, iPhone projesi

**Files:**
- Create: `web/src/app/(oms)/oms/layout.tsx`, `web/src/app/(oms)/oms/page.tsx` (geçici: başlık + "Etkinlikler yükleniyor" boş durumu; Task 4 değiştirir)
- Create: `web/src/app/(oms)/oms/manifest.webmanifest/route.ts`, `web/src/app/(oms)/oms/icons/[name]/route.tsx`, `web/src/features/monitor/icon-art.tsx`
- Create: `web/src/features/monitor/components/oms-shell.tsx`, `oms-top-bar.tsx`, `oms-tab-bar.tsx`, `oms-rail.tsx`
- Modify: `web/public/sw-routing.js` (OMS kabuğu + statik)
- Modify: `web/src/features/check-in/offline/sw-register.tsx` (`ServiceWorkerRegistrar` `warmPaths` prop'u)
- Modify: `web/src/app/globals.css` (`.dark` içinde `--gold`, `--gold-strong`, `--gold-foreground`; `@theme inline` içinde `--color-gold*`)
- Modify: `web/src/features/auth/nav.ts` (admin grubuna `{ href: "/oms", label: PANEL_NAME, module: "users", group: "admin", icon: "activity" }`)
- Modify: `web/playwright.config.ts` (proje `oms-iphone`)
- Create: `web/e2e/support/oms.ts`, `web/e2e/oms-shell.spec.ts`
- Test: `web/tests/components/monitor/oms-tab-bar.test.tsx`, `web/tests/features/monitor/manifest.test.ts`, `web/tests/features/monitor/sw-routing-oms.test.ts`

**Interfaces:**
- Consumes: `PANEL_NAME`, `PANEL_FULL_NAME`, `OMS_THEME_COLOR`, `OMS_TABS`, `OmsTab`, `omsHref`, `requireMonitorActor` (Task 2); `QueryProvider` (`components/providers/query-provider.tsx`); `ServiceWorkerRegistrar` (`features/check-in/offline/sw-register.tsx`); `useSignOut()` (`components/layout/use-sign-out.ts`).
- Produces:
  - `ServiceWorkerRegistrar({ warmPaths }: { warmPaths?: readonly string[] })` — varsayılan `["/check-in"]` (mevcut çağıranlar değişmez).
  - `OmsShell({ topBar, tabBar, rail, children }: { topBar: ReactNode; tabBar?: ReactNode; rail?: ReactNode; children: ReactNode })` — `min-h-svh`, telefonda alt çubuk için `pb-[calc(4rem+env(safe-area-inset-bottom))]`, masaüstünde (`lg:`) solda dar ray + 12 kolon ızgara.
  - `OmsTopBar({ title, subtitle, backHref, status }: { title: string; subtitle?: string; backHref: string | null; status?: ReactNode })` — `pt-[env(safe-area-inset-top)]`; geri butonu dolu yüzeyli `Button variant="subtle"` + metin "Geri"; sağda çıkış butonu "Çıkış" (`useSignOut`).
  - `OmsTabBar({ eventId, active }: { eventId: string; active: OmsTab })` — `nav aria-label="Etkinlik sekmeleri"`, `lg:hidden`, her bağlantı `min-h-11`, etkin olan `aria-current="page"`.
  - `OmsRail({ eventId, active }: { eventId: string | null; active: OmsTab | null })` — `hidden lg:flex`, aynı sekmeler + "Etkinlikler" bağlantısı.
  - Manifest JSON (`/oms/manifest.webmanifest`, `Content-Type: application/manifest+json`): `{ id: "/oms", name: PANEL_FULL_NAME, short_name: PANEL_NAME, lang: "tr", start_url: "/oms", scope: "/oms", display: "standalone", orientation: "portrait", background_color: OMS_THEME_COLOR, theme_color: OMS_THEME_COLOR, icons: [192, 512, maskable-512] }` → ikon yolları `/oms/icons/icon-192.png`, `/oms/icons/icon-512.png`, `/oms/icons/icon-maskable-512.png`.
  - İkon rotası `GET /oms/icons/[name]`: `OMS_ICON_SIZES = { "apple-touch-icon.png": 180, "icon-192.png": 192, "icon-512.png": 512, "icon-maskable-512.png": 512 }`; başka ad → 404. `next/og` `ImageResponse` ile `OmsIconArt({ size, maskable })` çizer (koyu zemin, altın "OMS" monogramı; yeni dosya/bağımlılık yok). `Cache-Control: public, max-age=86400`.
  - OMS layout metadata: `title: { default: PANEL_NAME, template: "%s | " + PANEL_NAME }`, `manifest: "/oms/manifest.webmanifest"`, `appleWebApp: { capable: true, title: PANEL_NAME, statusBarStyle: "black-translucent" }`, `icons: { apple: "/oms/icons/apple-touch-icon.png" }`; `viewport.themeColor = OMS_THEME_COLOR`. Layout: `await requireMonitorActor()` → `<QueryProvider><ServiceWorkerRegistrar warmPaths={["/oms"]} />{children}</QueryProvider>`.
  - `sw-routing.js`: `OMS_SHELL = ^/oms(/e/<UUID>(/(salon|finans|asamalar|rapor))?)?/?$` gezinmeleri `"network-first-shell"`; `isWarmable` bunları kabul eder; `"/oms/manifest.webmanifest"` `STATIC_FILES`'a, `"/oms/icons/"` `STATIC_PREFIXES`'e eklenir. `/api/oms/*` zaten `bypass`.
  - Playwright: `{ name: "oms-iphone", testMatch: "**/oms-*.spec.ts", use: { ...devices["iPhone 13"], browserName: "chromium" } }` (mevcut `chromium` projesi aynı spec'leri masaüstünde koşar).
  - `e2e/support/oms.ts`: `createOwner(admin: Page, username: string, password: string): Promise<void>` (admin arayüzünden, Rol = "Sahip (OMS)"), `openOwner(browser: Browser, username: string, password: string): Promise<Page>` (`signIn` ile), `expectNoHorizontalOverflow(page: Page): Promise<void>` (`document.documentElement.scrollWidth <= innerWidth`). Kullanıcı adları proje adıyla sonlanır (`oms-sahip-${testInfo.project.name}`): iki proje aynı spec'i koşar.

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `break-ui` (ve geçiş varsa `animate`).

- [ ] **Step 1: Write the failing tests**

```tsx
// tests/components/monitor/oms-tab-bar.test.tsx  (// @vitest-environment jsdom; next/link olduğu gibi)
it("beş sekme, doğru adresler, etkin sekme işaretli, 44 px hedef", () => {
  render(<OmsTabBar eventId="e1" active="finans" />);
  const links = within(screen.getByRole("navigation", { name: "Etkinlik sekmeleri" })).getAllByRole("link");
  expect(links.map((l) => l.textContent)).toEqual(["Özet", "Salon", "Finans", "Aşamalar", "Rapor"]);
  expect(links.map((l) => l.getAttribute("href"))).toEqual([
    "/oms/e/e1", "/oms/e/e1/salon", "/oms/e/e1/finans", "/oms/e/e1/asamalar", "/oms/e/e1/rapor"]);
  expect(links[2]).toHaveAttribute("aria-current", "page");
  expect(links.every((l) => l.className.includes("min-h-11"))).toBe(true);
});
```

```ts
// tests/features/monitor/manifest.test.ts
it("OMS manifesti", async () => {
  const res = await GET();
  expect(res.headers.get("content-type")).toContain("application/manifest+json");
  const m = await res.json();
  expect(m).toMatchObject({ id: "/oms", start_url: "/oms", scope: "/oms", display: "standalone", short_name: "Eventflow OMS" });
  expect(m.icons.map((i: { src: string }) => i.src)).toContain("/oms/icons/icon-192.png");
});
it("bilinmeyen ikon 404", async () => {
  const res = await iconGET(new Request("http://x/oms/icons/x.png"), { params: Promise.resolve({ name: "x.png" }) });
  expect(res.status).toBe(404);
});
```

```ts
// tests/features/monitor/sw-routing-oms.test.ts — sw-routing.test.ts'teki vm yükleyicisiyle
it.each(["/oms", "/oms/e/6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f", "/oms/e/6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f/finans"])(
  "%s kabuktur", (p) => expect(decide({ url: `https://h${p}`, mode: "navigate" })).toBe("network-first-shell"));
it("OMS API'si önbelleğe alınmaz", () =>
  expect(decide({ url: "https://h/api/oms/events/x/snapshot" })).toBe("bypass"));
it.each(["/oms/manifest.webmanifest", "/oms/icons/icon-192.png"])("%s statiktir", (p) =>
  expect(decide({ url: `https://h${p}` })).toBe("cache-first"));
it("bozuk sekme kabuk değildir", () =>
  expect(decide({ url: "https://h/oms/e/6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f/x", mode: "navigate" })).toBe("bypass"));
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/components/monitor/oms-tab-bar.test.tsx tests/features/monitor/manifest.test.ts tests/features/monitor/sw-routing-oms.test.ts tests/features/check-in-offline/sw-routing.test.ts`
Expected: yeni testler FAIL; mevcut `sw-routing.test.ts` PASS kalır.

- [ ] **Step 3: Implement** — yukarıdaki imzalarla. `globals.css`'e `--gold: #d4af37; --gold-strong: #f0d068; --gold-foreground: #11131a;` (yalnızca `.dark`; panel koyu temadır). Kabuk kökünde `[-webkit-tap-highlight-color:transparent]` ve `overflow-x-clip`.

- [ ] **Step 4: Run tests to verify they pass** — Step 2 komutu, Expected: PASS.

- [ ] **Step 5: E2E (iPhone + masaüstü)**

```ts
// e2e/oms-shell.spec.ts (admin oturumuyla)
test("OMS kabuğu kendi manifestini ve adını gösterir", async ({ page }) => {
  await page.goto("/oms");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/oms/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", /\/oms\/icons\/apple-touch-icon\.png/);
  await expect(page.getByText("Eventflow OMS").first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Ana menü" })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});
```
Run: `npx playwright test e2e/oms-shell.spec.ts --project=chromium --project=oms-iphone` → Expected: PASS (2 test).
Görsel kontrol: iPhone ve masaüstü ekran görüntüsü al (`page.screenshot`), safe-area boşluklarını ve 44 px hedefleri gözle doğrula; raporda yaz.

- [ ] **Step 6: Commit**

```bash
git add web/src/app/(oms) web/src/features/monitor web/src/features/check-in/offline/sw-register.tsx web/public/sw-routing.js web/src/app/globals.css web/src/features/auth/nav.ts web/playwright.config.ts web/e2e web/tests
git commit -m "feat(monitor): add the OMS shell, manifest, icons and offline shell routing"
```

---

### Task 4: Etkinlikler ekranı (liste okuması, API, sayfa)

**Files:**
- Create: `web/src/features/monitor/event-list.ts`, `keys.ts`, `client-fetch.ts`, `format.ts`
- Create: `web/src/app/api/oms/events/route.ts`
- Modify: `web/src/app/(oms)/oms/page.tsx`
- Create: `web/src/features/monitor/components/event-list-view.tsx`, `event-card.tsx`
- Test: `web/tests/features/monitor/event-list.test.ts`, `web/tests/features/monitor/client-fetch.test.ts`, `web/tests/features/monitor/format.test.ts`, `web/e2e/oms-events.spec.ts`

**Interfaces:**
- Consumes: `monitorActorFromRequest` (Task 2); `OmsShell`, `OmsTopBar`, `createOwner`, `openOwner` (Task 3); `authorize`; `readFinanceCore(tx, eventId): Promise<FinanceCore>` (`features/finance/core.ts`, `revenue.estimatedNet`, `summary.currency`); `eventArchives`, `toArchiveSummary(row)` (`features/archive/read.ts`, `netActual`); `toCents`, `formatMoney`, `formatRate`, `currencySymbol` (`lib/money-format.ts`).
- Produces:
  ```ts
  // event-list.ts
  export type MonitorEventGroup = "live" | "upcoming" | "completed" | "cancelled";
  export type MonitorEventCard = {
    id: string; name: string; startsAt: string; status: EventStatus; stage: PlanningStage;
    venueName: string | null;                 // venueTemplates.name
    occupancyRate: number | null;             // (satılan bilet + Casino misafiri) / toplam kapasite, 0..1
    net: { amount: string; kind: "estimated" | "actual" } | null; // tamamlanan: arşiv netActual; diğerleri revenue.estimatedNet
    currency: string;
  };
  export type MonitorEventGroups = Record<MonitorEventGroup, MonitorEventCard[]>;
  export function monitorGroupOf(status: EventStatus): MonitorEventGroup; // active→live; draft|published→upcoming; completed; cancelled
  export async function listMonitorEvents(ex: Db | Tx, actor: Actor): Promise<MonitorEventGroups>;
  // authorize(actor,"events","view"); isDemo=false; live/upcoming startsAt artan; completed azalan (en çok 20); cancelled azalan (en çok 10)
  // keys.ts
  export const monitorKeys = {
    events: () => ["oms", "events"] as const,
    snapshot: (eventId: string) => ["oms", eventId, "snapshot"] as const,
    report: (eventId: string) => ["oms", eventId, "report"] as const,
  };
  // client-fetch.ts
  export class OmsAuthError extends Error {}
  export function loginUrlFor(path: string): string;            // "/login?next=" + encodeURIComponent(path)
  export async function fetchOmsJson<T>(url: string): Promise<T>; // credentials same-origin, cache no-store; 401 → OmsAuthError; diğer !ok → Error(message)
  // format.ts
  export function formatCompactMoney(amount: string, currency: string): string; // Intl tr-TR compact, en çok 2 ondalık, para simgesi başta
  ```
  - `GET /api/oms/events` → `200 { groups: MonitorEventGroups }`, `Cache-Control: no-store`.
  - `EventListView()` (client): `useQuery({ queryKey: monitorKeys.events(), queryFn, refetchInterval: 30_000 })`; `OmsAuthError` → `window.location.assign(loginUrlFor(location.pathname))`. Gruplar başlıkları: "Şu an canlı", "Yaklaşan", "Tamamlanan", "İptal edilenler" (küçük, en altta). Boş grup gösterilmez; hepsi boşsa `EmptyState` "Henüz etkinlik yok".
  - `EventCard({ card }: { card: MonitorEventCard })`: `Link href={omsHref(card.id, "ozet")}`; ad, tarih (Asia/Famagusta), salon, durum rozeti (`EVENT_STATUS_LABELS`), doluluk çubuğu (uzunlukla), net (`formatCompactMoney`; `kind` "estimated" → "Tahmini kâr", "actual" → "Kâr").

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `break-ui`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/features/monitor/format.test.ts
const nb = (s: string) => s.replace(/ /g, " ");
it("milyon", () => expect(nb(formatCompactMoney("1840000.00", "TRY"))).toBe("₺1,84 Mn"));
it("bin", () => expect(nb(formatCompactMoney("612000.00", "TRY"))).toBe("₺612 B"));
it("negatif", () => expect(nb(formatCompactMoney("-612000.00", "TRY"))).toBe("-₺612 B"));
```

```ts
// tests/features/monitor/client-fetch.test.ts (fetch vi.stubGlobal)
it("401 → OmsAuthError", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
  await expect(fetchOmsJson("/api/oms/events")).rejects.toBeInstanceOf(OmsAuthError);
});
it("giriş adresi", () => expect(loginUrlFor("/oms/e/1/finans")).toBe("/login?next=%2Foms%2Fe%2F1%2Ffinans"));
```

```ts
// tests/features/monitor/event-list.test.ts — inRollback(tx => …) + factories(tx)
it("gruplama", () => {
  expect(monitorGroupOf("active")).toBe("live");
  expect(monitorGroupOf("draft")).toBe("upcoming");
  expect(monitorGroupOf("published")).toBe("upcoming");
  expect(monitorGroupOf("completed")).toBe("completed");
  expect(monitorGroupOf("cancelled")).toBe("cancelled");
});
it("demo etkinlik görünmez, gerçek etkinlik doğru grupta", () => inRollback(async (tx) => {
  const real = await createEvent(tx, { status: "published" });
  const demo = await createEvent(tx, { status: "published", isDemo: true });
  const g = await listMonitorEvents(tx, ownerActor());
  const ids = Object.values(g).flat().map((c) => c.id);
  expect(ids).toContain(real.id);
  expect(ids).not.toContain(demo.id);
  expect(g.upcoming.find((c) => c.id === real.id)).toMatchObject({ net: { kind: "estimated" }, occupancyRate: null });
}));
it("tamamlanan etkinliğin neti arşivden", () => inRollback(async (tx) => {
  // createEvent(status "completed") + insertArchive(tx, …) (tests/helpers/archive.ts) →
  // completed kartında net.kind === "actual" ve amount === toArchiveSummary(row).netActual
}));
it("yetkisiz aktör reddedilir", () => inRollback(async (tx) => {
  await expect(listMonitorEvents(tx, noAccessActor())).rejects.toBeInstanceOf(ForbiddenError);
}));
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/features/monitor/format.test.ts tests/features/monitor/client-fetch.test.ts tests/features/monitor/event-list.test.ts`
Expected: FAIL (modüller yok).

- [ ] **Step 3: Implement** — imzalarla; kart başına `readFinanceCore` yalnızca live/upcoming için; doluluk: `getSalesTotals(tx, id).issued` + aktif Casino rezervasyonu `guestCount` toplamı / `sum(eventTables.capacity)`; kapasite 0 → `null`.

- [ ] **Step 4: Run tests to verify they pass** — Step 2 komutu, Expected: PASS.

- [ ] **Step 5: E2E**

```ts
// e2e/oms-events.spec.ts (serial)
test("sahip girişte OMS'e düşer, etkinliği görür, operasyon ekranına giremez", async ({ page, browser }, info) => {
  const seed = await seedDoorEvent(`OMS Liste ${info.project.name}`);
  const username = `oms-sahip-${info.project.name}`;
  await createOwner(page, username, PASSWORD);
  const owner = await openOwner(browser, username, PASSWORD);
  await expect(owner).toHaveURL(/\/oms$/);
  await expect(owner.getByRole("link", { name: new RegExp(seed.eventName) })).toBeVisible();
  await owner.goto("/events");
  await expect(owner).toHaveURL(/\/oms$/);
  await expect(owner.getByRole("navigation", { name: "Ana menü" })).toHaveCount(0);
  await expectNoHorizontalOverflow(owner);
});
```
Run: `npx playwright test e2e/oms-events.spec.ts --project=chromium --project=oms-iphone` → Expected: PASS.
`break-ui` ile çok uzun etkinlik adı ve 0 kapasite kartını dene; raporda yaz.

- [ ] **Step 6: Commit**

```bash
git add web/src/features/monitor web/src/app/api/oms web/src/app/(oms) web/tests web/e2e
git commit -m "feat(monitor): list events for the owner grouped by lifecycle"
```

---

## Faz 2 — Okuma modeli, canlı bağlantı, Özet ve dikkat kuralları

Paralellik: Task 5, Task 7 ve Task 9 birbirinden bağımsızdır (paralel koşabilir). Task 6, Task 5'ten sonra; Task 8, Task 5–7'den sonra; Task 10, Task 9'dan sonra; Task 11, Task 8 ve 10'dan sonra.

### Task 5: Saf hesaplar — satış eğrisi, kapı akışı, no-show, hazırlık

**Files:**
- Create: `web/src/features/monitor/sales-curve.ts`, `gate-flow.ts`, `no-show.ts`, `readiness.ts`
- Test: `web/tests/features/monitor/sales-curve.test.ts`, `gate-flow.test.ts`, `no-show.test.ts`, `readiness.test.ts`

**Interfaces:**
- Consumes: `APP_TIME_ZONE`, `dateToZonedWallClock(instant)`, `zonedDayStart` (`lib/time-zone.ts`); `PLANNING_STAGES`, `PlanningStage` (`domain/planning-stage.ts`).
- Produces:
  ```ts
  // sales-curve.ts
  export type DailySales = { day: string; tickets: number; revenue: string }; // day = YYYY-MM-DD (Asia/Famagusta)
  export type SalesCurvePoint = { day: string; cumulative: number; target: number };
  export type SalesCurve = { openedDay: string; eventDay: string; sellableSeats: number; points: SalesCurvePoint[]; pace: number | null };
  export function resolveSaleOpenedAt(input: { onSaleAt: Date | null; firstPaidAt: Date | null; createdAt: Date }): Date;
  export function buildSalesCurve(input: { daily: DailySales[]; openedAt: Date; eventStartsAt: Date; sellableSeats: number; now: Date }): SalesCurve;
  // gate-flow.ts
  export const GATE_BUCKET_MINUTES = 15;
  export type GateEntry = { at: string; people: number }; // ISO
  export type GateBucket = { start: string; people: number }; // ISO, 15 dk sınırına hizalı
  export function bucketGateEntries(entries: readonly GateEntry[], from: Date, to: Date): GateBucket[];
  export function entryRate(input: { arrived: number; expected: number }): number | null; // expected 0 → null; 0..1
  // no-show.ts
  export type NoShowProjection = { notArrived: number; historicalRate: number | null; projected: number | null };
  export function projectNoShow(input: { expected: number; arrived: number; historicalRate: number | null }): NoShowProjection;
  // readiness.ts
  export type StaffingReadiness = { servicePoints: number; staffedPoints: number; unassignedPoints: number; requiredStaff: number; assignedStaff: number };
  export function planningProgress(stage: PlanningStage): { reached: number; total: number }; // indexOf+1 / 8
  ```
  Hedef çizgisi kuralı: `target(day) = round(sellableSeats × (day − openedDay) / (eventDay − openedDay))` gün farkıyla; `eventDay ≤ openedDay` ise her gün `sellableSeats`. Noktalar `openedDay`'den `min(bugün, eventDay)`'e (dahil) her gün; `cumulative` o güne kadarki bilet toplamı. `pace = cumulative(bugün) / target(bugün)`; `target(bugün) === 0` ya da bugün < `openedDay` → `null`.

- [ ] **Step 1: Write the failing tests**

```ts
// sales-curve.test.ts
const d = (iso: string) => new Date(iso);
it("açılış günü Asia/Famagusta'ya göre", () =>
  expect(buildSalesCurve({ daily: [], openedAt: d("2026-11-30T22:30:00Z"), eventStartsAt: d("2026-12-11T18:00:00Z"), sellableSeats: 100, now: d("2026-12-01T10:00:00Z") }).openedDay).toBe("2026-12-01"));
it("doğrusal hedef ve hız", () => {
  const c = buildSalesCurve({
    daily: [{ day: "2026-12-02", tickets: 10, revenue: "1000.00" }, { day: "2026-12-05", tickets: 20, revenue: "2000.00" }],
    openedAt: d("2026-12-01T08:00:00Z"), eventStartsAt: d("2026-12-11T18:00:00Z"), sellableSeats: 100, now: d("2026-12-06T10:00:00Z") });
  expect(c.points).toHaveLength(6);
  expect(c.points[5]).toEqual({ day: "2026-12-06", cumulative: 30, target: 50 });
  expect(c.pace).toBeCloseTo(0.6);
});
it("satılabilir koltuk yok → hız null", () =>
  expect(buildSalesCurve({ daily: [], openedAt: d("2026-12-01T08:00:00Z"), eventStartsAt: d("2026-12-11T18:00:00Z"), sellableSeats: 0, now: d("2026-12-06T10:00:00Z") }).pace).toBeNull());
it("açılıştan önce nokta yok", () => {
  const c = buildSalesCurve({ daily: [], openedAt: d("2026-12-10T08:00:00Z"), eventStartsAt: d("2026-12-11T18:00:00Z"), sellableSeats: 10, now: d("2026-12-06T10:00:00Z") });
  expect(c.points).toEqual([]); expect(c.pace).toBeNull();
});
it("açılış önceliği: on_sale > ilk ödeme > oluşturma", () => {
  const createdAt = d("2026-11-01T00:00:00Z"), firstPaidAt = d("2026-11-10T00:00:00Z"), onSaleAt = d("2026-11-05T00:00:00Z");
  expect(resolveSaleOpenedAt({ onSaleAt, firstPaidAt, createdAt })).toBe(onSaleAt);
  expect(resolveSaleOpenedAt({ onSaleAt: null, firstPaidAt, createdAt })).toBe(firstPaidAt);
  expect(resolveSaleOpenedAt({ onSaleAt: null, firstPaidAt: null, createdAt })).toBe(createdAt);
});
```

```ts
// gate-flow.test.ts
it("15 dk dilimleri, boş dilimler dahil, pencere dışı atılır", () =>
  expect(bucketGateEntries(
    [{ at: "2026-12-31T18:01:00Z", people: 1 }, { at: "2026-12-31T18:14:00Z", people: 2 },
     { at: "2026-12-31T18:16:00Z", people: 1 }, { at: "2026-12-31T19:40:00Z", people: 5 }],
    new Date("2026-12-31T18:00:00Z"), new Date("2026-12-31T18:45:00Z"))).toEqual([
    { start: "2026-12-31T18:00:00.000Z", people: 3 },
    { start: "2026-12-31T18:15:00.000Z", people: 1 },
    { start: "2026-12-31T18:30:00.000Z", people: 0 }]));
it("beklenen 0 → oran null", () => expect(entryRate({ arrived: 0, expected: 0 })).toBeNull());
```

```ts
// no-show.test.ts
it("geçmiş oranla", () => expect(projectNoShow({ expected: 100, arrived: 60, historicalRate: 0.1 })).toEqual({ notArrived: 40, historicalRate: 0.1, projected: 10 }));
it("geçmiş yok", () => expect(projectNoShow({ expected: 10, arrived: 12, historicalRate: null })).toEqual({ notArrived: 0, historicalRate: null, projected: null }));
// readiness.test.ts
it("aşama ilerlemesi", () => {
  expect(planningProgress("defined")).toEqual({ reached: 1, total: 8 });
  expect(planningProgress("priced")).toEqual({ reached: 6, total: 8 });
});
```

- [ ] **Step 2: Run tests to verify they fail** — `npx vitest run tests/features/monitor/sales-curve.test.ts tests/features/monitor/gate-flow.test.ts tests/features/monitor/no-show.test.ts tests/features/monitor/readiness.test.ts` → FAIL.
- [ ] **Step 3: Implement** — imzalarla; gün aritmetiği `dateToZonedWallClock(...).slice(0, 10)` ve gün dizgeleri üzerinde UTC tarih farkı ile (saat dilimi kayması yok).
- [ ] **Step 4: Run tests to verify they pass** — aynı komut → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(monitor): add sales curve, gate flow and no-show calculations"`

---

### Task 6: Dikkat kuralları

**Files:**
- Create: `web/src/features/monitor/attention.ts`
- Test: `web/tests/features/monitor/attention.test.ts`

**Interfaces:**
- Consumes: `OmsTab` (Task 2); `CategoryLine` (`features/finance/metrics.ts`); `FINANCE_CATEGORY_LABELS` (`features/finance/constants.ts`); `EventStatus`; `PlanningStage`, `PLANNING_STAGES`, `STAGE_LABELS`; `toCents`.
- Produces:
  ```ts
  /** Tüm eşikler burada; sahibin rakamlarıyla değiştirilecek başlangıç değerleri (tasarım §9). */
  export const ATTENTION_THRESHOLDS = {
    salesPaceWarning: 0.85,
    salesPaceCritical: 0.7,
    onSaleDeadlineDays: 14,
    stageStallDays: 7,
    expenseOverrunRatio: 0.1,
    unassignedPointsDays: 3,
    liveEntryCheckMinutes: 60,
    liveEntryRateWarning: 0.5,
  } as const;
  export type AttentionLevel = "warning" | "critical";
  export type AttentionCode = "sales_pace" | "on_sale_late" | "stage_stalled" | "loss" | "profit_below_target" | "expense_overrun" | "unassigned_points" | "low_entry_rate";
  export type AttentionItem = { code: AttentionCode; level: AttentionLevel; message: string; tab: OmsTab };
  export type AttentionInput = {
    now: Date; startsAt: Date; status: EventStatus; stage: PlanningStage; stageChangedAt: Date;
    salesPace: number | null; estimatedNet: string; targetProfit: string;
    expenseByCategory: readonly CategoryLine[]; unassignedPoints: number;
    entry: { arrived: number; expected: number };
  };
  export function evaluateAttention(input: AttentionInput, thresholds?: typeof ATTENTION_THRESHOLDS): AttentionItem[];
  ```
  Kurallar (status `completed`/`cancelled` → `[]`):
  - `sales_pace` (tab "finans"): `stage === "on_sale"` ve `salesPace !== null`: `< salesPaceCritical` kritik, `< salesPaceWarning` uyarı. Mesaj: `Satış hızı hedefin %${round(pace×100)}'i`.
  - `on_sale_late` (tab "asamalar", kritik): başlangıca `< onSaleDeadlineDays` gün ve aşama sırası `on_sale`'den önce, status ≠ `active`. Mesaj: `Etkinliğe ${n} gün kaldı, satış açılmadı`.
  - `stage_stalled` (tab "asamalar", uyarı): aşama `on_sale`'den önce ve `now − stageChangedAt > stageStallDays` gün. Mesaj: `"${STAGE_LABELS[stage]}" aşamasında ${n} gündür bekleniyor`.
  - `loss` (tab "finans", kritik): `estimatedNet < 0`. Mesaj: `Tahmini zarar`. `loss` varsa `profit_below_target` üretilmez.
  - `profit_below_target` (tab "finans", uyarı): `targetProfit > 0` ve `estimatedNet < targetProfit`. Mesaj: `Tahmini kâr hedefin altında`.
  - `expense_overrun` (tab "finans", uyarı, kategori başına): `variance !== null`, `estimated > 0`, `actual > estimated × (1 + expenseOverrunRatio)` (kuruşla). Mesaj: `${FINANCE_CATEGORY_LABELS[c]} tahmini %${round(aşım×100)} aştı`.
  - `unassigned_points` (tab "asamalar", uyarı): `0 ≤ startsAt − now < unassignedPointsDays` gün ve `unassignedPoints > 0`. Mesaj: `${n} görev noktasına personel atanmadı`.
  - `low_entry_rate` (tab "ozet", uyarı): `status === "active"`, `now ≥ startsAt + liveEntryCheckMinutes`, `entryRate < liveEntryRateWarning`. Mesaj: `Giriş oranı %${round(r×100)}`.
  - Sıra: önce kritikler, sonra uyarılar; her düzeyde `AttentionCode` bildirim sırası.

- [ ] **Step 1: Write the failing tests**

```ts
const base = (o: Partial<AttentionInput> = {}): AttentionInput => ({
  now: new Date("2026-12-04T10:00:00Z"), startsAt: new Date("2026-12-31T18:00:00Z"), status: "published",
  stage: "on_sale", stageChangedAt: new Date("2026-12-01T10:00:00Z"), salesPace: 1, estimatedNet: "0.00",
  targetProfit: "0.00", expenseByCategory: [], unassignedPoints: 0, entry: { arrived: 0, expected: 0 }, ...o });
const codes = (o: Partial<AttentionInput>) => evaluateAttention(base(o)).map((i) => `${i.level}:${i.code}`);

it("boş etkinlik → yolunda", () => expect(evaluateAttention(base())).toEqual([]));
it.each([[0.85, []], [0.849, ["warning:sales_pace"]], [0.69, ["critical:sales_pace"]]] as const)(
  "satış hızı %s", (pace, expected) => expect(codes({ salesPace: pace })).toEqual(expected));
it("satış hızı mesajı", () => expect(evaluateAttention(base({ salesPace: 0.78 }))[0]?.message).toBe("Satış hızı hedefin %78'i"));
it("14 günden az kala satışta değil → kritik", () =>
  expect(codes({ stage: "priced", startsAt: new Date("2026-12-15T18:00:00Z"), stageChangedAt: new Date("2026-12-03T10:00:00Z") })).toEqual(["critical:on_sale_late"]));
it("7 günden uzun bekleme → uyarı", () =>
  expect(codes({ stage: "layout_ready", stageChangedAt: new Date("2026-11-26T09:00:00Z") })).toEqual(["warning:stage_stalled"]));
it("zarar kritik, hedef altı bastırılır", () => expect(codes({ estimatedNet: "-1.00", targetProfit: "100.00" })).toEqual(["critical:loss"]));
it("hedef altı", () => expect(codes({ estimatedNet: "50.00", targetProfit: "100.00" })).toEqual(["warning:profit_below_target"]));
it("gider %10'dan fazla aşmış", () => expect(codes({ expenseByCategory: [
  { category: "staff", estimated: "100.00", actual: "110.01", variance: "10.01", share: 10 },
  { category: "production", estimated: "100.00", actual: "110.00", variance: "10.00", share: 10 }] })).toEqual(["warning:expense_overrun"]));
it("3 günden az kala atanmamış nokta", () =>
  expect(codes({ startsAt: new Date("2026-12-06T18:00:00Z"), unassignedPoints: 2 })).toEqual(["warning:unassigned_points"]));
it("canlı: 60 dk sonra giriş %50 altında", () => expect(codes({ status: "active", salesPace: null,
  startsAt: new Date("2026-12-04T08:59:00Z"), entry: { arrived: 49, expected: 100 } })).toEqual(["warning:low_entry_rate"]));
it.each(["completed", "cancelled"] as const)("%s → []", (status) =>
  expect(codes({ status, salesPace: 0.1, estimatedNet: "-5.00" })).toEqual([]));
it("kritik önce", () => expect(codes({ salesPace: 0.8, estimatedNet: "-1.00" })).toEqual(["critical:loss", "warning:sales_pace"]));
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/attention.test.ts` → FAIL.
- [ ] **Step 3: Implement** `evaluateAttention` imzayla.
- [ ] **Step 4: Run** aynı komut → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(monitor): add attention rules with a single thresholds object"`

---

### Task 7: Yeni okuma sorguları

**Files:**
- Create: `web/src/features/monitor/queries.ts`
- Test: `web/tests/features/monitor/queries.test.ts`

**Interfaces:**
- Consumes: `DailySales`, `GateEntry`, `StaffingReadiness` (Task 5); şemalar `orders`, `tickets`, `reservations`, `eventTables`, `servicePoints`, `eventStaffAssignments`, `eventStageTransitions`, `events`, `eventArchives`; `realArchivesOnly()` (`features/archive/read.ts`); `ACTIVE_RESERVATION_STATUSES` (`domain/reservation-status.ts`); `APP_TIME_ZONE`.
- Produces (hepsi yetki denetimsiz iç okumadır; yetki `getEventMonitor`'dadır):
  ```ts
  export async function readDailySales(ex: Db | Tx, eventId: string): Promise<DailySales[]>;
  // orders.status='paid' AND orders.is_demo=false, tickets.status='issued'; gün = (orders.paid_at AT TIME ZONE ${APP_TIME_ZONE})::date; day artan
  export async function readSaleOpenInputs(ex: Db | Tx, eventId: string): Promise<{ onSaleAt: Date | null; firstPaidAt: Date | null; createdAt: Date }>;
  // onSaleAt = event_stage_transitions'da to_stage='on_sale' en erken created_at
  export async function readGateEntries(ex: Db | Tx, eventId: string): Promise<GateEntry[]>;
  // tickets.checked_in_at (people 1, status issued) + reservations.checked_in_at (people guest_count); at artan
  export async function readTableCheckIns(ex: Db | Tx, eventId: string): Promise<Record<string, number>>;
  export async function readTableGuests(ex: Db | Tx, eventId: string): Promise<Record<string, number>>; // aktif rezervasyon guest_count toplamı (masa başına)
  export async function readStaffingReadiness(ex: Db | Tx, eventId: string): Promise<StaffingReadiness>;
  // yalnızca is_active noktalar ve atamalar; staffedPoints = atanan ≥ required_staff_count; unassignedPoints = atanan < required (required 0 hariç)
  export async function readHistoricalNoShowRate(ex: Db | Tx): Promise<number | null>;
  // realArchivesOnly() arşivlerinde Σ(guests_expected + tickets_sold − guests_checked_in − tickets_checked_in) / Σ(guests_expected + tickets_sold); payda 0 → null
  ```

- [ ] **Step 1: Write the failing tests** (tümü `inRollback` + `tests/helpers/factories.ts`; ödenmiş sipariş: `createPaidOrder(tx as unknown as Db, …)` ardından `paidAt` güncellemesi)

```ts
it("günlük satış Asia/Famagusta gününe, demo ve kesilmemiş hariç", () => inRollback(async (tx) => {
  // paidAt 2026-12-04T22:30:00Z (2 bilet), 2026-12-05T08:00:00Z (1 bilet), demo sipariş (1 bilet), süresi dolmuş sipariş
  expect(await readDailySales(tx, eventId)).toEqual([{ day: "2026-12-05", tickets: 3, revenue: expect.any(String) }]);
}));
it("satış açılışı on_sale geçişinden", () => inRollback(async (tx) => {
  // eventStageTransitions'a iki on_sale satırı (createdAt farklı) → onSaleAt en erkeni
}));
it("kapı girişleri bilet + rezervasyon kişi sayısı", () => inRollback(async (tx) => {
  // 1 bilet checkedInAt, 1 rezervasyon guestCount 3 checkedInAt → people [1, 3] (at sırasıyla)
}));
it("personel hazırlığı", () => inRollback(async (tx) => {
  // aktif nokta A (required 2, 1 atama), aktif nokta B (required 1, 1 atama), pasif nokta C (required 3)
  expect(await readStaffingReadiness(tx, eventId)).toEqual({ servicePoints: 2, staffedPoints: 1, unassignedPoints: 1, requiredStaff: 3, assignedStaff: 2 });
}));
it("geçmiş arşiv yoksa no-show oranı null", () => inRollback(async (tx) => {
  // yalnızca demo etkinliğin arşivi var → null
}));
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/queries.test.ts` → FAIL.
- [ ] **Step 3: Implement** imzalarla (drizzle `sql` ile, saat dilimi parametre olarak).
- [ ] **Step 4: Run** aynı komut → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(monitor): add per-event read queries for sales, gate and staffing"`

---

### Task 8: `getEventMonitor` okuma modeli ve snapshot API'si

**Files:**
- Create: `web/src/features/monitor/snapshot.ts`
- Create: `web/src/app/api/oms/events/[eventId]/snapshot/route.ts`
- Test: `web/tests/features/monitor/snapshot.test.ts`, `web/tests/features/monitor/snapshot-route.test.ts`

**Interfaces:**
- Consumes: Task 5, 6, 7'nin tamamı; `monitorActorFromRequest` (Task 2); `getEventOrThrow(db, id)`, `listEventTables(db, eventId)` (`features/events/service.ts`); `getSalesTotals(ex, eventId): Promise<SalesTotals>`; `getSeatOccupancy(ex, eventId): Promise<Map<string, TableOccupancy>>`; `getSeatingOverview(ex, actor, eventId): Promise<SeatingOverview>` (`plan`, `tables[].effectiveSellable`, `allocation`); `eventStats(db, actor, eventId): Promise<EventStats>` (`features/check-in/read-service.ts`); `getFinanceOverview(ex, actor, eventId): Promise<FinanceOverview>` (`revenue`, `metrics`, `plan.targetProfit`, `items`, `currency`); `isUuid` (`lib/identifiers.ts`).
- Produces:
  ```ts
  export type MonitorTable = {
    id: string; label: string; capacity: number; category: SaleCategory; allocation: TableAllocation; isLoca: boolean;
    sold: number; held: number; casinoGuests: number; checkedIn: number;
    fill: number; // (sold + held + casinoGuests) / capacity, 0..1 kırpılmış
  };
  export type EventMonitor = {
    generatedAt: string;
    event: { id: string; name: string; startsAt: string; endsAt: string | null; status: EventStatus; stage: PlanningStage;
             stageChangedAt: string | null; venueName: string | null; isLive: boolean /* status === "active" */ };
    currency: string;
    occupancy: { capacity: number; sellable: number; sold: number; held: number; casinoSeats: number; casinoGuests: number;
                 free: number; checkedIn: number; rate: number | null /* (sold+casinoGuests)/capacity */ };
    sales: { totals: SalesTotals; curve: SalesCurve };
    finance: {
      revenue: FinanceRevenue; metrics: FinanceMetrics; targetProfit: string;
      incomeByCategory: { category: FinanceCategory; estimated: string; actual: string | null }[]; // direction=income kalemleri, kategoriye göre
      expenseByCategory: CategoryLine[]; // metrics.expenseByCategory
    };
    readiness: { stage: { reached: number; total: number }; staffing: StaffingReadiness };
    gate: { stats: EventStats; flow: GateBucket[]; entryRate: number | null; noShow: NoShowProjection };
    tables: MonitorTable[];
    plan: FloorPlanData;
    attention: AttentionItem[];
  };
  export async function getEventMonitor(ex: Db | Tx, actor: Actor, eventId: string, now?: Date): Promise<EventMonitor>;
  ```
  Kurallar: `canMonitor(actor)` değilse `ForbiddenError`; etkinlik yok ya da `isDemo` → `DomainError("not_found", "Etkinlik bulunamadı")`. `Db` verilirse tek `repeatable read, read only` işlemde okunur (`getFinanceOverview`'daki `"rollback" in ex` kalıbı). Kapı akışı penceresi: `startsAt − 60 dk` → `min(now, endsAt ?? startsAt + 6 sa)`. `entry = { arrived: stats.ticketsCheckedIn + stats.checkedInGuests, expected: stats.ticketsIssued + stats.expectedGuests }`. Task 13 bu tipe `timeline: StageTimeline` alanını ekler.
  - `GET /api/oms/events/[eventId]/snapshot` → `200 EventMonitor` (`Cache-Control: no-store`); bozuk uuid / not_found → 404 `{ message }`; Forbidden → 403.

- [ ] **Step 1: Write the failing tests**

```ts
// snapshot.test.ts — inRollback; seedScenario(tx as unknown as Db) (tests/helpers/archive.ts) satış, masa, rezervasyon, finans kalemi kurar
it("rakamlar operasyon fonksiyonlarıyla birebir", () => inRollback(async (tx) => {
  const s = await seedScenario(tx as unknown as Db);
  const admin = adminActor();
  const m = await getEventMonitor(tx, ownerActor(), s.event.id, new Date("2027-01-09T10:00:00Z"));
  const fin = await getFinanceOverview(tx, admin, s.event.id);
  expect(m.finance.revenue).toEqual(fin.revenue);
  expect(m.finance.metrics).toEqual(fin.metrics);
  expect(m.sales.totals).toEqual(await getSalesTotals(tx, s.event.id));
  expect(m.gate.stats).toEqual(await eventStats(tx, admin, s.event.id));
  expect(m.occupancy.sold).toBe(m.sales.totals.issued);
}));
it("JSON-güvenli", () => inRollback(async (tx) => {
  const m = await getEventMonitor(tx, ownerActor(), (await createEvent(tx)).id);
  expect(JSON.parse(JSON.stringify(m))).toEqual(m);
}));
it("boş etkinlik: oran null, dikkat yok, bölme hatası yok", () => inRollback(async (tx) => {
  const m = await getEventMonitor(tx, ownerActor(), (await createEvent(tx, { status: "published" })).id, new Date("2026-12-04T10:00:00Z"));
  expect(m.occupancy).toMatchObject({ capacity: 0, rate: null });
  expect(m.gate.entryRate).toBeNull();
  expect(m.attention).toEqual([]);
}));
it("demo etkinlik bulunamaz", () => inRollback(async (tx) => {
  const demo = await createEvent(tx, { isDemo: true });
  await expect(getEventMonitor(tx, ownerActor(), demo.id)).rejects.toMatchObject({ code: "not_found" });
}));
it("departman yöneticisi OMS okuyamaz", () => inRollback(async (tx) => {
  await expect(getEventMonitor(tx, managerActor("entertainment"), (await createEvent(tx)).id)).rejects.toBeInstanceOf(ForbiddenError);
}));
```

```ts
// snapshot-route.test.ts — vi.mock("@/features/monitor/access", monitorActorFromRequest → ownerActor())
it("bozuk uuid → 404", async () => {
  const res = await GET(new Request("http://x"), { params: Promise.resolve({ eventId: "abc" }) });
  expect(res.status).toBe(404);
  expect(res.headers.get("cache-control")).toBe("no-store");
});
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/snapshot.test.ts tests/features/monitor/snapshot-route.test.ts` → FAIL.
- [ ] **Step 3: Implement** imzalarla; rakamlar yeniden hesaplanmaz, yukarıdaki fonksiyonlardan alınır. `evaluateAttention` girdisi snapshot alanlarından kurulur (`salesPace = sales.curve.pace`).
- [ ] **Step 4: Run** aynı komut + `npx vitest run tests/features/monitor` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(monitor): add the event monitor read model and snapshot API"`

---

### Task 9: Yeni akış olayları ve olaylı kalp atışı

**Files:**
- Modify: `web/src/features/realtime/events.ts` (`REALTIME_EVENT_TYPES`, `realtimeEventSchema`)
- Modify: `web/src/features/realtime/keys.ts` (`keysToInvalidate`)
- Modify: `web/src/features/realtime/stream.ts:121` (kalp atışı)
- Modify: `web/src/features/finance/items-service.ts` (`insertFinanceItem`, `patchFinanceItem`, `removeFinanceItem`), `web/src/features/finance/plan-service.ts` (`saveFinancePlan`), `web/src/features/finance/price-service.ts` (`saveCoefficients`, `saveFinalPrices`)
- Modify: `web/src/features/staffing/access.ts` (`withEventWrite`), `web/src/features/venue/service-points-sync.ts` (`syncBarServicePoints`)
- Test: `web/tests/features/monitor/realtime-signals.test.ts`

**Interfaces:**
- Consumes: `publish(tx: Tx | Db, event: RealtimeEventInput): Promise<void>`; `watchEvents(eventId)` (`tests/features/realtime/emitted.ts`); `deleteEventsById` (Task 1).
- Produces:
  - `REALTIME_EVENT_TYPES` sonuna `"finance.changed"`, `"stage.changed"`, `"staffing.changed"`; şemada her biri `eventScoped(...)`.
  - `keysToInvalidate`: üç yeni tür için `[realtimeKeys.event(eventId)]`.
  - `export const HEARTBEAT_FRAME = "event: ping\ndata: 1\n\n";` (`stream.ts`) — EventSource yorum satırlarını (`: ping`) olay olarak iletmez; OMS bekçisi bu adlandırılmış olayı dinler. Mevcut `useEventStream` `ping` dinlemediği için etkilenmez.
  - Yayın noktaları (işlem içinde, yazımdan sonra): finans → `{ type: "finance.changed", eventId }`; personel → `withEventWrite` içinde `work` döndükten sonra ve `syncBarServicePoints` sonunda `{ type: "staffing.changed", eventId }`. `stage.changed` yayını Task 12'de yazılır.

- [ ] **Step 1: Write the failing tests** (işlem commit olmalı: gerçek `db`, oluşturulan etkinlik/kullanıcı `afterEach`'te `deleteEventsById`/`deleteUsersById` ile silinir)

```ts
it("yeni türler şemada ve anahtarlar etkinlik kökünü geçersiz kılar", () => {
  for (const type of ["finance.changed", "stage.changed", "staffing.changed"] as const) {
    expect(REALTIME_EVENT_TYPES).toContain(type);
    expect(keysToInvalidate({ type, eventId: ID, at: new Date().toISOString() }, ID)).toEqual([["events", ID]]);
  }
});
it("kalp atışı adlandırılmış olaydır", () => expect(HEARTBEAT_FRAME).toBe("event: ping\ndata: 1\n\n"));
it("finans kalemi eklemek finance.changed yayar", async () => {
  const w = await watchEvents(event.id);
  await createFinanceItem(db, managerActor("entertainment"), { eventId: event.id, /* tests/helpers/finance.ts değerleri */ });
  expect(await w.settled()).toContain("finance.changed");
  w.stop();
});
it("finans planı kaydı finance.changed yayar", async () => { /* saveFinancePlan → "finance.changed" */ });
it("personel ataması staffing.changed yayar", async () => { /* saveAssignments (fnb yöneticisi) → "staffing.changed" */ });
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/realtime-signals.test.ts` → FAIL.
- [ ] **Step 3: Implement** — yukarıdaki noktalara tek satır `await publish(tx, …)`.
- [ ] **Step 4: Run** `npx vitest run tests/features/monitor/realtime-signals.test.ts tests/features/realtime tests/features/finance/items-service.test.ts tests/features/staffing` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(realtime): publish finance and staffing changes and a named heartbeat"`

---

### Task 10: Canlı bağlantı denetleyicisi, gösterge ve veri sağlayıcısı

**Files:**
- Create: `web/src/features/monitor/live-controller.ts`, `use-monitor-live.ts`
- Create: `web/src/features/monitor/components/live-indicator.tsx`, `monitor-event-provider.tsx`
- Modify: `web/src/features/monitor/format.ts` (`formatClock`)
- Test: `web/tests/features/monitor/live-controller.test.ts`, `web/tests/components/monitor/live-indicator.test.tsx`, `web/tests/components/monitor/monitor-event-provider.test.tsx`

**Interfaces:**
- Consumes: `REALTIME_EVENT_TYPES` (Task 9; `"ping"` adı `HEARTBEAT_FRAME`'den); `monitorKeys`, `fetchOmsJson`, `OmsAuthError`, `loginUrlFor` (Task 4); `EventMonitor` (Task 8).
- Produces:
  ```ts
  // live-controller.ts (React'siz, saf zamanlayıcı mantığı)
  export const LIVE_TIMINGS = { resumeDelayMs: 500, watchdogMs: 60_000, pollMs: 30_000, minRefetchGapMs: 2_000, maxOpenFailures: 3 } as const;
  export type LiveStatus = "connecting" | "live" | "reconnecting" | "polling" | "offline";
  export type SourceLike = {
    onopen: (() => void) | null; onerror: (() => void) | null; readyState: number;
    addEventListener(type: string, listener: () => void): void; close(): void;
  };
  export type LiveDeps = { open(url: string): SourceLike; refetch(): void; onStatus(status: LiveStatus): void; isOnline(): boolean };
  export type LiveController = { start(): void; pause(): void; resume(): void; goOffline(): void; stop(): void };
  export function createLiveController(eventId: string, deps: LiveDeps): LiveController;
  // use-monitor-live.ts
  export function useMonitorLive(eventId: string, refetch: () => void): LiveStatus; // visibilitychange(hidden→pause, visible→resume), pageshow→resume, online→resume, offline→goOffline
  // format.ts
  export function formatClock(iso: string): string; // "HH:mm", Asia/Famagusta
  // components
  export function LiveIndicator(props: { status: LiveStatus; lastUpdatedAt: string | null }): JSX.Element;
  export function MonitorEventProvider(props: { eventId: string; children: ReactNode }): JSX.Element;
  export function useEventMonitor(): { monitor: EventMonitor | undefined; status: LiveStatus; lastUpdatedAt: string | null; isError: boolean; refresh: () => void };
  ```
  Davranış: `start` → `open("/api/events/<id>/stream")`, durum `connecting`; `onopen` → `live`, başarısızlık sayacı 0. Her `REALTIME_EVENT_TYPES` olayı → bekçi sıfırlanır + `refetch` sinyali; `ping` → yalnızca bekçi sıfırlanır. `refetch` daraltılır: ilk sinyal hemen, `minRefetchGapMs` içindeki sonrakiler tek bir sondaki çağrıya birleşir. Bekçi `watchdogMs` boyunca mesaj yoksa kaynak kapanır, durum `reconnecting`, yeniden açılır. `onerror` + `readyState === 2` art arda `maxOpenFailures` kez → `polling`: her `pollMs`'de `refetch` ve yeni açma denemesi; açılırsa `live`. `pause` → kaynak kapanır, zamanlayıcılar durur. `resume` → hemen `refetch`, durum `reconnecting`, `resumeDelayMs` sonra açar. `goOffline` → kapatır, `offline`. Sağlayıcı: `useQuery({ queryKey: monitorKeys.snapshot(eventId), queryFn: () => fetchOmsJson<EventMonitor>(…/snapshot) })`; `refetch` = `invalidateQueries`; `OmsAuthError` → `window.location.assign(loginUrlFor(location.pathname))`; `lastUpdatedAt = monitor.generatedAt`. Gösterge metinleri: `live` "Canlı"; `connecting`/`reconnecting` "Yeniden bağlanıyor"; `polling` "Son güncelleme 14:05"; `offline` "Çevrimdışı — son güncelleme 14:05" (`lastUpdatedAt` yoksa saat kısmı yok). Renk her zaman metinle birlikte; `role="status"`.

- [ ] **Step 1: Write the failing tests**

```ts
// live-controller.test.ts — vi.useFakeTimers(); FakeSource: listeners Map, emit(type), fail() (readyState=2; onerror())
it("açılış ve canlı", () => { c.start(); expect(deps.open).toHaveBeenCalledWith("/api/events/E/stream"); src().onopen!(); expect(last()).toBe("live"); });
it("sinyaller 2 sn'de bir birleşir", () => {
  c.start(); src().onopen!();
  src().emit("finance.changed"); src().emit("sales.changed"); vi.advanceTimersByTime(500); src().emit("stage.changed");
  expect(deps.refetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1_500);
  expect(deps.refetch).toHaveBeenCalledTimes(2);
});
it("ping bekçiyi sıfırlar, sessizlik yeniden bağlar", () => {
  c.start(); src().onopen!();
  vi.advanceTimersByTime(59_000); src().emit("ping"); vi.advanceTimersByTime(59_000);
  expect(deps.open).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(2_000);
  expect(deps.open).toHaveBeenCalledTimes(2); expect(statuses()).toContain("reconnecting");
});
it("arka plandan dönüş: hemen çek, 500 ms sonra aç, canlı değil", () => {
  c.start(); src().onopen!(); c.pause(); expect(src().close).toHaveBeenCalled();
  vi.advanceTimersByTime(3 * 60 * 60_000); c.resume();
  expect(deps.refetch).toHaveBeenCalledTimes(1); expect(last()).toBe("reconnecting");
  expect(deps.open).toHaveBeenCalledTimes(1); vi.advanceTimersByTime(500); expect(deps.open).toHaveBeenCalledTimes(2);
});
it("3 başarısız açılış → 30 sn yoklama", () => {
  c.start(); for (let i = 0; i < 3; i++) { src().fail(); vi.runOnlyPendingTimers(); }
  expect(last()).toBe("polling"); const n = deps.refetch.mock.calls.length;
  vi.advanceTimersByTime(30_000); expect(deps.refetch.mock.calls.length).toBe(n + 1);
});
it("çevrimdışı", () => { c.start(); c.goOffline(); expect(last()).toBe("offline"); });
```

```tsx
// live-indicator.test.tsx (jsdom)
it.each([
  ["live", "Canlı"], ["reconnecting", "Yeniden bağlanıyor"],
  ["polling", "Son güncelleme 14:05"], ["offline", "Çevrimdışı — son güncelleme 14:05"],
] as const)("%s", (status, text) => {
  render(<LiveIndicator status={status} lastUpdatedAt="2026-12-04T12:05:00Z" />);
  expect(screen.getByRole("status")).toHaveTextContent(text);
});
// monitor-event-provider.test.tsx: fetch 401 → window.location.assign("/login?next=%2Foms%2Fe%2FE") bir kez çağrılır
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/live-controller.test.ts tests/components/monitor` → FAIL.
- [ ] **Step 3: Implement** imzalarla (`EventSource` yalnızca `use-monitor-live.ts` içinde `deps.open`'a verilir).
- [ ] **Step 4: Run** aynı komut → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(monitor): add the resilient live connection and snapshot provider"`

---

### Task 11: Özet ekranı ve etkinlik kabuğu

**Files:**
- Create: `web/src/features/monitor/summary.ts`
- Create: `web/src/features/monitor/components/oms-event-chrome.tsx`, `summary-view.tsx`, `attention-strip.tsx`, `stage-line.tsx`
- Create: `web/src/app/(oms)/oms/e/[eventId]/layout.tsx`, `page.tsx`
- Test: `web/tests/features/monitor/summary.test.ts`, `web/e2e/oms-summary.spec.ts`

**Interfaces:**
- Consumes: `omsHref`, `OmsTab`, `OMS_TABS` (Task 2); `OmsShell`, `OmsTopBar`, `OmsTabBar`, `OmsRail` (Task 3); `MonitorEventProvider`, `useEventMonitor`, `LiveIndicator`, `formatClock` (Task 10); `EventMonitor` (Task 8); `AttentionItem` (Task 6); `formatCompactMoney` (Task 4); `formatRate`; `isUuid`.
- Produces:
  ```ts
  // summary.ts
  export type IndicatorKey = "occupancy" | "pace" | "revenue" | "profit" | "readiness" | "gate" | "noshow";
  export type IndicatorTone = "good" | "warn" | "bad" | "neutral";
  export type SummaryIndicator = { key: IndicatorKey; label: string; value: string; delta: string | null; tone: IndicatorTone; progress: number | null /* 0..1, çubuk için */ };
  export function summaryIndicators(m: EventMonitor): SummaryIndicator[];
  // canlı değil: [occupancy "Doluluk", pace "Satış hızı", revenue "Gelir", profit "Tahmini kâr", readiness "Hazırlık"]
  // canlı (event.isLive): [occupancy, noshow "No-show beklentisi", revenue, profit, gate "Kapı girişi"]
  export function countdownLabel(startsAt: string, now: Date): string | null; // gün farkı (Asia/Famagusta): >1 "N gün kaldı", 1 "Yarın", 0 "Bugün", <0 null
  // components
  export function StageLine(props: { stage: PlanningStage; compact?: boolean }): JSX.Element; // 8 nokta, ulaşılanlar dolu; aria-label "Planlama aşaması 5/8: Masalar sınıflandı"
  export function AttentionStrip(props: { items: AttentionItem[]; eventId: string }): JSX.Element; // boşsa "Her şey yolunda"; madde bağlantısı omsHref(eventId, item.tab); kritik/uyarı ikon + metin
  export function OmsEventChrome(props: { eventId: string; children: ReactNode }): JSX.Element; // usePathname → etkin OmsTab; üst çubuk başlığı = monitor.event.name, alt başlık tarih + countdownLabel, status = LiveIndicator
  ```
  Gösterge farkları: occupancy delta = satılan − bugünkü hedef (`sales.curve` son noktası) "hedefin 12 üstünde/altında"; pace value `%78`, delta "hedef %100"; revenue value = `formatCompactMoney(revenue.actualIncome)`, delta "tahmini " + estimatedIncome; profit value = estimatedNet, delta "hedef " + targetProfit (hedef 0 → null), negatif → tone "bad"; readiness value "5/8 aşama", delta `${unassignedPoints} nokta eksik` (0 → null); gate value "giren / beklenen", progress entryRate; noshow value `notArrived`, delta `projected` varsa "beklenen ~N". Değer yoksa value "—".
  - `app/(oms)/oms/e/[eventId]/layout.tsx` (server): `isUuid` değilse `notFound()`; `<MonitorEventProvider eventId><OmsEventChrome eventId>{children}</OmsEventChrome></MonitorEventProvider>`. HTML veri taşımaz.
  - `page.tsx` → `<SummaryView />`: masaüstünde tek ekrana sığar (12 kolon: dikkat 4, göstergeler 8, aşama çizgisi tam satır); telefonda dikey: dikkat → 2 kolonlu gösterge ızgarası → aşama çizgisi. Sayı değişiminde kısa, kesilebilir geçiş; `prefers-reduced-motion`'da yok. Büyük rakamlar `tabular-nums`.

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `animate`, `animation-performance`, `break-ui`.

- [ ] **Step 1: Write the failing tests**

```ts
// summary.test.ts — monitorFixture(o) yardımcı fonksiyonu test dosyasında kurulur (EventMonitor tipinde)
it("canlı değilken beş gösterge sırası", () =>
  expect(summaryIndicators(monitorFixture()).map((i) => i.key)).toEqual(["occupancy", "pace", "revenue", "profit", "readiness"]));
it("canlı modda kapı ve no-show gelir", () =>
  expect(summaryIndicators(monitorFixture({ isLive: true })).map((i) => i.key)).toEqual(["occupancy", "noshow", "revenue", "profit", "gate"]));
it("zarar kırmızı ton", () => expect(summaryIndicators(monitorFixture({ estimatedNet: "-10.00" })).find((i) => i.key === "profit")?.tone).toBe("bad"));
it("veri yoksa tire", () => expect(summaryIndicators(monitorFixture({ pace: null })).find((i) => i.key === "pace")?.value).toBe("—"));
it("geri sayım", () => {
  const now = new Date("2026-12-04T10:00:00Z");
  expect(countdownLabel("2026-12-31T18:00:00Z", now)).toBe("27 gün kaldı");
  expect(countdownLabel("2026-12-05T18:00:00Z", now)).toBe("Yarın");
  expect(countdownLabel("2026-12-04T21:30:00Z", now)).toBe("Bugün");
  expect(countdownLabel("2026-12-03T18:00:00Z", now)).toBeNull();
});
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/summary.test.ts` → FAIL.
- [ ] **Step 3: Implement** imzalarla ve bileşenler.
- [ ] **Step 4: Run** aynı komut → PASS.
- [ ] **Step 5: E2E**

```ts
// e2e/oms-summary.spec.ts (sahip oturumu, seedDoorEvent)
test("özet tek bakışta ve sekmeler çalışır", async ({ page }) => {
  await page.goto(`/oms/e/${seed.eventId}`);
  await expect(page.getByRole("status").filter({ hasText: "Canlı" })).toBeVisible();
  for (const label of ["Doluluk", "Gelir", "Tahmini kâr"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByText(/Her şey yolunda|Dikkat/)).toBeVisible();
  // ilk ekranda kaydırmadan görünür: gösterge ızgarasının alt kenarı viewport yüksekliğinin içinde
  const box = await page.getByTestId("oms-indicators").boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expectNoHorizontalOverflow(page);
});
test("bağlantı kopunca yeniden bağlanır", async ({ page, context }) => {
  await page.goto(`/oms/e/${seed.eventId}`);
  await expect(page.getByRole("status").filter({ hasText: "Canlı" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: /Çevrimdışı|Yeniden bağlanıyor/ })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("status").filter({ hasText: "Canlı" })).toBeVisible({ timeout: 20_000 });
});
test("bozuk kimlik 404", async ({ page }) => {
  const res = await page.goto("/oms/e/bozuk");
  expect(res?.status()).toBe(404);
});
```
Run: `npx playwright test e2e/oms-summary.spec.ts --project=chromium --project=oms-iphone` → PASS. iPhone ve masaüstü ekran görüntüleriyle görsel kontrol; raporda yaz.

- [ ] **Step 6: Commit** — `git commit -m "feat(monitor): add the event summary screen with live status and attention strip"`

---

## Faz 3 — Aşama geçmişi ve Aşamalar ekranı

Paralellik: Task 12 → Task 13 sıralı. Task 12, Faz 2'den bağımsızdır (Task 9'dan sonra herhangi bir anda koşabilir).

### Task 12: Etkinlik durumu geçmişi tablosu ve `stage.changed` yayını

**Files:**
- Modify: `web/src/db/schema/planning.ts` (`eventStatusTransitions`)
- Generate: `web/drizzle/0047_event_status_transitions.sql` + meta
- Create: `web/src/features/events/status-history.ts`
- Modify: `web/src/features/events/service.ts` (`changeEventStatusTx`), `web/src/features/events/auto-transition.ts` (`startEvent`, `completeEvent`), `web/src/features/events/cancellation.ts` (`cancelEvent`), `web/src/features/planning/stage-service.ts` (`transitionStage`)
- Test: `web/tests/features/monitor/status-history.test.ts`

**Interfaces:**
- Consumes: `eventStatus` pgEnum (`db/schema/events.ts:27`), `pk`, `tstz` (`db/schema/columns.ts`); `publish`; `"stage.changed"` (Task 9); `deleteEventsById`, `deleteUsersById` (Task 1).
- Produces:
  ```ts
  // db/schema/planning.ts
  export const eventStatusTransitions = pgTable("event_status_transitions", {
    id: pk(),
    eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    fromStatus: eventStatus("from_status").notNull(),
    toStatus: eventStatus("to_status").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: tstz("created_at").notNull().default(sql`clock_timestamp()`),
  }, (t) => [index("event_status_transitions_event_created_idx").on(t.eventId, t.createdAt)]);
  // features/events/status-history.ts
  export async function recordStatusTransition(tx: Tx, input: { eventId: string; from: EventStatus; to: EventStatus; actorId: string | null }): Promise<void>;
  // satırı yazar + publish(tx, { type: "stage.changed", eventId })
  ```
  Çağrı yerleri (aynı işlem, `events` güncellemesinden hemen sonra, `flipNoShows`/`archiveEvent`'ten ÖNCE — tamamlanma geçişi arşive girsin): `changeEventStatusTx` (from `locked.status`, actor.id), `startEvent` ("published"→"active", null), `completeEvent` ("active"→"completed", null), `cancelEvent` (from `locked.status`→"cancelled", actor.id). `transitionStage`: mevcut `eventStageTransitions` insert'inden sonra `publish(tx, { type: "stage.changed", eventId: event.id })`.

- [ ] **Step 1: Write the failing tests**

```ts
it("recordStatusTransition satır yazar", () => inRollback(async (tx) => {
  const e = await createEvent(tx);
  await recordStatusTransition(tx, { eventId: e.id, from: "draft", to: "published", actorId: null });
  const rows = await tx.select().from(eventStatusTransitions).where(eq(eventStatusTransitions.eventId, e.id));
  expect(rows).toMatchObject([{ fromStatus: "draft", toStatus: "published", actorId: null }]);
}));
// Aşağıdakiler commit eder (gerçek db); afterEach: deleteEventsById(created), deleteUsersById(created)
it("yayınlama geçmişe yazılır ve stage.changed yayılır", async () => {
  const w = await watchEvents(event.id);
  await changeEventStatus(db, actor, { id: event.id, status: "published" });
  expect(await w.settled()).toContain("stage.changed");
  expect(await statusRows(event.id)).toMatchObject([{ fromStatus: "draft", toStatus: "published", actorId: actor.id }]);
});
it("iptal geçmişe yazılır", async () => { /* cancelEvent(db, adminActor persisted, { id }) → draft→cancelled satırı */ });
it("otomatik başlatma ve tamamlama aktörsüz yazılır", async () => {
  /* published etkinlik; advanceEventLifecycle(startsAt + 1 dk) → published→active (actorId null);
     advanceEventLifecycle(startsAt + 2 gün) → active→completed; arşiv satırı var */
});
it("planlama geçişi stage.changed yayar", async () => { /* transitionStage advance defined→layout_ready (fnb yöneticisi) */ });
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/status-history.test.ts` → FAIL.
- [ ] **Step 3: Implement** + `npm run db:generate -- --name event_status_transitions`.
- [ ] **Step 4: Run** `npx vitest run tests/features/monitor/status-history.test.ts tests/features/events tests/features/planning tests/scripts/migration-journal.test.ts` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(events): record event status history and publish stage changes"`

---

### Task 13: Aşama zaman çizgisi ve Aşamalar ekranı

**Files:**
- Create: `web/src/features/monitor/stage-timeline.ts`
- Modify: `web/src/features/monitor/queries.ts` (`readStageTransitions`), `web/src/features/monitor/snapshot.ts` (`timeline` alanı)
- Create: `web/src/features/monitor/components/stages-view.tsx`, `web/src/app/(oms)/oms/e/[eventId]/asamalar/page.tsx`
- Test: `web/tests/features/monitor/stage-timeline.test.ts`, `web/e2e/oms-stages.spec.ts`

**Interfaces:**
- Consumes: `eventStageTransitions` (mevcut), `eventStatusTransitions` (Task 12); `STAGE_RULES`, `STAGE_LABELS`, `PLANNING_STAGES`; `EVENT_STATUS_LABELS` (`features/events/labels.ts`); `DEPARTMENT_LABELS`, `Department` (`features/auth/departments.ts`); `ATTENTION_THRESHOLDS` (Task 6); `useEventMonitor`, `formatClock` (Task 10); `StageLine` (Task 11).
- Produces:
  ```ts
  export type StageAxis = "planning" | "status";
  export type StageSegment = {
    axis: StageAxis; key: string; label: string;
    enteredAt: string | null; leftAt: string | null; durationMinutes: number | null;
    department: Department | null; state: "done" | "current" | "pending";
  };
  export type StageTimeline = { planning: StageSegment[]; status: StageSegment[] };
  export function buildStageTimeline(input: {
    createdAt: Date; now: Date; stage: PlanningStage; status: EventStatus; stageChangedAt: Date | null;
    planningTransitions: readonly { from: PlanningStage; to: PlanningStage; at: Date }[];
    statusTransitions: readonly { from: EventStatus; to: EventStatus; at: Date }[];
  }): StageTimeline;
  export type DepartmentRow = { department: Department; label: string; done: number; pending: StageSegment[]; overdue: boolean };
  export function departmentRows(timeline: StageTimeline, now: Date): DepartmentRow[];
  // queries.ts
  export async function readStageTransitions(ex: Db | Tx, eventId: string): Promise<{ planning: { from: PlanningStage; to: PlanningStage; at: Date }[]; status: { from: EventStatus; to: EventStatus; at: Date }[] }>; // at artan
  // snapshot.ts: EventMonitor'a  timeline: StageTimeline  eklenir
  ```
  Kurallar: planlama ekseni 8 segment (`PLANNING_STAGES` sırası); `enteredAt` = o aşamaya giren son geçişin zamanı (`defined` için `createdAt`); geçiş kaydı yoksa ulaşılmış aşamada `null`, yalnızca mevcut aşama `stageChangedAt`'i kullanır ("yalnızca bilinen son geçiş zamanı"). `leftAt` = sonraki segmentin `enteredAt`'i; `durationMinutes` = (leftAt ?? now) − enteredAt, ikisi de bilinmiyorsa `null`. `department` = `STAGE_RULES[key].department` (`defined` → `null`). Durum ekseni: `draft → published → active → completed`; `cancelled` ise son bilinen durumdan sonra tek `cancelled` segmenti gelir ve kalanlar atılır. `departmentRows`: her departman için tamamlanan sayısı, bekleyen segmentler; `overdue` = departmanın bekleyen ilk segmenti mevcut aşamadan hemen sonraki ise ve mevcut aşamanın süresi `ATTENTION_THRESHOLDS.stageStallDays` günü aşmışsa.
  - Ekran: üstte planlama çizgisi (8 aşama; sorumlu departman, geçiş zamanı `formatClock` + tarih, aşamada geçen süre "3 g 4 sa"), altında durum ekseni. Altında departman hazırlık tablosu: gecikmiş/bekleyen satırlar açık, tamamlananlar tek satıra çöker ("Tamamlanan 4 aşama"); personel satırı `readiness.staffing` ("6/8 nokta hazır"). Telefonda çizgi dikey listeye döner.

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `break-ui`.

- [ ] **Step 1: Write the failing tests**

```ts
const at = (s: string) => new Date(s);
it("bilinen geçişlerle süreler", () => {
  const t = buildStageTimeline({ createdAt: at("2026-11-01T00:00:00Z"), now: at("2026-11-10T00:00:00Z"), stage: "staffing_ready",
    status: "draft", stageChangedAt: at("2026-11-05T00:00:00Z"),
    planningTransitions: [{ from: "defined", to: "layout_ready", at: at("2026-11-03T00:00:00Z") },
                          { from: "layout_ready", to: "staffing_ready", at: at("2026-11-05T00:00:00Z") }],
    statusTransitions: [] });
  expect(t.planning.map((s) => s.state)).toEqual(["done", "done", "current", "pending", "pending", "pending", "pending", "pending"]);
  expect(t.planning[0]).toMatchObject({ enteredAt: "2026-11-01T00:00:00.000Z", durationMinutes: 2 * 24 * 60 });
  expect(t.planning[2]).toMatchObject({ department: "fnb", durationMinutes: 5 * 24 * 60, leftAt: null });
});
it("geçmişi olmayan etkinlik: yalnızca son geçiş zamanı", () => {
  const t = buildStageTimeline({ createdAt: at("2026-11-01T00:00:00Z"), now: at("2026-11-10T00:00:00Z"), stage: "priced",
    status: "published", stageChangedAt: at("2026-11-08T00:00:00Z"), planningTransitions: [], statusTransitions: [] });
  expect(t.planning[1]).toMatchObject({ state: "done", enteredAt: null, durationMinutes: null });
  expect(t.planning[5]).toMatchObject({ state: "current", enteredAt: "2026-11-08T00:00:00.000Z" });
});
it("iptal ekseni", () => {
  const t = buildStageTimeline({ /* status "cancelled", statusTransitions: draft→published, published→cancelled */ } as never);
  expect(t.status.map((s) => s.key)).toEqual(["draft", "published", "cancelled"]);
});
it("gecikmiş departman", () => { /* mevcut aşama layout_ready 8 gündür → staffing_ready sahibi fnb satırı overdue true */ });
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/stage-timeline.test.ts` → FAIL.
- [ ] **Step 3: Implement** + snapshot'a `timeline`; `tests/features/monitor/snapshot.test.ts`'e `expect(m.timeline.planning).toHaveLength(8)` ekle.
- [ ] **Step 4: Run** `npx vitest run tests/features/monitor/stage-timeline.test.ts tests/features/monitor/snapshot.test.ts` → PASS.
- [ ] **Step 5: E2E** — `e2e/oms-stages.spec.ts`: sahip `/oms/e/<id>/asamalar` açar; "Planlama aşamaları" ve "Etkinlik durumu" bölgeleri, 8 aşama etiketi, departman tablosu görünür; yatay taşma yok. Run: `npx playwright test e2e/oms-stages.spec.ts --project=chromium --project=oms-iphone` → PASS. Görsel kontrol raporda.
- [ ] **Step 6: Commit** — `git commit -m "feat(monitor): add the stage timeline screen"`

---

## Faz 4 — Salon

Paralellik: Task 14, Task 13 ve Task 15 ile paralel koşabilir (ortak dosyaya dokunmaz).

### Task 14: Salon ekranı (2B doluluk, masa ayrıntısı, güvenli 3B)

**Files:**
- Create: `web/src/features/venue/components/venue-3d-canvas-props.ts`
- Modify: `web/src/features/venue/components/venue-3d-scene.tsx` (`Venue3DSceneProps`, `<Canvas>`), `web/src/features/venue/components/floor-plan-3d.tsx` (`FloorPlan3DProps`)
- Create: `web/src/features/monitor/salon-colors.ts`, `components/salon-view.tsx`, `components/table-sheet.tsx`, `web/src/app/(oms)/oms/e/[eventId]/salon/page.tsx`
- Test: `web/tests/features/venue/venue-3d-canvas-props.test.ts`, `web/tests/features/monitor/salon-colors.test.ts`, `web/e2e/oms-salon.spec.ts`

**Interfaces:**
- Consumes: `FloorPlanView`, `FloorPlanViewProps` (`plan`, `colorByTable`, `outlinedIds`, `disabledIds`, `onSelect`, `selectedId`, `height`, `ariaLabel`); `FloorPlan3D`; `Sheet`, `SheetContent side="bottom"`, `SheetTitle` (`components/ui/sheet.tsx`); `useEventMonitor`; `MonitorTable`, `EventMonitor` (Task 8).
- Produces:
  ```ts
  // venue-3d-canvas-props.ts
  export type CanvasSettings = { dpr: number | [number, number]; frameloop: "always" | "demand"; shadows: boolean;
    gl: { antialias: boolean; preserveDrawingBuffer: boolean; powerPreference?: "low-power"; toneMappingExposure: number } };
  export function canvasSettingsFor(input: { lowPower: boolean; diamond: boolean }): CanvasSettings;
  // lowPower: { dpr: [1, 2], frameloop: "demand", shadows: false, gl: { antialias: false, preserveDrawingBuffer: false, powerPreference: "low-power", toneMappingExposure: 1.15 } }
  // değilse mevcut davranış: { dpr: [1, 2] (R3F varsayılanıyla aynı), frameloop: "always", shadows: !diamond, gl: { antialias: true, preserveDrawingBuffer: true, toneMappingExposure: 1.15 } }
  // Venue3DSceneProps'a eklenir:  lowPower?: boolean; onContextLost?: () => void;
  // lowPower'da ekran görüntüsü düğmesi gizlenir; onCreated'da gl.domElement "webglcontextlost" → event.preventDefault() + onContextLost?.()
  // frameloop "demand" iken kamera geçişleri (CameraRig) ve OrbitControls değişimi invalidate() çağırır.
  // floor-plan-3d.tsx
  export type FloorPlan3DProps = FloorPlanViewProps & { lowPower?: boolean; onContextLost?: () => void };
  // salon-colors.ts
  export const FILL_STEPS: readonly string[]; // 5 adım, tek ton altın rampası (#3a3220 → #f0d068), kırmızı/yeşil yok
  export function fillColor(fill: number): string; // 0 → FILL_STEPS[0], 1 → FILL_STEPS[4], ara değerler eşit aralıklarla
  export function salonPlanProps(tables: readonly MonitorTable[]): { colorByTable: Record<string, string>; outlinedIds: string[]; disabledIds: string[] };
  // casino → outlinedIds; closed → disabledIds; diğerleri yalnızca renk
  ```
  - Ekran: üstte özet satırı (Toplam koltuk, Satılan, Tutulan, Casino, Boş; canlı modda Giren) `occupancy`'den; 2B kroki varsayılan; lejant: doluluk rampası + "Casino (çerçeveli)", "Kapalı (soluk)". Masaya dokununca `Sheet side="bottom"`: masa adı, kategori (`SALE_CATEGORY_LABELS`), kapasite, satılan/tutulan/giren; tek seviye. "3B görünüm" butonu (dolu `variant="info"`) `FloorPlan3D`'yi `lowPower` ile tembel yükler; `onContextLost` → 2B'ye döner ve `role="status"` not: "3B görünüm kapatıldı, 2B krokiye dönüldü."

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `animation-performance`, `break-ui`.

- [ ] **Step 1: Write the failing tests**

```ts
// venue-3d-canvas-props.test.ts
it("iPhone güvenli kip", () => expect(canvasSettingsFor({ lowPower: true, diamond: false })).toEqual({
  dpr: [1, 2], frameloop: "demand", shadows: false,
  gl: { antialias: false, preserveDrawingBuffer: false, powerPreference: "low-power", toneMappingExposure: 1.15 } }));
it("mevcut davranış korunur", () => expect(canvasSettingsFor({ lowPower: false, diamond: false })).toMatchObject({
  frameloop: "always", shadows: true, gl: { preserveDrawingBuffer: true } }));
// salon-colors.test.ts
it("uçlar", () => { expect(fillColor(0)).toBe(FILL_STEPS[0]); expect(fillColor(1)).toBe(FILL_STEPS[4]); expect(fillColor(1.7)).toBe(FILL_STEPS[4]); });
it("tahsis ayrımı", () => expect(salonPlanProps([
  table({ id: "a", allocation: "casino" }), table({ id: "b", allocation: "closed" }), table({ id: "c", allocation: "online" })]))
  .toMatchObject({ outlinedIds: ["a"], disabledIds: ["b"] }));
```

- [ ] **Step 2: Run** `npx vitest run tests/features/venue/venue-3d-canvas-props.test.ts tests/features/monitor/salon-colors.test.ts` → FAIL.
- [ ] **Step 3: Implement** imzalarla; mevcut 3B kullanıcıları (`FloorPlanSwitcher`, önizlemeler) `lowPower` vermediği için değişmez.
- [ ] **Step 4: Run** aynı komut + `npx vitest run tests/features/venue` → PASS.
- [ ] **Step 5: E2E**

```ts
// e2e/oms-salon.spec.ts
test("masa ayrıntısı alttan açılır", async ({ page }) => { /* /oms/e/<id>/salon; özet satırı "Toplam koltuk"; masa seçimi (FloorPlanView arama ya da tıklama) → dialog başlığı masa adı */ });
test("3B bağlam kaybında 2B'ye dönülür", async ({ page }) => {
  await page.goto(`/oms/e/${seed.eventId}/salon`);
  await page.getByRole("button", { name: "3B görünüm" }).click();
  await expect(page.getByTestId("venue-3d")).toBeVisible();
  await page.evaluate(() => document.querySelector("[data-testid=venue-3d] canvas")!
    .getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext());
  await expect(page.getByRole("status").filter({ hasText: "2B krokiye dönüldü" })).toBeVisible();
  await expect(page.getByTestId("venue-3d")).toHaveCount(0);
});
```
Run: `npx playwright test e2e/oms-salon.spec.ts --project=chromium --project=oms-iphone` → PASS. Görsel kontrol raporda.

- [ ] **Step 6: Commit** — `git commit -m "feat(monitor): add the salon screen with occupancy plan and safe 3D mode"`

---

## Faz 5 — Finans ve grafikler

Paralellik: Task 15, Task 13 ve 14 ile paralel koşabilir.

### Task 15: Finans ekranı ve grafikler

**Files:**
- Modify: `web/package.json`, `web/package-lock.json` (`recharts`)
- Create: `web/src/features/monitor/finance-charts.ts`
- Create: `web/src/features/monitor/components/finance-view.tsx`, `components/charts/breakdown-chart.tsx`, `estimate-actual-chart.tsx`, `profit-bridge-chart.tsx`, `sales-curve-chart.tsx`
- Create: `web/src/app/(oms)/oms/e/[eventId]/finans/page.tsx`
- Test: `web/tests/features/monitor/finance-charts.test.ts`, `web/e2e/oms-finance.spec.ts`

**Interfaces:**
- Consumes: `EventMonitor["finance"]`, `EventMonitor["sales"]["curve"]` (Task 8/5); `FINANCE_CATEGORY_LABELS`; `toCents`, `fromCents`, `addMoney`, `subMoney`; `formatMoney`, `formatRate`; `useEventMonitor`; `watchCspViolations(page, sink)` (`e2e/support/csp.ts`).
- Produces:
  ```ts
  export type BreakdownSlice = { key: string; label: string; estimated: string; actual: string | null };
  export function incomeSlices(f: EventMonitor["finance"]): BreakdownSlice[];
  // "ticket" "Bilet" (revenue.projectedTicket / actualTicket), "sponsorship" "Sponsorluk", "other" "Diğer" (incomeByCategory),
  // "casino" "Casino payı" (revenue.casinoShare; 0.00 ise yok). Tahmini 0.00 ve gerçekleşen null olan dilim gösterilmez.
  export function expenseSlices(f: EventMonitor["finance"]): BreakdownSlice[];
  // sıra: artist_fee, production, fnb, staff, marketing, other — yalnızca expenseByCategory'de olanlar; actual = variance null ise null
  export type BridgeStep = { key: string; label: string; start: string; end: string; kind: "income" | "expense" | "total" };
  export function profitBridge(f: EventMonitor["finance"], basis: "estimated" | "actual"): BridgeStep[];
  // gelir dilimleri yukarı, gider dilimleri aşağı, son adım "Net" total; son.end === revenue.<basis>Net
  export function chartNumber(amount: string): number; // yalnızca grafik geometrisi: Number(toCents(a)) / 100
  ```
  - Ekran: gösterge satırı (Gelir, Gider, Kâr, Marj `formatRate(metrics.estimatedMargin)`, Başabaş `metrics.breakEvenTickets` bilet); ardından gelir kırılımı, gider kırılımı, tahmini–gerçekleşen, kâr köprüsü (şelale), kümülatif satış eğrisi + kesikli hedef çizgisi, Casino payı özeti (`metrics.casino`: kapasite, rezerve, gelen, doluluk, transfer geliri). Gerçekleşen her yerde dolu, tahmini her yerde taralı/soluk + lejant metni ("Tahmini", "Gerçekleşen"). Etiketler `formatMoney` ile dizgeden; eksen sayıları kısaltılmış. Veri yoksa her grafik "Henüz veri yok". Grafikler `ResponsiveContainer` içinde; telefonda tek kolon, masaüstünde 2 kolon. Tooltip dokunmada da açılır; hover stili yalnız `@media (hover: hover)`.

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `animation-performance`, `break-ui` (grafik renkleri için mevcut `dataviz` skill'i de okunabilir).

- [ ] **Step 1: Install the approved dependency**

Run: `npm install recharts`
Expected: `package.json` `dependencies`'te yalnızca `recharts` eklenir; peer uyarısı React 19 için çıkarsa raporla ve dur.

- [ ] **Step 2: Write the failing tests**

```ts
const fin = financeFixture(); // EventMonitor["finance"] örneği, test dosyasında
it("gelir dilimleri; boş kategori yok", () => expect(incomeSlices(fin).map((s) => s.key)).toEqual(["ticket", "sponsorship"]));
it("gider sırası sabit", () => expect(expenseSlices(fin).map((s) => s.key)).toEqual(["artist_fee", "production", "staff"]));
it("köprünün sonu nete eşit", () => {
  const steps = profitBridge(fin, "estimated");
  expect(steps.at(-1)).toMatchObject({ kind: "total", end: fin.revenue.estimatedNet });
});
it("zararlı köprü negatif biter", () => expect(profitBridge(financeFixture({ estimatedNet: "-500.00" }), "estimated").at(-1)?.end).toBe("-500.00"));
it("grafik sayısı", () => expect(chartNumber("1234.56")).toBe(1234.56));
```

- [ ] **Step 3: Run** `npx vitest run tests/features/monitor/finance-charts.test.ts` → FAIL.
- [ ] **Step 4: Implement** imzalarla ve ekran.
- [ ] **Step 5: Run** aynı komut → PASS.
- [ ] **Step 6: E2E** — `e2e/oms-finance.spec.ts`: sahip `/oms/e/<id>/finans`; "Gelir", "Gider", "Kâr", "Marj", "Başabaş" görünür; en az bir `svg.recharts-surface`; `watchCspViolations` ile CSP ihlali sayısı 0; yatay taşma yok. Run: `npx playwright test e2e/oms-finance.spec.ts --project=chromium --project=oms-iphone` → PASS. Görsel kontrol raporda.
- [ ] **Step 7: Commit**

```bash
git add web/package.json web/package-lock.json web/src/features/monitor web/src/app/(oms) web/tests web/e2e
git commit -m "feat(monitor): add the finance screen with charts"
```

---

## Faz 6 — Rapor ve PDF paylaşımı

Paralellik: Task 16 → Task 17 sıralı. Task 16, Task 13'ten sonra koşar (`StageSegment` kullanır).

### Task 16: Arşiv anlık görüntüsünü genişletme ve rapor modeli

**Files:**
- Modify: `web/src/db/schema/archive.ts` (`ArchiveDetails`)
- Modify: `web/src/features/archive/snapshot.ts` (`buildArchiveSnapshot`)
- Create: `web/src/features/monitor/report.ts`
- Create: `web/src/app/api/oms/events/[eventId]/report/route.ts`
- Test: `web/tests/features/monitor/archive-details.test.ts`, `web/tests/features/monitor/report.test.ts`

**Interfaces:**
- Consumes: `readTableCheckIns`, `readTableGuests`, `readGateEntries`, `readStageTransitions` (Task 7, 13); `bucketGateEntries` (Task 5); `buildStageTimeline`, `StageSegment` (Task 13); `getSeatOccupancy`, `listEventTables`; `getArchiveView(ex, actor, eventId): Promise<ArchiveSummary>` (`features/archive/read.ts`); `getEventMonitor` (Task 8); `monitorActorFromRequest`.
- Produces:
  ```ts
  // ArchiveDetails'e eklenen isteğe bağlı alanlar (eski arşivlerde yok)
  tables?: { tableId: string; label: string; capacity: number; x: number; y: number; allocation: TableAllocation;
             sold: number; casinoGuests: number; checkedIn: number }[] | null;
  canvas?: { width: number; height: number } | null;       // FloorPlanData.canvas
  channels?: { channel: "online" | "casino"; seats: number; checkedIn: number; revenue: string }[] | null;
  gateFlow?: { start: string; people: number }[] | null;   // 15 dk dilimleri
  stageDurations?: StageSegment[] | null;                    // planlama + durum eksenleri
  // report.ts
  export type ReportSection<T> = T | null; // null → "Kayıt yok"
  export type MonitorReport = {
    kind: "final" | "interim"; generatedAt: string;
    event: { id: string; name: string; startsAt: string; venueName: string | null; currency: string };
    summary: { ticketsSold: number; capacity: number; occupancyRate: number | null; incomeActual: string; expenseActual: string; netActual: string; netEstimated: string };
    attendance: { expected: number; checkedIn: number; noShow: number; rate: number | null };
    sales: { byCategory: { category: SaleCategory; label: string; issued: number; revenue: string }[]; channels: ReportSection<NonNullable<ArchiveDetails["channels"]>> };
    profitLoss: { income: BreakdownSliceLike[]; expense: BreakdownSliceLike[]; net: string };
    budgetVariance: { category: string; label: string; estimated: string; actual: string | null; variance: string | null }[];
    casino: { share: string; seats: number; guests: number };
    stageDurations: ReportSection<StageSegment[]>;
    gateFlow: ReportSection<{ start: string; people: number }[]>;
    floor: ReportSection<{ canvas: { width: number; height: number }; tables: NonNullable<ArchiveDetails["tables"]> }>;
  };
  type BreakdownSliceLike = { key: string; label: string; estimated: string; actual: string | null };
  export function reportFromArchive(archive: ArchiveSummary, venueName: string | null): MonitorReport;   // kind "final"
  export function reportFromMonitor(m: EventMonitor): MonitorReport;                                     // kind "interim"
  export async function getMonitorReport(ex: Db | Tx, actor: Actor, eventId: string, now?: Date): Promise<MonitorReport>;
  // canMonitor; demo → not_found; status "completed" ve arşiv varsa reportFromArchive, aksi halde reportFromMonitor(getEventMonitor(...))
  ```
  - `GET /api/oms/events/[eventId]/report` → `200 MonitorReport`, `Cache-Control: no-store`; hata eşlemesi snapshot rotasıyla aynı.
  - `buildArchiveSnapshot` yeni alanları doldurur (aynı işlemde, mevcut sorgulardan sonra). `channels`: online = online tahsisli masalardaki kesilmiş biletler (`seats` = bilet, `revenue` = `sales.revenue`), casino = aktif Casino rezervasyonları (`seats` = guestCount toplamı, `revenue` "0.00"). Mevcut `snapshot.test.ts` beklentisi (`toMatchObject`) bozulmaz.

- [ ] **Step 1: Write the failing tests**

```ts
// archive-details.test.ts — inRollback; seedScenario(tx as unknown as Db)
it("anlık görüntü masa, kanal, kapı akışı ve aşama sürelerini taşır", () => inRollback(async (tx) => {
  const s = await seedScenario(tx as unknown as Db);
  const snap = await buildArchiveSnapshot(tx, s.event.id);
  expect(snap.details.tables).toHaveLength(5);
  expect(snap.details.channels?.map((c) => c.channel)).toEqual(["online", "casino"]);
  expect(snap.details.channels?.find((c) => c.channel === "online")?.seats).toBe(snap.ticketsSold);
  expect(Array.isArray(snap.details.gateFlow)).toBe(true);
  expect(snap.details.stageDurations?.filter((x) => x.axis === "planning")).toHaveLength(8);
}));
// report.test.ts
it("eski arşivde yeni bölümler 'kayıt yok'", () => {
  const r = reportFromArchive(archiveSummaryFixture({ details: { categories: [], financeItems: [], gates: [] } }), null);
  expect(r).toMatchObject({ kind: "final", stageDurations: null, gateFlow: null, floor: null, sales: { channels: null } });
});
it("ara rapor canlı veriden", () => expect(reportFromMonitor(monitorFixture()).kind).toBe("interim"));
it("tamamlanan etkinlik arşivden, net arşivle aynı", () => inRollback(async (tx) => {
  /* completed etkinlik + insertArchive → getMonitorReport(tx, ownerActor(), id).summary.netActual === toArchiveSummary(row).netActual */
}));
it("bütçe sapması kategori başına", () => { /* financeItems iki staff kalemi → tek "staff" satırı, variance = actual − estimated */ });
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/archive-details.test.ts tests/features/monitor/report.test.ts` → FAIL.
- [ ] **Step 3: Implement** imzalarla.
- [ ] **Step 4: Run** aynı komut + `npx vitest run tests/features/archive` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(archive): freeze table, channel, gate and stage data for the owner report"`

---

### Task 17: Rapor ekranı, PDF ve paylaşım

**Files:**
- Create: `web/src/features/monitor/report-pdf.tsx`
- Create: `web/src/app/api/oms/events/[eventId]/report.pdf/route.ts`
- Create: `web/src/features/monitor/components/report-view.tsx`, `share-report-button.tsx`, `web/src/app/(oms)/oms/e/[eventId]/rapor/page.tsx`
- Test: `web/tests/features/monitor/report-pdf.test.ts`, `web/tests/components/monitor/share-report-button.test.tsx`, `web/e2e/oms-report.spec.ts`

**Interfaces:**
- Consumes: `MonitorReport`, `getMonitorReport` (Task 16); `monitorKeys.report`, `fetchOmsJson` (Task 4); `PANEL_NAME`; `formatMoney`, `formatRate`; `@react-pdf/renderer` (`Document`, `Page`, `Svg`, `Rect`, `Circle`, `renderToBuffer`) ve `features/reports/organization-pdf.tsx`'teki font/logo kurulumu (Geist, `public/images/merit-royal-logo.png`).
- Produces:
  ```ts
  // report-pdf.tsx ("server-only")
  export async function renderMonitorReportPdf(report: MonitorReport): Promise<Uint8Array>;
  export function monitorReportFileName(report: MonitorReport): string; // "oms-rapor-<ascii-slug>.pdf", ara raporda "oms-ara-rapor-<slug>.pdf"
  // share-report-button.tsx (client)
  export function ShareReportButton(props: { eventId: string; fileName: string }): JSX.Element;
  ```
  - `GET /api/oms/events/[eventId]/report.pdf` → `application/pdf`, `Content-Disposition: inline; filename="<fileName>"`, `Cache-Control: private, no-store`; hatalar JSON (snapshot rotasıyla aynı eşleme).
  - PDF bölümleri ekranla aynı sırada: başlık (`PANEL_NAME`, etkinlik, "Sonuç raporu" / "Ara rapor"), özet, katılım ve no-show, satış kategori + kanal, kâr-zarar, bütçe sapması, Casino payı, aşama süreleri, salon doluluk görüntüsü (`floor` varsa `Svg` içinde masa konumlarına doluluk tonunda daireler; yoksa "Kayıt yok").
  - `ShareReportButton`: sayfa açılınca PDF'i arka planda `fetch` edip `File` olarak hazırlar (iOS paylaşımı kullanıcı jestinden sonra ağ beklerse reddeder); basınca `navigator.canShare?.({ files: [file] })` true ise `navigator.share({ files: [file], title })`; değilse ya da hazır değilse `<a href=".../report.pdf" target="_blank" rel="noopener">` bağlantısına düşer. `AbortError` (kullanıcı vazgeçti) sessiz. Buton dolu `variant="default"`, metin "PDF paylaş".
  - Ekran: `kind === "interim"` ise başlık "Ara rapor" ve not "Etkinlik tamamlanınca sonuç raporu dondurulmuş veriden üretilir."; `null` bölümler "Kayıt yok".

- [ ] **Step 0: Skill'leri yükle** — `emil-design-eng`, `mobile-native`, `break-ui`.

- [ ] **Step 1: Write the failing tests**

```ts
// report-pdf.test.ts
it("PDF üretir", async () => {
  const bytes = await renderMonitorReportPdf(reportFixture());
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
});
it("eksik bölümlerle de üretir", async () =>
  expect((await renderMonitorReportPdf(reportFixture({ floor: null, stageDurations: null, gateFlow: null }))).byteLength).toBeGreaterThan(1000));
it("dosya adı ASCII", () => expect(monitorReportFileName(reportFixture({ name: "Yılbaşı Galası", kind: "final" }))).toBe("oms-rapor-yilbasi-galasi.pdf"));
```

```tsx
// share-report-button.test.tsx (jsdom; fetch → Blob, navigator.canShare/share stub)
it("paylaşım destekleniyorsa dosyayla paylaşır", async () => { /* tıklama → share({ files: [File name fileName] }) */ });
it("desteklenmiyorsa bağlantıya düşer", async () => {
  /* canShare yok → link href "/api/oms/events/E/report.pdf", target "_blank" */
});
```

- [ ] **Step 2: Run** `npx vitest run tests/features/monitor/report-pdf.test.ts tests/components/monitor/share-report-button.test.tsx` → FAIL.
- [ ] **Step 3: Implement** imzalarla ve ekran.
- [ ] **Step 4: Run** aynı komut → PASS.
- [ ] **Step 5: E2E** — `e2e/oms-report.spec.ts`: sahip `/oms/e/<id>/rapor` → "Ara rapor" başlığı; `page.request.get("/api/oms/events/<id>/report.pdf")` 200 ve `content-type` `application/pdf`; "PDF paylaş" butonu görünür; yatay taşma yok. Run: `npx playwright test e2e/oms-report.spec.ts --project=chromium --project=oms-iphone` → PASS. Görsel kontrol raporda.
- [ ] **Step 6: Commit** — `git commit -m "feat(monitor): add the owner report screen with PDF sharing"`

---

## Faz 7 — Doğrulama

### Task 18: Tam doğrulama ve gerçek iPhone denetim listesi

**Files:**
- Create: `web/e2e/oms-flow.spec.ts`
- Modify: yalnızca bu görevde bulunan hataların düzeltmesi (her biri ayrı commit)

**Interfaces:**
- Consumes: tüm görevler; `createOwner`, `openOwner`, `expectNoHorizontalOverflow` (Task 3); `seedDoorEvent` (`e2e/support/faz8.ts`).
- Produces: yeşil tam paket; kullanıcıya verilecek gerçek iPhone denetim listesi (aşağıda).

- [ ] **Step 1: Uçtan uca akış testini yaz**

```ts
// e2e/oms-flow.spec.ts (serial, iki projede)
test("giriş → etkinlik seç → beş sekme", async ({ browser, page }, info) => {
  // admin: createOwner; sahip: openOwner → /oms → etkinlik kartı → Özet → Salon → Finans → Aşamalar → Rapor
  // her sekmede: alt çubuk (iPhone) ya da ray (masaüstü) etkin sekmeyi aria-current ile işaretler; yatay taşma yok
});
```

- [ ] **Step 2: Hedefli e2e** — `npx playwright test e2e/oms-*.spec.ts --project=chromium --project=oms-iphone` → PASS.
- [ ] **Step 3: Tam birim/DB paketi** — `npm test` → PASS (tek süreç; paralellik bayrağı eklenmez).
- [ ] **Step 4: Tip ve lint** — `npm run typecheck` ve `npm run lint` → hata yok.
- [ ] **Step 5: Tam e2e paketi** — `npm run test:e2e` → PASS.
- [ ] **Step 6: Raporla** — çalışan komutları ve sonuçlarını, kullanılan skill'leri ve yapılan görsel kontrolleri yaz. Ardından kullanıcıya şu **gerçek iPhone'da elle denenecekler** listesini ilet (tasarım §12; araştırma doğrulayamadı):
  1. Ana ekrana eklenmiş uygulamada durum çubuğu görünümü (`black-translucent`, içerik çentiğin altında kalmıyor mu).
  2. Klavye açıkken alt sekme çubuğunun konumu (giriş ekranı ve varsa arama alanı).
  3. Aşağı çekip yenileme davranışı (Safari'de ve ana ekran uygulamasında; içerik kaymasın, veri yenilensin).
  4. Ana ekran uygulamasında "PDF paylaş": paylaşım menüsü açılıyor mu, düşüşte PDF görünümü açılıp geri dönülebiliyor mu.
  5. 3B görünümün bellek davranışı: birkaç kez aç/kapa, arka plana alıp dön; sayfa yeniden yüklenmemeli, bağlam kaybında 2B'ye dönüş notu görünmeli.
  6. Arka planda 10+ dk kalıp dönünce gösterge önce "Yeniden bağlanıyor", sonra "Canlı"; rakamlar güncel.
  7. Oturum süresi dolunca giriş ekranına gidiş ve girişten sonra `/oms`'e dönüş (ana ekran uygulaması kapsam dışına çıkınca tarayıcı çubuğu görünür mü).
- [ ] **Step 7: Commit** — `git commit -m "test(monitor): cover the full owner flow end to end"`

---

## Tasarımdan sapmalar

1. **Aşama geçmişi tablosu:** Planlama ekseni için geçmiş zaten var: `event_stage_transitions` (`web/src/db/schema/planning.ts`), yazımı `transitionStage` (`web/src/features/planning/stage-service.ts`). Tek tablo `event_stage_history (axis …)` yerine yalnızca durum ekseni için yeni `event_status_transitions` tablosu eklenir (Task 12); planlama ekseni mevcut tablodan okunur.
2. **Kalp atışı:** Sunucu kalp atışı SSE yorumu (`": ping\n\n"`, `web/src/features/realtime/stream.ts:121`); EventSource yorumları olay olarak iletmez, istemci bekçisi göremez. Adlandırılmış `event: ping` olayına çevrilir (Task 9).
3. **`features/realtime/access.ts` değişmez:** `owner`, yeni `can()` dalıyla `check_in:view` vb. aldığı için akışa zaten bağlanır; yalnızca regresyon testi eklenir (Task 2).
4. **Rota sınırı proxy'de değil:** `web/src/proxy.ts` yalnızca çerez varlığına bakar, rolü bilmez. Yönlendirme `web/src/app/(app)/layout.tsx` içinde (`operationRedirect`) ve operasyon API'lerinde (`/api/check-in`, `/api/reports/organization/[eventId]/pdf`, `/api/site-analytics/live`) 403 ile yapılır.
5. **İmza:** `getEventMonitor(actor, eventId)` yerine depodaki okuma kalıbıyla `getEventMonitor(ex, actor, eventId, now?)` (bkz. `getFinanceOverview(ex, actor, eventId)`, `web/src/features/finance/overview.ts`).
6. **Gelir kırılımında F&B geliri yok:** Gelir yönündeki kategoriler yalnızca `sponsorship` ve `other` (`CATEGORIES_BY_DIRECTION.income`, `web/src/features/finance/constants.ts`). Dilimler: Bilet / Sponsorluk / Diğer (+ Casino payı ayrı dilim).
7. **Satış kanalı alanı yok:** `orders`/`tickets` şemasında kanal sütunu yok (`web/src/db/schema/ticketing.ts`). Rapordaki "kanal" kırılımı = online bilet (online masalar) ve Casino rezervasyonu.
8. **Kategori kırılımı arşivde zaten var:** `ArchiveDetails.categories` (`web/src/db/schema/archive.ts`); yalnızca masa doluluğu (+ konum), kanal, kapı akışı ve aşama süreleri eklenir (Task 16).
9. **No-show beklentisi:** Bugün bir tahmin modeli yok; gerçek arşivlerin ortalama gelmeme oranı (`readHistoricalNoShowRate`) × beklenen kişi; arşiv yoksa yalnızca "henüz gelmeyen" sayısı gösterilir.
10. **Manifest ve ikonlar:** Kök manifest dosya kuralıyla (`web/src/app/manifest.ts`) üretiliyor; OMS manifesti `/oms/manifest.webmanifest` rota işleyicisiyle, ikonlar `next/og` `ImageResponse` ile `/oms/icons/*` altında üretilir (yeni ikon dosyası ya da bağımlılık yok).
11. **Sayfalar veri taşımaz:** Service worker gezinme kabuğunu önbelleğe aldığı için (`web/public/sw-routing.js`) OMS sayfaları veriyi istemcide `/api/oms/*`'den çeker. Rapor için tasarımda olmayan `GET /api/oms/events/[eventId]/report` uç noktası eklenir. Çevrimdışı "son görülen veri" bellekteki (TanStack) son snapshot'tır; kalıcı depoya finansal veri yazılmaz.
12. **Playwright mobil projesi yok:** `web/playwright.config.ts`'e `oms-iphone` eklenir; WebKit kurulu olduğu doğrulanmadığından iPhone 13 emülasyonu Chromium motoruyla koşar (gerçek Safari davranışı Task 18 listesindedir).
13. **Tahsis çerçevesi:** `FloorPlanView` yalnızca tek vurgu stili (`outlinedIds`) ve soluk (`disabledIds`) sunar (`web/src/features/venue/components/floor-plan-view.tsx`); Casino çerçeveli, kapalı masa soluk gösterilir, yeni çizim stili eklenmez.
14. **"Aşamada 7 günden uzun bekleme" yorumu:** Kural yalnızca `on_sale` öncesi aşamalara uygulanır; `on_sale` doğası gereği uzun sürer.
15. **3B ayarları:** Mevcut sahne `shadows`, `preserveDrawingBuffer` (ekran görüntüsü) açık ve `dpr`/`frameloop` belirtmeden çalışıyor (`web/src/features/venue/components/venue-3d-scene.tsx:479`); iPhone kuralları yalnızca yeni `lowPower` kipinde uygulanır, mevcut operasyon ekranları değişmez.
