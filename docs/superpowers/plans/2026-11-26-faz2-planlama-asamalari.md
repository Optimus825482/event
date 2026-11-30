# Planlama Aşamaları, Devir Teslim ve Yerleşim Kilidi (Faz 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Etkinliğe durumdan bağımsız bir planlama aşaması zinciri eklemek (`tanımlandı → yerleşim hazır → personel planı hazır → masalar sınıflandı → casino tahsisi tamam → fiyatlandı → satışta → satış kapalı`), her geçişte sıradaki departmana bildirim göndermek ve satış başladıktan sonra taahhütlü masaların yerleşimini kilitlemek.

**Architecture:** Aşama sözlüğü ve geçiş kuralları saf bir alan modülünde (`src/domain/planning-stage.ts`) tek yerde durur; servis (`src/features/planning/`) bu kuralları yetki (`can/authorize`), önkoşul ve bildirimle birleştirir, etkinlik satırını `FOR UPDATE` ile kilitleyip "beklenen aşama" ile iyimser eşzamanlılık denetimi yapar. Yerleşim kilidi `venue` servisinin önüne takılan bir denetimdir (`planning/layout-lock.ts`); masanın "taahhütlü" sayılma nedenleri bir kaynak listesinden (`COMMITMENT_SOURCES`) gelir — bu fazda yalnızca rezervasyon, Faz 4 (casino tahsisi) ve Faz 6 (bilet) aynı listeye kaynak ekler. Faz 3 ile paralel yürür; ortak dosya kuralları `2026-11-26-faz2-3-paralel-yurutme.md` belgesindedir.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Better Auth, Zod 4, TanStack Query, Vitest, Playwright.

**Spec:** `docs/merit-yeniden-yapilandirma-raporu.md` — Bölüm 1.1 (özellikle "Yerleşim kilidi" kararı), Bölüm 2 (adım 1–9), Bölüm 4.2, Bölüm 6.3 ("Yerleşim kilidi" satırı), Bölüm 8 ("Yerleşim değişikliği" riski). Faz 1 planı (`2026-11-25-departman-yetki-modeli.md`) yetki modelinin son hâlini tanımlar.

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Her şerit kendi worktree'sinde, kendi `TEST_DB_NAME` veritabanıyla çalışır (koordinasyon belgesi, "Yalıtım tarifi"). Ortak `eventflow_test` veritabanında test **koşulmaz**.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa/eylem kodu yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- Arayüz metinleri, hata mesajları, test adları ve kod yorumları Türkçedir; kod tanımlayıcıları İngilizcedir. Departman adları: `Entertainment`, `Food & Beverage`, `Casino`.
- Yetki yalnızca `can/authorize` (`features/auth/policy.ts`) ve `scope.ts` yardımcılarıyla verilir; `actor.role ===` karşılaştırması yazılmaz. Bu faz `policy.ts`, `scope.ts`, `departments.ts`, `nav.ts` dosyalarına **dokunmaz** (Faz 3'ün sahipliğindedir).
- Aşama (`planning_stage`) ile mevcut durum (`status`: draft/published/active/completed/cancelled) bağımsızdır; `status` geçiş kuralları ve `reservation_enabled` anahtarı değişmez.
- Migration: bu fazın **tek** migration'ı `drizzle/0016_faz2_planlama_asamalari.sql`'dir ve yalnızca Task 1'e aittir. Sonraki görevler migration üretmez; ihtiyaç doğarsa görev durur ve entegratöre bildirir. `drizzle/README.md` Kural 1–3 geçerlidir: `ALTER TYPE … ADD VALUE` ile eklenen bildirim türleri hiçbir SQL'de kullanılmaz.
- Paylaşılan test yardımcıları (`tests/helpers/factories.ts`, `tests/helpers/actors.ts`) **değiştirilmez**; bu fazın yardımcıları `tests/helpers/planning.ts` dosyasındadır.
- Bildirimler `insertNotification` ile işlem içinde yazılır, işlem bittikten sonra `publishNotifications` ile yayılır (mevcut düzen, `reviews/service.ts` örneği).
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil.

## Varsayımlar ve açık kararlar

1. **Geçişi kim yapar, bildirim kime gider** — aşağıdaki tablo (Task 1 `STAGE_RULES`). Varsayım: geçişi, o aşamanın işini bitiren departman yapar; yetki, o departmana özgü modülün `edit` fiilidir (modüller departmanlara tekil eşlendiği için ayrıca üyelik denetimi gerekmez). Bildirim sıradaki işin sahibine gider. *En güvenli çünkü:* Faz 1 tavan matrisiyle birebir örtüşür, yeni yetki kavramı getirmez. *Değişirse:* Task 1 (tablo ve testi), Task 2 (yetki ve bildirim testleri).
2. **"Masalar sınıflandı", "Casino tahsisi tamam", "Fiyatlandı" bu fazda elle onaydır, önkoşulsuzdur.** Sınıflandırma/tahsis/fiyat verisi Faz 4–5'te gelir; o fazlar `checkPreconditions`'a kendi kurallarını ekler. *Değişirse:* yalnızca Task 2 `preconditions.ts`.
3. **Geri alma:** yalnızca satış öncesinde (`layout_ready` … `priced`), bir adım geriye, gerekçe zorunlu; yetki ileri geçişle aynı. `on_sale`/`sales_closed` geri alınamaz; `sales_closed → on_sale` "yeniden aç" ayrı bir geçiştir. *En güvenli çünkü:* satış sonrasında aşamanın geri gitmesi kilidi kaldırıp satılmış masaları değiştirilebilir kılardı. *Değişirse:* Task 1 `planTransition`, Task 2, Task 5.
4. **Satışa açma önkoşulu:** etkinlik durumu `published` veya `active` olmalı. Tamamlanmış/iptal edilmiş etkinlikte hiçbir aşama geçişi yapılmaz. *Değişirse:* Task 2 `preconditions.ts`.
5. **Kilidin kapsamı:** kilit `on_sale` ve `sales_closed` aşamalarında etkindir ve yalnızca **taahhütlü** masalara uygulanır (bu fazda: `pending/confirmed/checked_in` rezervasyonu olan masa). Taahhütlü masa silinemez, taşınamaz (x, y, dönüş, kat), etiketi ve masa tipi değiştirilemez, kapasitesi taahhüt edilen kişi sayısının altına indirilemez; kapasite artırma, sabitleme (`isPinned`) ve dekor değişikliği serbesttir; kilitliyken şablon uygulanamaz. Taahhütsüz masalar serbesttir. *En güvenli çünkü:* Bölüm 1.1 "düzeni değiştirilemez" der; konum "masamı bul" sayfasında misafire gösterileceği için taşıma da yasaklanır. *Değişirse:* Task 3 `findLockedChanges` ve testleri, Task 6 editör kuralları.
6. **Personel planı hazır önkoşulu:** etkinlikte en az bir masa grubu bulunmalı. *Değişirse:* Task 2 `preconditions.ts`.
7. **Sanatçı ve organizasyon tipi (Bölüm 4.2 son madde):** sanatçı serbest metin `events.artist_name` (Faz 9'daki sanatçı kaydı bu alanı ilişkiye çevirir); `event_type` serbest metin kalır, çünkü tip listesi belirlenmedi. *Değişirse:* Task 1 (sütun), Task 4.

| Hedef aşama (değer) | Etiket | Geçiren departman | Yetki | Bildirim kitlesi | İleri bildirim türü |
| --- | --- | --- | --- | --- | --- |
| `defined` | Tanımlandı | (etkinlik oluşturma) | — | — | — |
| `layout_ready` | Yerleşim hazır | fnb | `venues:edit` | `fnb` | `venue_layout_completed` |
| `staffing_ready` | Personel planı hazır | fnb | `staff:edit` | `entertainment` | `team_organization_completed` |
| `tables_classified` | Masalar sınıflandı | entertainment | `events:edit` | `casino` | `planning_stage_advanced` |
| `casino_allocated` | Casino tahsisi tamam | casino | `reservations:edit` | `entertainment` | `planning_stage_advanced` |
| `priced` | Fiyatlandı | entertainment | `events:edit` | `entertainment` | `planning_stage_advanced` |
| `on_sale` | Satışta | entertainment | `events:edit` | `all` | `sales_opened` |
| `sales_closed` | Satış kapalı | entertainment | `events:edit` | `all` | `sales_closed` |

Geri alma (`revert`) S aşamasından bir öncekine: yetki `STAGE_RULES[S]`, kitle `STAGE_RULES[S].audience`, tür `planning_stage_reverted`. Yeniden açma (`reopen`) `sales_closed → on_sale`: yetki ve kitle `STAGE_RULES.on_sale`, tür `sales_opened`.

## Review Focus

1. **Eşzamanlı iki geçiş** (çift tıklama, iki sekme, iki departman aynı anda): biri başarılı olur, diğeri "Aşama başka bir kullanıcı tarafından değiştirildi; sayfayı yenileyin" alır; tek geçmiş satırı ve tek bildirim yazılır. (Task 2)
2. **Elle hazırlanmış istek** ile yetkisiz departmanın geçiş yapması (ör. Entertainment'ın "Yerleşim hazır" işaretlemesi) sunucuda `forbidden` döner; düğmenin gizlenmesi yetmez. (Task 2)
3. **Kilidi şablon uygulayarak aşma** (`applyTemplate` tüm masaları değiştirir): kilitliyken reddedilir. (Task 3)
4. **Kilitli aşamada taahhütsüz masa** serbestçe taşınır/silinir; kilit yalnızca taahhütlü masaları dondurur, iptal edilmiş rezervasyon masayı dondurmaz. (Task 3)
5. **Tamamlanmış/iptal edilmiş etkinlikte** aşama değişmez ve bildirim üretilmez. (Task 2)

---

## Paralel yürütme

Bağımlılık grafiği (ok: "önce biter"):

```
T1 ──┬──> T2 ──> T5 ──┐
     ├──> T3 ──> T6 ──┼──> T7
     └──> T4 ─────────┘
```

| Dalga | Görevler (eşzamanlı) | Şerit (worktree) | Önkoşul |
| --- | --- | --- | --- |
| 1 | T1 | f2-a | Koordinasyon Task 0 birleşmiş |
| 2 | T2 ‖ T3 ‖ T4 | f2-a, f2-b, f2-c | T1 `temel` dalına birleşmiş, `faz2/main` ondan açılmış |
| 3 | T5 ‖ T6 | f2-a, f2-b | Dalga 2'nin üçü `faz2/main`'de |
| 4 | T7 | f2-a | Dalga 3 birleşmiş |

Dalga başına en fazla 3 uygulayıcı. Görev → sahip olduğu dosyalar (bir dosya bir dalgada yalnızca bir görevde görünür; "yeni" dosyalar dışında listelenmeyen dosyaya dokunulmaz):

| Görev | Dalga | Sahip olduğu dosyalar |
| --- | --- | --- |
| T1 | 1 | `src/domain/planning-stage.ts` (yeni), `src/db/schema/events.ts`, `src/db/schema/planning.ts` (yeni), `src/db/schema/system.ts`, `src/db/schema/index.ts`, `drizzle/0016_*.sql`, `drizzle/meta/0016_snapshot.json`, `drizzle/meta/_journal.json`, `tests/helpers/planning.ts` (yeni), `tests/domain/planning-stage.test.ts` (yeni), `tests/db/planning-stage.test.ts` (yeni) |
| T2 | 2 | `src/features/planning/{schemas,allowed,preconditions,notify,stage-service,action-defs,actions}.ts` (hepsi yeni), `tests/features/planning/{allowed,notify,stage-service}.test.ts` (yeni) |
| T3 | 2 | `src/features/planning/layout-lock.ts` (yeni), `src/features/venue/service.ts`, `tests/features/planning/layout-lock.test.ts` (yeni), `tests/features/venue/layout-lock-save.test.ts` (yeni) |
| T4 | 2 | `src/features/events/schemas.ts`, `src/features/events/service.ts`, `src/features/events/components/event-form.tsx`, `src/features/events/components/event-detail-parts.tsx`, `tests/features/events/artist.test.ts` (yeni) |
| T5 | 3 | `src/features/planning/view-model.ts` (yeni), `src/features/planning/components/{stage-panel,stage-stepper,revert-dialog}.tsx` (yeni), `tests/features/planning/view-model.test.ts` (yeni) |
| T6 | 3 | `src/features/venue/editor/lock.ts` (yeni), `src/features/venue/components/{venue-editor,canvas-items,properties-panel,table-attributes-section}.tsx`, `src/features/venue/components/editor-commands.ts`, `src/features/venue/editor/store.ts`, `src/app/(app)/events/[id]/venue/page.tsx`, `tests/features/venue/editor-lock.test.ts` (yeni) |
| T7 | 4 | `src/app/(app)/events/[id]/page.tsx`, `src/app/(app)/events/[id]/venue/page.tsx`, `src/app/(app)/events/[id]/team-organization/page.tsx`, `src/app/(app)/reservations/[eventId]/page.tsx`, `src/app/(app)/fnb/page.tsx`, `src/features/events/fnb-list.ts`, `src/features/events/board.ts`, `src/features/events/components/event-board.tsx`, `tests/features/events/fnb-list.test.ts`, `tests/features/events/board.test.ts`, `e2e/planning-stages.spec.ts` (yeni) |

Migration sahipliği: yalnızca T1 (`0016`). T1, Faz 3'ün Task 1'i ile aynı dalgada koşar; `temel` dalına **önce T1** birleşir, Faz 3'ün şema görevi ardından yeniden üretilip `0017` olur (koordinasyon belgesi, "Migration numaralama").

Arayüz sözleşmesi: Dalga 2–3 görevleri yalnızca aşağıdaki Interfaces bloklarında yazan adlara dayanır. Bir görev üretici görev birleşmeden önce başlarsa, sözleşmedeki imzayı `// SÖZLEŞME: TaskN` yorumlu geçici bir tür bildirimiyle karşılar ve birleşmeden önce gerçek içe aktarmayla değiştirir; geçici bildirim commit'te kalmaz.

---

### Task 1: Şema ve aşama sözlüğü

**Files:**
- Create: `src/domain/planning-stage.ts`, `src/db/schema/planning.ts`, `tests/helpers/planning.ts`, `tests/domain/planning-stage.test.ts`, `tests/db/planning-stage.test.ts`
- Modify: `src/db/schema/events.ts`, `src/db/schema/system.ts`, `src/db/schema/index.ts`
- Create (üretilir): `drizzle/0016_faz2_planlama_asamalari.sql`, `drizzle/meta/0016_snapshot.json`; Modify: `drizzle/meta/_journal.json`

**Interfaces:**
- Consumes: `Department` (`features/auth/departments.ts`), `Module` (`features/auth/policy.ts`) — yalnızca `import type`.
- Produces (`src/domain/planning-stage.ts`, saf; veritabanına bağımlı değil):
  - `PLANNING_STAGES = ["defined","layout_ready","staffing_ready","tables_classified","casino_allocated","priced","on_sale","sales_closed"] as const`, `type PlanningStage`
  - `STAGE_LABELS: Record<PlanningStage, string>` — tablodaki etiketler birebir.
  - `STAGE_TRANSITION_KINDS = ["advance","revert","reopen"] as const`, `type StageTransitionKind`
  - `STAGE_NOTIFICATION_TYPES = ["planning_stage_advanced","planning_stage_reverted","sales_opened","sales_closed"] as const`
  - `type StageAudience = "all" | Department`
  - `type StageRule = { department: Department; module: Module; audience: StageAudience; advanceType: "venue_layout_completed" | "team_organization_completed" | "planning_stage_advanced" | "sales_opened" | "sales_closed" }`
  - `STAGE_RULES: Readonly<Record<Exclude<PlanningStage, "defined">, StageRule>>` — tablo birebir.
  - `planTransition(from: PlanningStage, kind: StageTransitionKind): PlanningStage | null`
  - `isLayoutLockedStage(stage: PlanningStage): boolean`
- Produces (şema):
  - `planningStage = pgEnum("planning_stage", PLANNING_STAGES)` (`events.ts`)
  - `events.planningStage`: `planning_stage not null default 'defined'`; `events.stageChangedAt`: `stage_changed_at timestamptz null`; `events.artistName`: `artist_name text null`
  - `eventStageTransitions` (`planning.ts`, tablo `event_stage_transitions`): `id pk`, `event_id uuid not null → events.id on delete cascade`, `from_stage planning_stage not null`, `to_stage planning_stage not null`, `kind text not null` + CHECK `event_stage_transitions_kind_valid` (`kind IN ('advance','revert','reopen')`), `actor_id uuid → users.id on delete set null`, `note text`, `created_at` (`createdOnly()`); index `event_stage_transitions_event_created_idx (event_id, created_at)`.
  - `notificationType` sonuna dört değer: `planning_stage_advanced`, `planning_stage_reverted`, `sales_opened`, `sales_closed`.
  - `index.ts`: `export * from "./planning";`
- Produces (`tests/helpers/planning.ts`): `setStage(ex, eventId: string, stage: PlanningStage): Promise<void>` (doğrudan güncelleme, yalnızca test kurulumu için), `listTransitions(ex, eventId): Promise<(typeof eventStageTransitions.$inferSelect)[]>` (en yeni önce).

- [ ] **Step 1: Başarısız saf testi yaz** (`tests/domain/planning-stage.test.ts`)

```ts
describe("planlama aşamaları", () => {
  it("sözlük ve etiketler sabittir", () => {
    expect(PLANNING_STAGES).toEqual(["defined","layout_ready","staffing_ready","tables_classified","casino_allocated","priced","on_sale","sales_closed"]);
    expect(STAGE_LABELS).toEqual({ defined: "Tanımlandı", layout_ready: "Yerleşim hazır", staffing_ready: "Personel planı hazır",
      tables_classified: "Masalar sınıflandı", casino_allocated: "Casino tahsisi tamam", priced: "Fiyatlandı",
      on_sale: "Satışta", sales_closed: "Satış kapalı" });
  });
  it("kurallar tablodaki gibidir", () => {
    // 7 satırın her biri için { department, module, audience, advanceType } birebir yazılır.
    expect(STAGE_RULES.layout_ready).toEqual({ department: "fnb", module: "venues", audience: "fnb", advanceType: "venue_layout_completed" });
    expect(STAGE_RULES.casino_allocated).toEqual({ department: "casino", module: "reservations", audience: "entertainment", advanceType: "planning_stage_advanced" });
  });
  it.each([
    ["defined","advance","layout_ready"], ["priced","advance","on_sale"], ["on_sale","advance","sales_closed"],
    ["sales_closed","advance",null], ["defined","revert",null], ["layout_ready","revert","defined"],
    ["priced","revert","casino_allocated"], ["on_sale","revert",null], ["sales_closed","revert",null],
    ["sales_closed","reopen","on_sale"], ["priced","reopen",null], ["on_sale","reopen",null],
  ] as const)("planTransition(%s, %s) = %s", (from, kind, to) => expect(planTransition(from, kind)).toBe(to));
  it("kilit yalnızca satışta ve satış kapalıyken", () => {
    expect(PLANNING_STAGES.filter(isLayoutLockedStage)).toEqual(["on_sale", "sales_closed"]);
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/domain/planning-stage.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `src/domain/planning-stage.ts` dosyasını yaz → aynı komut PASS.
- [ ] **Step 4: Başarısız şema testini yaz** (`tests/db/planning-stage.test.ts`, mevcut `tests/db/` düzeniyle)

```ts
it("yeni etkinlik 'defined' aşamasında başlar, stage_changed_at boştur", /* createEvent → planningStage "defined", stageChangedAt null */);
it("geçiş türü yalnızca advance/revert/reopen olabilir", /* kind "skip" → pgErrorCode 23514 */);
it("etkinlik silinince geçiş geçmişi de silinir", /* 1 geçiş satırı → delete events → 0 satır */);
it("artist_name boş bırakılabilir", /* artistName null kabul */);
```

- [ ] **Step 5:** Testi çalıştır → FAIL. Şemayı yaz; `npm run db:generate -- --name faz2_planlama_asamalari`. Üretilen SQL'i oku: `CREATE TYPE "planning_stage"`, üç `ADD COLUMN`, `CREATE TABLE "event_stage_transitions"`, dört `ALTER TYPE "notification_type" ADD VALUE` bulunmalı; eklenen dört değer SQL'de başka yerde **geçmemeli** (README Kural 2). Dosya adı `0016_faz2_planlama_asamalari.sql` değilse (Faz 1 daha fazla migration ürettiyse) entegratöre bildir, numarayı kendin değiştirme.
- [ ] **Step 6:** Şerit veritabanını sıfırdan kur: `npm run db:drop-test && npm test` → tümü yeşil (`tests/scripts/migrate-runtime.test.ts` ve `migration-journal.test.ts` dahil). `npm run typecheck` temiz.
- [ ] **Step 7:** İki commit: önce kod ve testler (`feat(db): planlama aşaması şeması ve sözlüğü`), sonra **yalnızca** `drizzle/` dosyaları (`db: 0016 faz2 planlama aşamaları migration'ı`). Migration commit'i ayrı tutulur ki entegrasyonda gerekirse düşürülüp yeniden üretilebilsin.

---

### Task 2: Aşama servisi ve devir teslim bildirimleri

**Files:**
- Create: `src/features/planning/schemas.ts`, `allowed.ts`, `preconditions.ts`, `notify.ts`, `stage-service.ts`, `action-defs.ts`, `actions.ts`
- Test: `tests/features/planning/allowed.test.ts`, `notify.test.ts`, `stage-service.test.ts`

**Interfaces:**
- Consumes: Task 1 sözlüğü ve şeması; `can`, `authorize` (`policy.ts`); `insertNotification`, `NotificationRow`, `NewNotification` (`notifications/service.ts`); `publishNotifications` (`notifications/publish.ts`); `getEventOrThrow` (`events/service.ts`); `defineAction` ve `DomainError` (`lib/action.ts`); `tests/helpers/actors.ts`.
- Produces:
  - `stageTransitionSchema` (`schemas.ts`): `{ eventId: z.uuid("Geçersiz etkinlik"), expected: z.enum(PLANNING_STAGES, { error: "Geçersiz aşama" }), kind: z.enum(STAGE_TRANSITION_KINDS, { error: "Geçersiz geçiş" }), note: z.string().trim().max(500, "Gerekçe en fazla 500 karakter olabilir").optional() }`; `kind === "revert"` iken boş/eksik `note` → `"Geri alma nedeni gerekli"` (alan: `note`). `type StageTransitionInput`.
  - `type AllowedTransition = { kind: StageTransitionKind; to: PlanningStage }`
  - `allowedTransitions(actor: PolicyActor, stage: PlanningStage, status: EventStatus): AllowedTransition[]` (`allowed.ts`, saf) — `status` `completed`/`cancelled` ise `[]`; sıra: `advance`, `reopen`, `revert`; yetki kuralı "Varsayımlar" tablosu.
  - `checkPreconditions(ex: Db | Tx, event: { id: string; status: EventStatus }, to: PlanningStage): Promise<string[]>` (`preconditions.ts`) — mesajlar birebir: `layout_ready` → `"Yerleşimde en az bir masa olmalı"`; `staffing_ready` → `"En az bir masa grubu oluşturulmalı"`; `on_sale` (ileri ve yeniden açma) → `"Satış yalnızca yayımlanmış ya da aktif etkinlikte açılabilir"`.
  - `buildStageNotification(args: { event: { id: string; name: string }; from: PlanningStage; to: PlanningStage; kind: StageTransitionKind; actorName: string; actorId: string; note?: string }): NewNotification` (`notify.ts`, saf).
  - `transitionStage(db: Db, actor: Actor, input: StageTransitionInput): Promise<{ eventId: string; stage: PlanningStage; notification: NotificationRow }>` (`stage-service.ts`)
  - `type StageHistoryItem = { id: string; from: PlanningStage; to: PlanningStage; kind: StageTransitionKind; actorName: string | null; note: string | null; at: string }`
  - `type PlanningState = { eventId: string; eventName: string; stage: PlanningStage; stageChangedAt: string | null; history: StageHistoryItem[]; allowed: AllowedTransition[]; blockers: string[] }` — `history` en yeni önce, en fazla 20; `blockers` = bir sonraki `advance` hedefinin karşılanmamış önkoşulları (aktörün yetkisinden bağımsız).
  - `getPlanningState(ex: Db | Tx, actor: Actor, eventId: string): Promise<PlanningState>` — `events:view` ister; etkinlik yoksa `not_found`.
  - `planningActionDefs.transition` (kapı `events:view`; asıl yetki serviste) ve `actions.ts`: `export const transitionStageAction` (handler, işlem bittikten sonra `publishNotifications([notification])` çağırır, `{ eventId, stage }` döner).

Bildirim metni (`buildStageNotification`, birebir):
- `advance`/`reopen`: başlık `` `${STAGE_LABELS[to]}: ${event.name}` ``, mesaj `` `${actorName}, "${event.name}" etkinliğini "${STAGE_LABELS[to]}" aşamasına taşıdı.` ``
- `revert`: başlık `` `Aşama geri alındı: ${event.name}` ``, mesaj `` `${actorName}, "${event.name}" etkinliğini "${STAGE_LABELS[from]}" aşamasından "${STAGE_LABELS[to]}" aşamasına geri aldı. Neden: ${note}` ``
- tür: `advance` → `STAGE_RULES[to].advanceType`; `reopen` → `sales_opened`; `revert` → `planning_stage_reverted`. Kitle: `advance`/`reopen` → `STAGE_RULES[to].audience`; `revert` → `STAGE_RULES[from].audience`. Öncelik: `to` `on_sale`/`sales_closed` ya da `kind` `revert`/`reopen` ise `"high"`, diğerleri `"medium"`. `eventId`, `createdById: actorId`, `actionUrl: /events/${event.id}`, `metadata: { from, to, kind }`.

`transitionStage` sırası (tek işlem): etkinliği `FOR UPDATE` ile kilitle (yoksa `not_found` "Etkinlik bulunamadı") → `status` `completed`/`cancelled` ise `conflict` "Tamamlanmış veya iptal edilmiş etkinliğin aşaması değiştirilemez" → `planningStage !== expected` ise `conflict` "Aşama başka bir kullanıcı tarafından değiştirildi; sayfayı yenileyin" → `planTransition` `null` ise `invalid` "Bu aşama geçişi yapılamaz" → yetki (`authorize`) → `advance`/`reopen` için önkoşullar; boş değilse `conflict` (mesajlar `" "` ile birleşik) → `events` güncelle (`planningStage`, `stageChangedAt = now`, `updatedAt`) → geçiş satırı → bildirim satırı. Yetki denetimi önkoşuldan önce gelir: yetkisiz aktör önkoşul mesajını görmez.

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// allowed.test.ts
it("F&B yöneticisi tanımlı etkinlikte yalnızca yerleşimi hazır işaretler", () =>
  expect(allowedTransitions(managerActor("fnb"), "defined", "draft")).toEqual([{ kind: "advance", to: "layout_ready" }]));
it("Entertainment yöneticisi tanımlı etkinlikte geçiş yapamaz", () =>
  expect(allowedTransitions(managerActor("entertainment"), "defined", "draft")).toEqual([]));
it("admin personel planı hazırken ileri ve geri gidebilir", () =>
  expect(allowedTransitions(adminActor(), "staffing_ready", "published")).toEqual([
    { kind: "advance", to: "tables_classified" }, { kind: "revert", to: "layout_ready" }]));
it("satış kapalıyken Entertainment yeniden açar, geri alamaz", () =>
  expect(allowedTransitions(managerActor("entertainment"), "sales_closed", "active")).toEqual([{ kind: "reopen", to: "on_sale" }]));
it("casino kullanıcısı izin satırı olmadan tahsisi tamamlayamaz, edit izniyle tamamlar", () => {
  expect(allowedTransitions(memberActor("casino", { reservations: "v---" }), "tables_classified", "draft")).toEqual([]);
  expect(allowedTransitions(memberActor("casino", { reservations: "v-e-" }), "tables_classified", "draft")).toEqual([{ kind: "advance", to: "casino_allocated" }]);
});
it("iptal edilmiş etkinlikte hiçbir geçiş yoktur", () => expect(allowedTransitions(adminActor(), "priced", "cancelled")).toEqual([]));

// notify.test.ts — üç örnek: layout_ready ileri (tür venue_layout_completed, kitle fnb, öncelik medium, başlık
// "Yerleşim hazır: Yılbaşı Galası"), staffing_ready'den geri (tür planning_stage_reverted, kitle entertainment,
// mesaj "... "Personel planı hazır" aşamasından "Yerleşim hazır" aşamasına geri aldı. Neden: Masa sayısı değişti"),
// reopen (tür sales_opened, kitle all, öncelik high). metadata { from, to, kind } birebir.
```

- [ ] **Step 2:** `npx vitest run tests/features/planning/allowed.test.ts tests/features/planning/notify.test.ts` → FAIL; `schemas.ts`, `allowed.ts`, `notify.ts` yaz → PASS.
- [ ] **Step 3: Başarısız servis testlerini yaz** (`stage-service.test.ts`, DB; aktörler `persistActor` ile)

```ts
it("F&B yöneticisi yerleşimi hazır işaretler; tek geçmiş satırı ve F&B kitleli tek bildirim", /* 1 masalı etkinlik →
  stage "layout_ready"; listTransitions 1 satır { from:"defined", to:"layout_ready", kind:"advance" };
  notifications 1 satır { type:"venue_layout_completed", audience:"fnb", eventId } */);
it("Entertainment yöneticisi yerleşimi hazır işaretleyemez", /* ForbiddenError; stage "defined"; 0 bildirim, 0 geçiş */);
it("masasız etkinlikte yerleşim hazır → conflict 'Yerleşimde en az bir masa olmalı'");
it("yetkisiz aktör önkoşul mesajı görmez", /* masasız etkinlik + managerActor("casino") → ForbiddenError (conflict değil) */);
it("beklenen aşama güncel değilse conflict ve hiçbir şey yazılmaz", /* setStage layout_ready; expected "defined" → conflict
  "Aşama başka bir kullanıcı tarafından değiştirildi; sayfayı yenileyin" */);
it("eşzamanlı iki ilerletme: biri başarılı, diğeri conflict; tek bildirim", /* Promise.allSettled iki çağrı → 1 fulfilled, 1 rejected; 1 bildirim */);
it("geri alma nedeni zorunlu", /* stageTransitionSchema.safeParse({ kind:"revert", note:"  " }) → hata "Geri alma nedeni gerekli" */);
it("geri alma önceki aşamaya döner, bildirim geri alınan aşamanın kitlesine gider", /* staffing_ready → revert by fnb →
  layout_ready; bildirim { type:"planning_stage_reverted", audience:"entertainment" }; geçiş note "Masa sayısı değişti" */);
it("satıştaki etkinlik geri alınamaz → invalid 'Bu aşama geçişi yapılamaz'");
it("taslak etkinlikte satış açılamaz → conflict 'Satış yalnızca yayımlanmış ya da aktif etkinlikte açılabilir'");
it("iptal edilmiş etkinlikte aşama değişmez → conflict; bildirim yok");
it("satış kapalıyken yeniden açma: on_sale, herkese sales_opened");
it("personel planı hazır önkoşulu: masa grubu yoksa conflict 'En az bir masa grubu oluşturulmalı'");
it("getPlanningState: geçmiş en yeni önce, aktörün izinli geçişleri ve engeller", /* fnb yöneticisi, masasız etkinlik →
  allowed [{advance, layout_ready}], blockers ["Yerleşimde en az bir masa olmalı"]; noAccessActor → ForbiddenError */);
it("eylem: başarılı geçişte bildirim yayılır", /* createAction test bağımlılığıyla; publish sahte → 1 çağrı, audience "fnb" */);
```

- [ ] **Step 4:** Çalıştır → FAIL. `preconditions.ts`, `stage-service.ts`, `action-defs.ts`, `actions.ts` yaz → PASS.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(planning): aşama geçişleri ve devir teslim bildirimleri`

---

### Task 3: Yerleşim kilidi

**Files:**
- Create: `src/features/planning/layout-lock.ts`
- Modify: `src/features/venue/service.ts` (`saveLayout`, `applyVenueTemplate`, `getVenueLayout`, `VenueLayout` türü)
- Test: `tests/features/planning/layout-lock.test.ts`, `tests/features/venue/layout-lock-save.test.ts`

**Interfaces:**
- Consumes: Task 1 `isLayoutLockedStage`, `events.planningStage`; `lockEditableEvent` (`venue/layout-core.ts`, değiştirilmez — dönen `EventRow` artık `planningStage` taşır); `reservations` tablosu.
- Produces (`layout-lock.ts`):
  - `type CommitmentReason = "reservation" | "casino_allocation" | "ticket"`
  - `type CommitmentRow = { tableId: string; reason: CommitmentReason; seats: number }`
  - `type CommitmentSource = (ex: Db | Tx, eventId: string) => Promise<CommitmentRow[]>`
  - `reservationCommitments: CommitmentSource` — durumu `pending|confirmed|checked_in` olan rezervasyonlar, `seats = guest_count`.
  - `COMMITMENT_SOURCES: readonly CommitmentSource[] = [reservationCommitments]` — Faz 4 `casino_allocation`, Faz 6 `ticket` kaynağını bu diziye ekler; başka değişiklik gerekmez.
  - `type TableCommitment = { tableId: string; reasons: CommitmentReason[]; minCapacity: number }` (`minCapacity` = kaynaklardaki `seats` toplamı, `reasons` tekil ve sıralı)
  - `loadCommitments(ex: Db | Tx, eventId: string): Promise<Map<string, TableCommitment>>`
  - `type LockTableSnapshot = { id: string; label: string; capacity: number; x: number; y: number; rotation: number; floor: number; tableTypeId: string | null }`
  - `type LockTableInput = Partial<LockTableSnapshot> & { id?: string }` (`TableInput`'un alt kümesi; kimliksiz girdi yeni masadır)
  - `type LockedChangeKind = "deleted" | "moved" | "relabeled" | "capacity_below_committed" | "floor_changed" | "type_changed"`
  - `type LockedChange = { tableId: string; label: string; change: LockedChangeKind }`
  - `findLockedChanges(current: readonly LockTableSnapshot[], next: readonly LockTableInput[], commitments: ReadonlyMap<string, TableCommitment>): LockedChange[]` (saf) — yalnızca taahhütlü masalar; `moved` = x veya y farkı > 0.5 ya da dönüş farkı (360 mod) > 0.5; sonuç etikete göre sıralı.
  - `assertLayoutChangeAllowed(tx: Tx, event: { id: string; planningStage: PlanningStage }, next: readonly LockTableInput[]): Promise<void>` — kilitli değilse hiçbir şey yapmaz; değişiklik varsa `DomainError("conflict", ...)`.
  - `assertTemplateApplyAllowed(event: { planningStage: PlanningStage }): void` — kilitliyse `conflict` "Satış başladıktan sonra şablon uygulanamaz".
  - `frozenTableIds(ex: Db | Tx, event: { id: string; planningStage: PlanningStage }): Promise<string[]>` — kilitli değilse `[]`.
  - `VenueLayout` (venue/service.ts) iki alan kazanır: `layoutLocked: boolean`, `frozenTableIds: string[]`. Mevcut `lockedTableIds` (kullanımdaki masalar) aynı anlamda kalır.

Hata mesajı (birebir): `` `Satış başladı; bileti satılmış, rezervasyonu yapılmış ya da Casino'ya ayrılmış masalar değiştirilemez: ${labels}. Hiçbir değişiklik kaydedilmedi.` `` — `labels` tekil etiketlerin sıralı, `", "` ile birleşimi (ör. `A1, B3`).

Bağlantı: `saveLayout` işleminde `lockEditableEvent`'ten hemen sonra, `writeLayout`'tan önce `assertLayoutChangeAllowed(tx, event, input.tables)`; `applyVenueTemplate` işleminde etkinlik kilitlendikten sonra `assertTemplateApplyAllowed(event)`. `layout-core.ts` bu görevde **değiştirilmez** (Faz 3 Task 4'ün sahipliğindedir).

- [ ] **Step 1: Başarısız saf testi yaz** (`layout-lock.test.ts`, ilk `describe`)

```ts
const A1 = { id: "a1", label: "A1", capacity: 8, x: 100, y: 100, rotation: 0, floor: 1, tableTypeId: "t1" };
const B1 = { ...A1, id: "b1", label: "B1" };
const committed = new Map([["a1", { tableId: "a1", reasons: ["reservation"], minCapacity: 6 }]]);
it.each([
  ["silme", [B1], [{ tableId: "a1", label: "A1", change: "deleted" }]],
  ["taşıma", [{ ...A1, x: 140 }, B1], [{ tableId: "a1", label: "A1", change: "moved" }]],
  ["dönüş", [{ ...A1, rotation: 90 }, B1], [{ tableId: "a1", label: "A1", change: "moved" }]],
  ["tam tur dönüş taşıma sayılmaz", [{ ...A1, rotation: 360 }, B1], []],
  ["etiket", [{ ...A1, label: "A9" }, B1], [{ tableId: "a1", label: "A1", change: "relabeled" }]],
  ["kapasite taahhüdün altına", [{ ...A1, capacity: 5 }, B1], [{ tableId: "a1", label: "A1", change: "capacity_below_committed" }]],
  ["kapasite artırma serbest", [{ ...A1, capacity: 10 }, B1], []],
  ["kat", [{ ...A1, floor: 2 }, B1], [{ tableId: "a1", label: "A1", change: "floor_changed" }]],
  ["tip", [{ ...A1, tableTypeId: "t2" }, B1], [{ tableId: "a1", label: "A1", change: "type_changed" }]],
  ["taahhütsüz masa silinir", [A1], []],
  ["yeni masa", [A1, B1, { label: "C1", capacity: 4 }], []],
])("%s", (_, next, expected) => expect(findLockedChanges([A1, B1], next, committed)).toEqual(expected));
```

- [ ] **Step 2:** Çalıştır → FAIL; `findLockedChanges` ve türleri yaz → PASS.
- [ ] **Step 3: Başarısız DB testlerini yaz** (`layout-lock.test.ts` ikinci `describe` + `layout-lock-save.test.ts`; aktör `managerActor("fnb")`)

```ts
it("loadCommitments: iptal edilmiş rezervasyon masayı dondurmaz", /* A1 confirmed (6 kişi), B1 cancelled → yalnızca a1, minCapacity 6 */);
it("satıştayken rezerve masayı taşıma reddedilir; hiçbir değişiklik yazılmaz", /* setStage on_sale; A1 x+40 ve B1 x+40 birlikte →
  conflict mesajı birebir "…değiştirilemez: A1. Hiçbir değişiklik kaydedilmedi."; B1 konumu da değişmemiş */);
it("satıştayken taahhütsüz masa taşınır ve silinir", /* B1 taşınır sonra silinir → ok */);
it("fiyatlandı aşamasında rezerve masa taşınabilir", /* setStage priced; A1 x+40 → ok */);
it("satıştayken rezerve masanın sabitlemesi değiştirilebilir", /* isPinned true → ok */);
it("satış kapalıyken de kilit sürer", /* setStage sales_closed; A1 etiket → conflict */);
it("satıştayken şablon uygulanamaz", /* applyVenueTemplate → conflict "Satış başladıktan sonra şablon uygulanamaz" */);
it("getVenueLayout kilit bilgisini döner", /* on_sale → layoutLocked true, frozenTableIds ["a1" gerçek id]; priced → false, [] */);
```

- [ ] **Step 4:** Çalıştır → FAIL. `reservationCommitments`, `loadCommitments`, `assertLayoutChangeAllowed`, `assertTemplateApplyAllowed`, `frozenTableIds` yaz; `venue/service.ts`'i bağla → PASS. Mevcut venue testleri (`tests/features/venue/*`) değişmeden yeşil.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(planning): satış başladıktan sonra taahhütlü masaların yerleşim kilidi`

---

### Task 4: Etkinliğe sanatçı alanı

**Files:**
- Modify: `src/features/events/schemas.ts`, `src/features/events/service.ts`, `src/features/events/components/event-form.tsx`, `src/features/events/components/event-detail-parts.tsx`
- Test: `tests/features/events/artist.test.ts`

**Interfaces:**
- Consumes: Task 1 `events.artistName`.
- Produces: `createEventSchema` ve `updateEventSchema` alanı `artistName`: boş/boşluk metin → `null`; en fazla 200 karakter, hata `"Sanatçı adı en fazla 200 karakter olabilir"`; isteğe bağlı. `createEvent`/`updateEvent` değeri yazar (güncellemede alan verilmezse mevcut değer korunur). `getEvent` dönüşü `artistName: string | null` taşır.

- [ ] **Step 1: Başarısız testi yaz**

```ts
it("sanatçı adıyla etkinlik oluşturulur", /* managerActor("entertainment"), artistName "  Sezen Aksu " → "Sezen Aksu" */);
it("boş sanatçı adı null kaydedilir");
it("201 karakter reddedilir", /* safeParse → "Sanatçı adı en fazla 200 karakter olabilir" */);
it("güncellemede alan verilmezse sanatçı korunur");
```

- [ ] **Step 2:** Çalıştır → FAIL; şema ve servis değişikliği → PASS.
- [ ] **Step 3:** Formda "Sanatçı" alanı (etiket `Sanatçı`, yer tutucu `Örn. Sanatçı veya grup adı`), ayrıntı sayfasında doluysa "Sanatçı: …" satırı. Mevcut form düzeni ve bileşenleri kullanılır.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(events): sanatçı alanı`

---

### Task 5: Aşama paneli arayüzü

**Files:**
- Create: `src/features/planning/view-model.ts`, `src/features/planning/components/stage-panel.tsx`, `stage-stepper.tsx`, `revert-dialog.tsx`
- Test: `tests/features/planning/view-model.test.ts`

**Interfaces:**
- Consumes: Task 2 `PlanningState`, `AllowedTransition`, `transitionStageAction`; Task 1 `STAGE_LABELS`, `STAGE_RULES`, `PLANNING_STAGES`; `DEPARTMENT_LABELS`.
- Produces:
  - `type StepView = { stage: PlanningStage; label: string; department: string | null; status: "done" | "current" | "upcoming" }` — `department`: `defined` için `null`, diğerleri `DEPARTMENT_LABELS[STAGE_RULES[s].department]`.
  - `stageSteps(stage: PlanningStage): StepView[]` (8 öğe, sıra `PLANNING_STAGES`).
  - `type ActionButton = { kind: StageTransitionKind; to: PlanningStage; label: string; confirm: string | null; needsNote: boolean }`
  - `actionButtons(state: PlanningState): ActionButton[]` — etiketler: `advance` → `` `${STAGE_LABELS[to]} olarak işaretle` `` (istisna: `on_sale` → `"Satışı aç"`, `sales_closed` → `"Satışı kapat"`); `reopen` → `"Satışı yeniden aç"`; `revert` → `"Geri al"` (`needsNote: true`). `confirm`: `on_sale` → `"Satış açılınca rezervasyonlu masaların yerleşimi kilitlenir. Devam edilsin mi?"`, `sales_closed` → `"Online satış kapatılsın mı?"`, diğerleri `null`. `blockers` doluysa `advance` düğmesi yine gösterilir, panel engelleri düğmenin üstünde listeler; tıklanırsa sunucu mesajı toast olarak çıkar (tek doğruluk kaynağı sunucudur).
  - `<PlanningStagePanel state={PlanningState} compact?: boolean />` (istemci bileşeni): adım çubuğu, son 5 geçmiş kaydı ("Ayşe K. · Yerleşim hazır · 26 Kas 14:05", geri almada neden), engeller listesi, düğmeler. Başarıda `router.refresh()`; hata koduna göre mesaj toast'u. `compact` yalnızca adım çubuğu + düğmeler.

- [ ] **Step 1: Başarısız testi yaz**

```ts
it("stageSteps: fiyatlandı aşamasında beş adım tamam, biri güncel, ikisi bekliyor", () => {
  const s = stageSteps("casino_allocated");
  expect(s.map((x) => x.status)).toEqual(["done","done","done","done","current","upcoming","upcoming","upcoming"]);
  expect(s[4]).toEqual({ stage: "casino_allocated", label: "Casino tahsisi tamam", department: "Casino", status: "current" });
  expect(s[0]?.department).toBeNull();
});
it("actionButtons: satış öncesi ileri + geri, onay metinleri", /* allowed [{advance,on_sale},{revert,casino_allocated}] →
  [{ label:"Satışı aç", confirm:"Satış açılınca…", needsNote:false }, { label:"Geri al", needsNote:true, confirm:null }] */);
it("actionButtons: izinli geçiş yoksa boş");
```

- [ ] **Step 2:** Çalıştır → FAIL; `view-model.ts` yaz → PASS.
- [ ] **Step 3:** Bileşenleri yaz (mevcut `components/ui` düğme, iletişim kutusu ve toast bileşenleri; yeni tasarım dili yok). Geri alma iletişim kutusu: başlık "Aşamayı geri al", alan "Neden" (zorunlu, en fazla 500), düğme "Geri al". 375px genişlikte adım çubuğu yatay kaydırılır, sayfa taşmaz.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil (tarayıcı doğrulaması Task 7'de). Commit: `feat(planning): aşama paneli`

---

### Task 6: Yerleşim editöründe kilit görünümü

**Files:**
- Create: `src/features/venue/editor/lock.ts`
- Modify: `src/features/venue/components/venue-editor.tsx`, `canvas-items.tsx`, `properties-panel.tsx`, `table-attributes-section.tsx`, `editor-commands.ts`, `src/features/venue/editor/store.ts` (`deleteSelection` donmuş anahtarları atlar), `src/app/(app)/events/[id]/venue/page.tsx`
- Test: `tests/features/venue/editor-lock.test.ts`

**Interfaces:**
- Consumes: Task 3 `VenueLayout.layoutLocked`, `VenueLayout.frozenTableIds`.
- Produces (`editor/lock.ts`, saf):
  - `type EditorLock = { locked: boolean; frozen: ReadonlySet<string> }`; `editorLock(layout: Pick<VenueLayout, "layoutLocked" | "frozenTableIds">): EditorLock`
  - `isFrozen(lock: EditorLock, tableId: string): boolean`
  - `partitionDeletion(lock: EditorLock, ids: readonly string[]): { allowed: string[]; blocked: string[] }`
  - `frozenFieldNames: readonly ["label", "floor", "tableTypeId"]` — panelde salt-okunur alanlar; kapasite düşürme sınırı sunucu doğrulamasıdır (istemci yalnızca bilgi verir).
  - `movableKeys(lock: EditorLock, tables: readonly { key: string; id?: string; isPinned: boolean }[], keys: readonly string[]): string[]` — taşıma/hizalama komutları için: sabitlenmiş **veya** donmuş masalar çıkarılır.
- `VenueEditor` yeni prop'u: `lock: EditorLock`. Sayfa (`events/[id]/venue/page.tsx`) `editorLock(layout)` ile geçirir. `runDelete(store, notify, lock)` ve taşıyan komutlar (`runAutoAlign`, `runSnapToCells`, `runSpacing`, `runCenterHorizontally`) `lock` parametresi alır; donmuş masa editörde "fiilen sabitlenmiş" sayılır, sabitlemeyi kaldırmak onu taşınabilir yapmaz.

Davranış: donmuş masa sürüklenemez ve döndürülemez (`draggable={false}`, dönüş tutamacı gizli), üzerinde kilit simgesi ve `title="Satılmış ya da rezerve masa: konumu ve etiketi değiştirilemez"`; silme komutu donmuşları atlar ve en az biri atlandıysa bildirim "Satılmış ya da rezerve masalar silinemez: A1"; özellik panelinde `frozenFieldNames` alanları devre dışı. Kilitliyken şablon uygula düğmesi devre dışı, ipucu "Satış başladıktan sonra şablon uygulanamaz". Editör en üstünde kilitliyken bilgi şeridi: "Satış başladı: rezervasyonlu masalar kilitli."

- [ ] **Step 1: Başarısız testi yaz**

```ts
it("partitionDeletion donmuş masaları ayırır", () =>
  expect(partitionDeletion(editorLock({ layoutLocked: true, frozenTableIds: ["a"] }), ["a", "b"])).toEqual({ allowed: ["b"], blocked: ["a"] }));
it("kilit yokken hiçbir masa donmuş değildir", () =>
  expect(isFrozen(editorLock({ layoutLocked: false, frozenTableIds: [] }), "a")).toBe(false));
it("movableKeys sabitlenmiş ve donmuş masaları çıkarır", /* a donmuş, b sabitli, c serbest → ["c"] */);
it("silme komutu donmuş masayı taslaktan çıkarmaz", /* runDelete(store, notify, lock): A1 kalır, B1 silinir, notify("error", "Satılmış ya da rezerve masalar silinemez: A1") */);
```

- [ ] **Step 2:** Çalıştır → FAIL; `lock.ts` ve `editor-commands.ts` değişikliği → PASS.
- [ ] **Step 3:** Bileşenleri güncelle.
- [ ] **Step 4:** Tarayıcıda doğrula (şerit dev sunucusu, `managerActor("fnb")` karşılığı kullanıcı; etkinlik `on_sale`, A1 rezervasyonlu — kurulum SQL'i değil uygulama üzerinden ya da `tests/helpers/planning.ts`'in `setStage`'i ile dev veritabanında): A1 sürüklenmiyor, Delete ile silinmiyor ve toast çıkıyor; B1 sürüklenip kaydediliyor; etiket alanı A1'de devre dışı.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(venue): editörde yerleşim kilidi`

---

### Task 7: Bağlama, listeler ve uçtan uca doğrulama

**Files:**
- Modify: `src/app/(app)/events/[id]/page.tsx`, `src/app/(app)/events/[id]/venue/page.tsx`, `src/app/(app)/events/[id]/team-organization/page.tsx`, `src/app/(app)/reservations/[eventId]/page.tsx`, `src/app/(app)/fnb/page.tsx`, `src/features/events/fnb-list.ts`, `src/features/events/board.ts`, `src/features/events/components/event-board.tsx`
- Test: `tests/features/events/fnb-list.test.ts`, `tests/features/events/board.test.ts`; Create: `e2e/planning-stages.spec.ts`

**Interfaces:**
- Consumes: Task 2 `getPlanningState`; Task 5 `<PlanningStagePanel>`; Task 1 `STAGE_LABELS`.
- Produces: `listEventsForFnb` satırı `planningStage: PlanningStage` kazanır; Entertainment panosu (`board.ts`) satırı `planningStage: PlanningStage` kazanır.

Yerleşim: etkinlik ayrıntısı (`/events/[id]`) tam panel; yerleşim sayfası, ekip organizasyonu sayfası ve rezervasyon sayfası `compact` panel (sayfa başlığının altında). `/fnb` ve Entertainment panosu satırlarında aşama rozeti (`STAGE_LABELS`). Panel, aktör `events:view` sahibi değilse render edilmez (tüm departmanlarda var; savunma amaçlı).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("listEventsForFnb aşamayı döner", /* setStage layout_ready → satır planningStage "layout_ready" */);
it("Entertainment panosu aşamayı döner");
```

- [ ] **Step 2:** Çalıştır → FAIL; sorguları ve sayfaları güncelle → PASS.
- [ ] **Step 3:** `e2e/planning-stages.spec.ts` (şerit E2E portu/veritabanı): admin üç kullanıcı oluşturur (Entertainment Yönetici, F&B Yönetici, Casino Yönetici); F&B yerleşimi kaydeder ve "Yerleşim hazır olarak işaretle"; F&B bildirim zili 1 artar, Entertainment'ınki artmaz; F&B ekip organizasyonundan "Personel planı hazır" → Entertainment zili 1 artar; Entertainment "Masalar sınıflandı" → Casino "Casino tahsisi tamam" → Entertainment "Fiyatlandı", etkinliği yayımlar, "Satışı aç" (onay) → F&B yerleşim sayfasında rezervasyonlu masa kilitli görünür, taşınamaz.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test && npm run test:e2e -- e2e/planning-stages.spec.ts` → yeşil. Tarayıcıda 375px genişlikte etkinlik ayrıntısı ve `/fnb` taşmıyor.
- [ ] **Step 5:** Commit: `feat(planning): aşama panelini sayfalara bağla`

---

## Kapsam dışı

Masa kategorisi, satılabilir sandalye, casino tahsis ekranı (Faz 4; bu faz yalnızca onay adımını ve kilit kaynağı sözleşmesini sağlar), finans/tavsiye fiyat (Faz 5), bilet ve satış API'si (Faz 6–7), herkese açık canlı akış, organizasyon tipi listesi, sanatçı kaydı tablosu (Faz 9), yeni gerçek zamanlı olay türü (aşama değişikliği `notification.created` ile duyurulur).

## Self-review notları

- Spec kapsamı: §4.2 zincir → Task 1/2; bildirimler → Task 2; yerleşim kilidi → Task 3/6; sanatçı/tip → Task 4 + Varsayım 7; §1.1 kilit kararı → Varsayım 5; §8 yerleşim riski → Review Focus 3–4.
- Tür tutarlılığı: `PlanningStage`, `StageTransitionKind`, `PlanningState`, `AllowedTransition`, `VenueLayout.frozenTableIds` adları tüm görevlerde aynı.
- Review Focus 1 → Task 2 eşzamanlılık testi; 2 → Task 2 yetki testi; 3 → Task 3 şablon testi; 4 → Task 3 taahhütsüz/iptal testi; 5 → Task 2 iptal testi.
