# F&B Ekip Modülü, Hiyerarşik Değerlendirme ve Loca Personeli (Faz 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ekip Lideri modülünü Food & Beverage altına taşımak (`/leader/*` → `/fnb/team/*`), değerlendirme yetkisini yalnızca ekip liderinden kaptan / şef-süpervizör / kısım sorumlusu hiyerarşisine genişletmek, kısa değerlendirme formunu eklemek (mevcut veriler korunarak), loca personelini ayrı bir akışla yönetmek ve geçmiş değerlendirmeleri personel planlamasında göstermek.

**Architecture:** "Kim kimi değerlendirebilir" sorusu tek bir modülde (`features/reviews/authority.ts`) veritabanındaki hiyerarşiden (ekip lideri, masa grubu süpervizörü, etkinlik kısım sorumlusu) hesaplanır; politika (`can`) yalnızca "aktörün personel kimliği bu hedefin değerlendirici kümesinde mi" sorusunu yanıtlar (`PolicyResource.reviewerStaffIds`). Geçiş Faz 1'deki "strangler" düzeniyle yapılır: yeni kaynak alanı önce eskisinin yanına eklenir, servisler taşınır, en son `teamLeaderStaffId` silinir. Kısa form ayrı bir saf modül ve ayrı bir servis dosyasıdır; aynı tabloya `form_kind` ile yazar. Faz 2 ile paralel yürür; ortak dosya kuralları `2026-11-26-faz2-3-paralel-yurutme.md` belgesindedir.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Better Auth, Zod 4, TanStack Query, Vitest, Playwright.

**Spec:** `docs/merit-yeniden-yapilandirma-raporu.md` — Bölüm 1.1, Bölüm 2 (adım 3, 4, 14), Bölüm 4.1 (son madde: `leader` kademeleri), Bölüm 4.4 (tamamı). Faz 1 planı (`2026-11-25-departman-yetki-modeli.md`) Task 3 (değerlendirme kapsamı), Task 8 (menü) ve Global Constraints.

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Her şerit kendi worktree'sinde, kendi `TEST_DB_NAME` veritabanıyla çalışır (koordinasyon belgesi, "Yalıtım tarifi"). Ortak `eventflow_test` veritabanında test **koşulmaz**.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa, `redirects()` ve eylem kodu yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- Arayüz metinleri, hata mesajları, test adları ve kod yorumları Türkçedir; kod tanımlayıcıları ve URL'ler İngilizcedir.
- Bu faz `policy.ts`, `scope.ts`, `nav.ts`, `next.config.ts` dosyalarının **tek sahibidir**; Faz 2 bunlara dokunmaz. Buna karşılık bu faz `src/db/schema/{events,system,index}.ts`, `src/features/notifications/**`, `src/features/realtime/**`, `src/features/venue/service.ts`, `src/features/events/**` ve `src/app/(app)/events/**` dosyalarına **dokunmaz** (Faz 2'nin).
- Yeni bildirim türü eklenmez; değerlendirme bildirimleri mevcut `staff_review_completed` / `staff_review_updated` türlerini kullanır.
- Değerlendirme yetkisi F&B'nin `reviews` modülüdür; F&B yöneticisi/asistanı ve admin etkinlikteki herkesi değerlendirebilir (Faz 1 kuralı). Kendi kendini değerlendirme her dayanakta yasaktır.
- Migration: bu fazın **tek** migration'ı `drizzle/0017_faz3_fnb_degerlendirme.sql`'dir ve yalnızca Task 1'e aittir; `temel` dalında Faz 2'nin `0016`'inden **sonra** yeniden üretilir. Sonraki görevler migration üretmez.
- Mevcut değerlendirme satırları korunur: eski satırlar `form_kind = 'full'` olur, puanları yeniden hesaplanmaz.
- Paylaşılan test yardımcıları (`tests/helpers/factories.ts`, `tests/helpers/actors.ts`) **değiştirilmez**; bu fazın yardımcıları `tests/helpers/fnb.ts` dosyasındadır.
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil.

## Varsayımlar ve açık kararlar

1. **Hiyerarşinin anlamı (değerlendirme dayanakları).** R, X'i E etkinliğinde şu dayanaklardan biriyle değerlendirebilir (X ≠ R):
   - `captain` (kaptan): R, E'deki etkin bir ekibin lideridir ve X o ekibin üyesidir (bugünkü kural).
   - `supervisor` (şef/süpervizör): R, E'deki bir masa grubunun süpervizörüdür ve X ya o grubun ekibinin üyesi, ya o ekibin lideri (kaptanı), ya da o grubun bir masasına atanmış personeldir.
   - `section_head` (kısım sorumlusu): R, E için kısım sorumlusu olarak atanmıştır; X E'deki herhangi bir personeldir.
   Kaptan süpervizörü, süpervizör kısım sorumlusunu değerlendiremez (hiyerarşi yukarıdan aşağıya). *En güvenli çünkü:* Bölüm 2 adım 3'teki zinciri ve §4.4'teki mevcut tabloları birebir izler, yeni kavram olarak yalnızca kısım sorumlusunu ekler. *Değişirse:* Task 2 (kurallar ve testleri), Task 7.
2. **Kısım sorumlusu** bugün veride yok; etkinlik bazında atanan personel olarak eklenir (`event_section_heads`), etkinliğin tamamını kapsar. Salonun bölümlerine (kat, bölge) göre kısıtlı bir kısım tanımı istenirse tabloya bölüm kapsamı eklenir. *Değişirse:* Task 1 (tablo), Task 2, Task 5.
3. **Bir personeli birden fazla kişi değerlendirebilir** (kaptan ve süpervizör ayrı ayrı); her değerlendirici kendi satırını yazar — mevcut `unique(staff_id, event_id, reviewer_id)` bunu zaten sağlar. Aynı değerlendiricinin iki dayanağı tek satır üretir. *Değişirse:* Task 7 (tek değerlendirme kuralı serviste ek kontrol ister).
4. **Kısa form varsayılandır**: genel puan 1–5 yıldız, kısa not (en fazla 500), sonraki etkinlik notu (en fazla 500). Genel puan (0–100) = yıldız × 20; bant mevcut `ratingBand` eşikleriyle. Ayrıntılı (8 kategori) form isteğe bağlı kalır. Taslakta form türü değiştirilirse diğer türün alanları temizlenir; tamamlanmış satır değişmez. *Değişirse:* Task 3, Task 8.
5. **Loca personeli**: `table_groups.group_type` değerleri `standard` | `loca` ile sınırlanır; loca grubu yalnızca loca masalarını, standart grup yalnızca loca olmayan masaları içerir. "Grupsuz locaları gruplandır" komutu her grupsuz loca masası için `Loca <etiket>` adlı bir grup açar. Gruptaki bir masanın loca durumu yerleşimde değiştirilemez. *Değişirse:* Task 1 (CHECK), Task 4.
6. **URL'ler**: `/leader` → `/fnb/team`, `/leader/events[/:id]` → `/fnb/team/events[/:id]`, `/leader/team[/:staffId]` → `/fnb/team/members[/:staffId]`, `/leader/reviews[/:eventId]` → `/fnb/team/reviews[/:eventId]`, `/leader/reports` → `/fnb/team/reports`; eski yollar kalıcı yönlendirme (308). Menü etiketleri değişmez. *Değişirse:* Task 1 (`REVIEW_ROUTES`), Task 9.
7. **Geçmiş değerlendirme ipucu** (§4.4 son madde): yalnızca etkinlikte `review_history_visible` açıksa ve aktör `staff:edit` sahibiyse personel seçicide görünür; yalnızca tamamlanmış ve başka etkinliklere ait değerlendirmeler; `private_notes` asla gösterilmez. *Değişirse:* Task 6.

## Review Focus

1. **Kendi kendini değerlendirme bir yan kapıdan**: süpervizör aynı zamanda grubun ekibinin üyesiyse, ya da kısım sorumlusu kendini etkinlik personeli listesinde görürse — her iki durumda reddedilir ve panoda listelenmez. (Task 2, Task 7)
2. **İki dayanaklı değerlendirici** (hem kaptan hem süpervizör) aynı personel için tek satır üretir, panoda personel bir kez görünür. (Task 2, Task 7)
3. **Yetki geri alındığında** (kısım sorumluluğu kaldırıldı, süpervizör değişti) bir sonraki istekte erişim biter; eldeki taslaklar "tümünü tamamla"da atlanır. (Task 7)
4. **Kısa formda tamamlanmış ama puansız satır** veritabanı kısıtıyla da imkânsızdır; ayrıntılı formdaki eski satırlar aynen görüntülenir. (Task 1, Task 7)
5. **Loca masası standart gruba** (ya da tersi) organizasyon kaydında, şablon uygulamada veya yerleşimde loca bayrağı değiştirilerek sokulamaz. (Task 4)

---

## Paralel yürütme

Bağımlılık grafiği:

```
T1 ──┬──> T2 ──┬──> T7 ──┐
     │         └──> T8 ──┤
     ├──> T3 ──┬──> T7   │
     │         └──> T8   ├──> T10
     ├──> T4 ────────────┤
     ├──> T5 ────────────┤
     ├──> T6 ────────────┤
     └──> T9 ────────────┘
```

| Dalga | Görevler (eşzamanlı) | Şerit (worktree) | Önkoşul |
| --- | --- | --- | --- |
| 1 | T1 | f3-a | Koordinasyon Task 0; `temel`'e Faz 2 T1'den **sonra** birleşir |
| 2 | T2 ‖ T3 ‖ T4 ‖ T5 ‖ T6 | f3-a … f3-e | `faz3/main` = `temel` |
| 3 | T7 ‖ T8 ‖ T9 | f3-a, f3-b, f3-c | Dalga 2'nin beşi `faz3/main`'de |
| 4 | T10 | f3-a | Dalga 3 birleşmiş |

Dalga başına en fazla 5 uygulayıcı (Dalga 2). T9 yalnızca T1'e bağlıdır ama `nav.ts` dosyasını T2 ile paylaştığı için Dalga 3'e konmuştur.

| Görev | Dalga | Sahip olduğu dosyalar |
| --- | --- | --- |
| T1 | 1 | `src/db/schema/reviews.ts`, `src/db/schema/staffing.ts`, `src/features/staffing/group-types.ts` (yeni), `src/features/reviews/form-kinds.ts` (yeni), `src/features/reviews/routes.ts` (yeni), `drizzle/0017_*.sql`, `drizzle/meta/0017_snapshot.json`, `drizzle/meta/_journal.json`, `tests/helpers/fnb.ts` (yeni), `tests/db/fnb-review-schema.test.ts` (yeni) |
| T2 | 2 | `src/features/reviews/authority.ts` (yeni), `src/features/auth/policy.ts`, `src/features/auth/nav.ts`, `tests/features/reviews/authority.test.ts` (yeni), `tests/features/auth/policy-review-hierarchy.test.ts` (yeni) |
| T3 | 2 | `src/features/reviews/short-form.ts` (yeni), `src/features/reviews/components/short-review-form.tsx` (yeni), `src/features/reviews/queries.ts` (yalnızca `ReviewView` ve `toView`), `tests/features/reviews/short-form.test.ts` (yeni) |
| T4 | 2 | `src/features/staffing/groups-service.ts`, `src/features/staffing/schemas.ts`, `src/features/staffing/template-snapshot.ts`, `src/features/staffing/action-defs.ts`, `src/features/staffing/actions.ts`, `src/features/staffing/loca-plan.ts` (yeni), `src/features/staffing/components/loca-step.tsx` (yeni), `src/features/venue/layout-core.ts`, `tests/features/staffing/loca-groups.test.ts` (yeni), `tests/features/staffing/loca-plan.test.ts` (yeni) |
| T5 | 2 | `src/features/staffing/section-heads-service.ts`, `section-heads-action-defs.ts`, `section-heads-actions.ts`, `components/section-heads-card.tsx` (hepsi yeni), `tests/features/staffing/section-heads.test.ts` (yeni) |
| T6 | 2 | `src/features/staffing/review-hints.ts` (yeni), `src/features/staffing/organization-service.ts`, `src/features/staffing/components/staff-picker.tsx`, `tests/features/staffing/review-hints.test.ts` (yeni) |
| T7 | 3 | `src/features/reviews/{service,action-defs,queries,leader-scope,leader-queries,staff-summary,labels}.ts`, `tests/features/reviews/*.test.ts` (mevcutlar), `tests/features/reviews/hierarchy-flows.test.ts` (yeni) |
| T8 | 3 | `src/features/reviews/short-review-service.ts` (yeni), `src/features/reviews/short-review-action-defs.ts` (yeni), `src/features/reviews/actions.ts`, `src/features/reviews/components/review-board.tsx`, `src/features/reviews/components/review-form.tsx`, `tests/features/reviews/short-review-service.test.ts` (yeni) |
| T9 | 3 | `src/app/(app)/leader/**` → `src/app/(app)/fnb/team/**` (taşıma), `src/features/reviews/legacy-redirects.ts` (yeni), `next.config.ts`, `src/features/auth/nav.ts`, `src/features/reviews/components/{leader-ui,leader-event-plan,team-member-list}.tsx`, `src/features/staff/components/team-cards-grid.tsx`, `src/features/staffing/components/teams-step.tsx`, `tests/features/auth/nav.test.ts`, `tests/components/layout/shell-nav.test.ts`, `tests/components/active-module.test.ts`, `tests/features/reviews/legacy-redirects.test.ts` (yeni) |
| T10 | 4 | `src/features/staffing/components/wizard.tsx`, `src/features/staffing/organization-service.ts`, `src/features/auth/policy.ts`, `src/features/auth/nav.ts`, `tests/features/auth/policy.test.ts`, `tests/features/auth/policy-review-hierarchy.test.ts` (silinir), `e2e/fnb-reviews.spec.ts` (yeni) |

Çapraz faz notu: `src/features/venue/layout-core.ts` bu fazın (T4); Faz 2 aynı klasörde yalnızca `venue/service.ts` ve editör bileşenlerini değiştirir. `src/app/(app)/events/[id]/team-organization/page.tsx` Faz 2'nindir; bu faz loca ve kısım sorumlusu bölümlerini sayfaya değil `wizard.tsx`'e bağlar.

Arayüz sözleşmesi: Dalga 2–3 görevleri yalnızca Interfaces bloklarındaki adlara dayanır. Üretici birleşmeden başlayan görev, imzayı `// SÖZLEŞME: TaskN` yorumlu geçici tür bildirimiyle karşılar ve birleşmeden önce gerçek içe aktarmayla değiştirir.

---

### Task 1: Şema, sabitler ve rota sözlüğü

**Files:**
- Modify: `src/db/schema/reviews.ts`, `src/db/schema/staffing.ts`
- Create: `src/features/staffing/group-types.ts`, `src/features/reviews/form-kinds.ts`, `src/features/reviews/routes.ts`, `tests/helpers/fnb.ts`, `tests/db/fnb-review-schema.test.ts`
- Create (üretilir, elle bir satır eklenir): `drizzle/0017_faz3_fnb_degerlendirme.sql`, `drizzle/meta/0017_snapshot.json`; Modify: `drizzle/meta/_journal.json`

**Interfaces:**
- Produces:
  - `GROUP_TYPES = ["standard", "loca"] as const`, `type GroupType`, `GROUP_TYPE_LABELS = { standard: "Standart", loca: "Loca" }` (`group-types.ts`)
  - `REVIEW_FORM_KINDS = ["short", "full"] as const`, `type ReviewFormKind`, `REVIEW_FORM_KIND_LABELS = { short: "Kısa değerlendirme", full: "Ayrıntılı değerlendirme" }` (`form-kinds.ts`)
  - `REVIEW_ROUTES` (`routes.ts`): `{ home: "/fnb/team", events: "/fnb/team/events", event: (eventId: string) => string, members: "/fnb/team/members", member: (staffId: string) => string, reviews: "/fnb/team/reviews", reviewBoard: (eventId: string) => string, reports: "/fnb/team/reports" } as const` — dinamikler `` `/fnb/team/events/${eventId}` ``, `` `/fnb/team/members/${staffId}` ``, `` `/fnb/team/reviews/${eventId}` ``.
  - `staffPerformanceReviews` iki sütun: `formKind: text("form_kind").notNull().default("full")`, `overallRating: smallint("overall_rating")`; üç CHECK: `staff_performance_reviews_form_kind_valid` (`form_kind IN ('short','full')`), `staff_performance_reviews_overall_range` (`overall_rating IS NULL OR overall_rating BETWEEN 1 AND 5`), `staff_performance_reviews_short_complete` (`form_kind <> 'short' OR is_completed = false OR overall_rating IS NOT NULL`).
  - `tableGroups` CHECK `table_groups_group_type_valid` (`group_type IN ('standard','loca')`).
  - `eventSectionHeads` (`staffing.ts`, tablo `event_section_heads`): `id pk`, `event_id uuid not null → events.id on delete cascade`, `staff_id uuid not null → staff.id on delete cascade`, `created_by_id uuid → users.id on delete set null`, `created_at` (`createdOnly()`); `unique("event_section_heads_event_staff_uq").on(eventId, staffId)`, `index("event_section_heads_staff_id_idx").on(staffId)`.
  - `tests/helpers/fnb.ts`: `createTeam(ex, o: { eventId: string; leaderStaffId?: string | null; isActive?: boolean; name?: string }): Promise<TeamRow>`, `addTeamMember(ex, teamId: string, staffId: string): Promise<void>`, `createSectionHead(ex, o: { eventId: string; staffId: string }): Promise<void>`, `assignStaffToTables(ex, o: { eventId: string; staffId: string; tableIds: string[]; teamId?: string }): Promise<{ assignmentId: string }>`, `createShortReview(ex, o: { eventId; staffId; reviewerId; overallRating: number | null; isCompleted?: boolean }): Promise<ReviewRow>`.

Migration elle düzeltme (dosya başına neden notu, README'deki `0003` örneği gibi): `ADD CONSTRAINT "table_groups_group_type_valid"` satırından hemen önce `UPDATE "table_groups" SET "group_type" = 'standard' WHERE "group_type" NOT IN ('standard','loca');` — canlıdaki serbest metin değerler kısıtı bozmasın. (`'standard'` bir enum değeri değildir; Kural 2 kapsamı dışında.)

- [ ] **Step 1: Başarısız testi yaz** (`tests/db/fnb-review-schema.test.ts`)

```ts
it("eski değerlendirme satırı 'full' türündedir", /* insert form_kind belirtmeden → formKind "full", overallRating null */);
it("kısa form tamamlanmışsa genel puan zorunludur", /* createShortReview overall null, isCompleted true → 23514 */);
it("genel puan 1–5 arasıdır", /* 0 ve 6 → 23514; 5 → ok */);
it("form türü yalnızca short/full", /* "medium" → 23514 */);
it("grup tipi yalnızca standard/loca", /* "vip" → 23514 */);
it("aynı personel etkinliğe iki kez kısım sorumlusu atanamaz", /* 23505 */);
it("etkinlik silinince kısım sorumluları silinir");
it("REVIEW_ROUTES", () => {
  expect(REVIEW_ROUTES.reviewBoard("e1")).toBe("/fnb/team/reviews/e1");
  expect(REVIEW_ROUTES.member("s1")).toBe("/fnb/team/members/s1");
});
```

- [ ] **Step 2:** Çalıştır → FAIL. Şemayı ve sabitleri yaz; `npm run db:generate -- --name faz3_fnb_degerlendirme`; SQL'i oku (iki `ADD COLUMN`, dört `ADD CONSTRAINT`, `CREATE TABLE "event_section_heads"`), `UPDATE` satırını ve neden notunu ekle. Şerit veritabanında: `npm run db:drop-test && npm test` → yeşil.
- [ ] **Step 3:** İki commit: kod + testler (`feat(db): F&B değerlendirme ve loca şeması`), sonra yalnızca `drizzle/` (`db: 0017 faz3 migration'ı`). Entegrasyonda bu ikinci commit düşürülüp `temel` üzerinde yeniden üretilecek (koordinasyon belgesi, "Migration numaralama"); elle eklenen `UPDATE` satırı ve neden notu yeniden üretimde aynen tekrar eklenir.

---

### Task 2: Hiyerarşik değerlendirme yetkisi çekirdeği

**Files:**
- Create: `src/features/reviews/authority.ts`
- Modify: `src/features/auth/policy.ts`, `src/features/auth/nav.ts` (yalnızca `navResource`)
- Test: `tests/features/reviews/authority.test.ts`, `tests/features/auth/policy-review-hierarchy.test.ts`

**Interfaces:**
- Consumes: Task 1 `eventSectionHeads`, `tests/helpers/fnb.ts`; `ownTeamOnly`, `isAdmin` (`scope.ts`, değiştirilmez); `REVIEW_MESSAGES` (`reviews/labels.ts`, değiştirilmez).
- Produces:
  - `PolicyResource = { teamLeaderStaffId?: string; reviewerStaffIds?: readonly string[] }` — `ownTeamOnly` aktör için `reviews` kuralı: `actor.staffId !== null && (resource?.teamLeaderStaffId === actor.staffId || resource?.reviewerStaffIds?.includes(actor.staffId) === true)`. (`teamLeaderStaffId` Task 10'da silinir.)
  - `navResource` (nav.ts): `{ reviewerStaffIds: [actor.staffId] }` döner (eski `teamLeaderStaffId` yerine).
  - `authority.ts`:
    - `type ReviewBasis = "captain" | "supervisor" | "section_head" | "manager"`; `REVIEW_BASIS_LABELS: Record<ReviewBasis, string> = { captain: "Kaptan", supervisor: "Şef / Süpervizör", section_head: "Kısım Sorumlusu", manager: "F&B Yönetimi" }`
    - `eventStaffIds(ex: Db | Tx, eventId: string): Promise<Set<string>>` — etkinlik personeli: E'nin etkin ekiplerinin üyeleri ve liderleri, E'nin masa grubu süpervizörleri, E'deki `event_staff_assignments` personeli, E'nin kısım sorumluları.
    - `reviewableStaff(ex: Db | Tx, actor: PolicyActor, eventId: string): Promise<Map<string, ReviewBasis[]>>` — admin ya da `!ownTeamOnly(actor)` ve `can(actor, "reviews", "view")`: `eventStaffIds` tamamı `["manager"]` ile; `ownTeamOnly` aktör: Varsayım 1'deki dayanaklarla, dayanak dizisi sırası `captain, supervisor, section_head`; `staffId` yoksa boş harita; her durumda `actor.staffId` anahtarı yoktur.
    - `reviewerStaffIdsFor(ex: Db | Tx, eventId: string, staffId: string): Promise<string[]>` — X'i dayanaklardan biriyle değerlendirebilen personel kimlikleri (tekil, sıralı; X'in kendisi hariç).
    - `assertCanReview(ex: Db | Tx, actor: PolicyActor, eventId: string, staffId: string, verb: Verb): Promise<ReviewBasis[]>` — sıra: X `eventStaffIds` içinde değilse `DomainError("not_found", REVIEW_MESSAGES.notOnTeam)`; sonra `authorize(actor, "reviews", verb, { reviewerStaffIds: await reviewerStaffIdsFor(...) })` (`ForbiddenError`); sonra `actor.staffId === staffId` ise `DomainError("conflict", REVIEW_MESSAGES.self)`; dönüş aktörün X için dayanakları (yönetici için `["manager"]`).
    - `reviewEventIds(ex: Db | Tx, actor: PolicyActor): Promise<string[]>` — aktörün en az bir değerlendirilebilir personeli olan etkinlikler (yönetici/admin: en az bir etkinlik personeli olan tüm etkinlikler).

Pasif ekipler (`teams.is_active = false`) ve etkinlikten bağımsız ekipler (`event_id IS NULL`) hiçbir dayanak üretmez.

- [ ] **Step 1: Başarısız politika testini yaz**

```ts
const fnbUser = memberActor("fnb", { reviews: "vce-" }, { staffId: "s1" });
it("değerlendirici kümesinde olan kullanıcı erişir", () =>
  expect(can(fnbUser, "reviews", "view", { reviewerStaffIds: ["s0", "s1"] })).toBe(true));
it("kümede değilse ya da küme boşsa erişemez", () => {
  expect(can(fnbUser, "reviews", "view", { reviewerStaffIds: ["s2"] })).toBe(false);
  expect(can(fnbUser, "reviews", "view", { reviewerStaffIds: [] })).toBe(false);
  expect(can(fnbUser, "reviews", "view")).toBe(false);
});
it("eski teamLeaderStaffId kaynağı geçiş süresince çalışır", () =>
  expect(can(fnbUser, "reviews", "view", { teamLeaderStaffId: "s1" })).toBe(true));
it("F&B yöneticisi kaynaktan bağımsız erişir", () =>
  expect(can(managerActor("fnb"), "reviews", "edit", { reviewerStaffIds: [] })).toBe(true));
```

- [ ] **Step 2: Başarısız yetki dünyası testini yaz** (`authority.test.ts`). Kurulum: E etkinliği; ekip T (lider C; üyeler W1, W2); masa grubu G (süpervizör S, ekip T, masalar A1, A2); W3 ekipsiz, A1'e atanmış; kısım sorumlusu H; pasif ekip P (lider C, üye W8); ikinci etkinlik E2'de C'nin lideri olduğu ekipte W9.

```ts
it("kaptan yalnızca kendi ekibinin üyelerini görür", /* reviewableStaff(C) = { W1:["captain"], W2:["captain"] } */);
it("süpervizör grubunun ekibini, kaptanını ve masalarına atananları görür", /* S → { C, W1, W2, W3 } hepsi ["supervisor"] */);
it("kısım sorumlusu etkinlikteki herkesi görür, kendini görmez", /* H → { C, S, W1, W2, W3 } hepsi ["section_head"]; H yok */);
it("süpervizör ekibin üyesiyse kaptan onu görür, kendisi kendini görmez", /* addTeamMember(T, S) → C haritasında S; S haritasında S yok */);
it("iki dayanaklı değerlendirici", /* C aynı zamanda G'nin süpervizörü → W1: ["captain","supervisor"] */);
it("F&B yöneticisi tüm etkinlik personelini 'manager' dayanağıyla görür", /* H dahil 6 kişi */);
it("staffId'siz F&B kullanıcısı hiçbir şey görmez", /* boş harita */);
it("pasif ekip ve başka etkinlik dayanak üretmez", /* W8 ve W9 C'nin E haritasında yok */);
it("reviewerStaffIdsFor(E, W3) = H ve S'nin kimlikleri, kimliğe göre sıralı; W3'ün kendisi yok");
it("assertCanReview", /* C→W3 ForbiddenError; S→W3 ["supervisor"]; C→W9 (E'de değil) not_found notOnTeam;
  S→S conflict self; F&B asistanı→W1 "delete" ForbiddenError */);
it("reviewEventIds: C için [E]; H için [E]; yönetici için [E, E2]");
```

- [ ] **Step 3:** Çalıştır → FAIL. `policy.ts` ve `navResource` değişikliği, ardından `authority.ts` → PASS. Mevcut `tests/features/auth/*` ve `tests/features/reviews/*` testleri değişmeden yeşil (eski kaynak alanı hâlâ geçerli).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(reviews): hiyerarşik değerlendirme yetkisi çekirdeği`

---

### Task 3: Kısa değerlendirme formu (saf model ve bileşen)

**Files:**
- Create: `src/features/reviews/short-form.ts`, `src/features/reviews/components/short-review-form.tsx`
- Modify: `src/features/reviews/queries.ts` (yalnızca `ReviewView` türü ve `toView`)
- Test: `tests/features/reviews/short-form.test.ts`

**Interfaces:**
- Consumes: Task 1 `ReviewFormKind`; `ratingBand`, `RATING_KEYS`, `RatingBand` (`score.ts`).
- Produces (`short-form.ts`):
  - `shortReviewSchema = z.object({ eventId: z.uuid("Geçersiz etkinlik"), staffId: z.uuid("Geçersiz personel"), overallRating: z.number({ error: "Puan sayı olmalı" }).int("Genel puan 1 ile 5 arasında olmalı").min(1, "Genel puan 1 ile 5 arasında olmalı").max(5, "Genel puan 1 ile 5 arasında olmalı").nullable(), comment: <boş→null, en fazla 500, "Kısa not en fazla 500 karakter olabilir">, nextEventNotes: <boş→null, en fazla 500, "Sonraki etkinlik notu en fazla 500 karakter olabilir"> })`; `type ShortReviewInput`
  - `shortScore(overall: number | null): number` — `null` → 0, aksi hâlde `overall * 20`.
  - `type ShortReviewValues = { formKind: "short"; overallRating: number | null; score: number; rating: RatingBand; strengths: string[]; improvements: string[]; recommendedTrainings: string[]; comment: string | null; nextEventNotes: string | null } & Record<RatingKey, null>`
  - `shortReviewValues(input: ShortReviewInput): ShortReviewValues` — kategori puanları `null`, listeler `[]`; `privateNotes` içermez (dokunulmaz).
  - `isReviewComplete(row: { formKind: string; overallRating: number | null } & Record<RatingKey, number | null>): boolean` — `short`: `overallRating !== null`; `full`: 8 kategorinin hepsi dolu.
- Produces (`queries.ts`): `ReviewView` iki alan kazanır: `formKind: ReviewFormKind`, `overallRating: number | null`; `toView` doldurur. Diğer dışa açık imzalar değişmez.
- Produces (bileşen): `<ShortReviewForm value: { overallRating: number | null; comment: string; nextEventNotes: string } onChange: (v) => void disabled?: boolean />` — kontrollü bileşen; 5 yıldız düğmesi (`aria-label` "1 puan" … "5 puan", seçili olan `aria-pressed`), "Kısa not" ve "Sonraki etkinlik notu" metin alanları (sayaç `n/500`). Kaydetme/tamamlama düğmeleri ebeveyndedir (Task 8).

- [ ] **Step 1: Başarısız testi yaz**

```ts
it.each([[1, 20, "bad"], [2, 40, "average"], [3, 60, "good"], [4, 80, "successful"], [5, 100, "excellent"]] as const)(
  "%i yıldız → %i puan, %s bandı", (stars, score, band) => {
    expect(shortScore(stars)).toBe(score);
    expect(ratingBand(shortScore(stars))).toBe(band);
  });
it("puansız kısa form 0 puan", () => expect(shortScore(null)).toBe(0));
it.each([0, 6, 2.5])("geçersiz genel puan %s reddedilir", (v) =>
  expect(shortReviewSchema.safeParse({ ...base, overallRating: v }).error?.issues[0]?.message).toBe("Genel puan 1 ile 5 arasında olmalı"));
it("501 karakterlik kısa not reddedilir", /* "Kısa not en fazla 500 karakter olabilir" */);
it("boş not null olur", /* comment "  " → null */);
it("shortReviewValues kategorileri ve listeleri temizler, privateNotes içermez", /* RATING_KEYS hepsi null; "privateNotes" in values === false */);
it("isReviewComplete", /* short+4 → true; short+null → false; full 8 dolu → true; full 7 dolu → false */);
it("toView form türünü ve genel puanı taşır", /* DB: createShortReview overall 4 → getReviewBoard üyesinin review.formKind "short", overallRating 4 */);
```

- [ ] **Step 2:** Çalıştır → FAIL; `short-form.ts` ve `queries.ts` değişikliği → PASS.
- [ ] **Step 3:** Bileşeni yaz (mevcut `rating-input.tsx` görsel dili). `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 4:** Commit: `feat(reviews): kısa değerlendirme formu modeli`

---

### Task 4: Loca personeli

**Files:**
- Modify: `src/features/staffing/groups-service.ts`, `src/features/staffing/schemas.ts`, `src/features/staffing/template-snapshot.ts`, `src/features/staffing/action-defs.ts`, `src/features/staffing/actions.ts`, `src/features/venue/layout-core.ts`
- Create: `src/features/staffing/loca-plan.ts`, `src/features/staffing/components/loca-step.tsx`
- Test: `tests/features/staffing/loca-groups.test.ts`, `tests/features/staffing/loca-plan.test.ts`

**Interfaces:**
- Consumes: Task 1 `GROUP_TYPES`, `GroupType`, `GROUP_TYPE_LABELS`; `ensureStaffingAccess`, `withEventWrite` (`staffing/access.ts`).
- Produces:
  - `groupInputSchema.groupType`: `z.enum(GROUP_TYPES, { error: "Geçersiz grup tipi" }).default("standard")`.
  - `applyGroups` kuralları (organizasyon kaydı ve şablon uygulama aynı yoldan geçer): loca grubunda loca olmayan masa → `conflict` `` `Loca grubuna yalnızca loca masaları eklenebilir: ${labels}` ``; standart grupta loca masası → `conflict` `` `Loca masaları yalnızca loca grubuna eklenebilir: ${labels}` `` (`labels` sıralı, `", "` ile).
  - `template-snapshot.ts`: şablondaki tanınmayan `groupType` uygulanırken `"standard"` olur.
  - `layout-core.ts` `writeLayout`: bir masa grupta iken `isLoca` değeri değişirse `conflict` `` `Gruptaki masanın loca durumu değiştirilemez; önce masayı gruptan çıkarın: ${labels}` `` (hiçbir değişiklik yazılmaz). Başka davranış değişmez.
  - `type LocaStaffingRow = { tableId: string; label: string; floor: number; groupId: string | null; groupName: string | null; supervisorStaffId: string | null; staff: { staffId: string; fullName: string; role: string | null }[] }`
  - `listLocaStaffing(ex: Db | Tx, actor: Actor, eventId: string): Promise<LocaStaffingRow[]>` — `staff:view`; loca masaları `sortNumber` sonra etiket sırasıyla; `staff` = o masaya atanmış personel (`assignment_tables`).
  - `groupUngroupedLocas(db: Db, actor: Actor, input: { eventId: string }): Promise<{ created: number }>` — `staff:edit`; grupsuz her loca masası için `group_type = 'loca'`, ad `` `Loca ${label}` `` olan tek masalı grup; ad çakışırsa sonuna ` (2)`, ` (3)` eklenir.
  - `staffingActionDefs.groupUngroupedLocas` (girdi `{ eventId: z.uuid() }`) ve `actions.ts` dışa aktarımı `groupUngroupedLocasAction`.
  - `<LocaStep rows={LocaStaffingRow[]} eventId canEdit />` — tablo: Loca, Kat, Grup, Süpervizör, Personel; personeli olmayan satırda "Personel yok" rozeti; "Grupsuz locaları gruplandır" düğmesi (`canEdit`). Bağlama Task 10'da.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// loca-groups.test.ts (aktör managerActor("fnb"))
it("loca grubuna loca olmayan masa eklenemez", /* conflict mesajı birebir, "A1" */);
it("standart gruba loca masası eklenemez", /* "L1" */);
it("loca grubu loca masalarıyla kaydedilir", /* groupType "loca" saklanır */);
it("geçersiz grup tipi reddedilir", /* "vip" → invalid "Geçersiz grup tipi" */);
it("şablondaki tanınmayan grup tipi standart olur", /* organizasyon şablonu groupType "vip" → uygulanınca "standard" */);
it("gruptaki masanın loca bayrağı yerleşimde değiştirilemez", /* saveLayout L1 isLoca false → conflict; gruptan çıkınca ok */);
// loca-plan.test.ts
it("listLocaStaffing loca masalarını grup, süpervizör ve atanan personelle döner");
it("groupUngroupedLocas yalnızca grupsuzları gruplar ve ad çakışmasını çözer", /* "Loca L1" zaten var → "Loca L1 (2)"; created 2 */);
it("Casino yöneticisi loca planını göremez", /* ForbiddenError */);
```

- [ ] **Step 2:** Çalıştır → FAIL; servis, şema, `layout-core.ts` ve sorgu değişiklikleri → PASS. Mevcut `tests/features/staffing/*` ve `tests/features/venue/*` değişmeden yeşil.
- [ ] **Step 3:** `loca-step.tsx` bileşenini yaz. `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 4:** Commit: `feat(staffing): loca grupları ve loca personel planı`

---

### Task 5: Kısım sorumlusu ataması

**Files:**
- Create: `src/features/staffing/section-heads-service.ts`, `section-heads-action-defs.ts`, `section-heads-actions.ts`, `components/section-heads-card.tsx`
- Test: `tests/features/staffing/section-heads.test.ts`

**Interfaces:**
- Consumes: Task 1 `eventSectionHeads`; `ensureStaffingAccess`, `withEventWrite` (`staffing/access.ts`).
- Produces:
  - `setSectionHeadsSchema = z.object({ eventId: z.uuid("Geçersiz etkinlik"), staffIds: z.array(z.uuid("Geçersiz personel")).max(10, "En fazla 10 kısım sorumlusu atanabilir") })` + tekillik: `"Aynı personel iki kez seçilemez"`.
  - `type SectionHead = { staffId: string; fullName: string; sicilNo: string }`
  - `listSectionHeads(ex: Db | Tx, actor: Actor, eventId: string): Promise<SectionHead[]>` — `staff:view`, ada göre sıralı.
  - `setSectionHeads(db: Db, actor: Actor, input): Promise<SectionHead[]>` — `staff:edit`; etkinlik yazılabilir olmalı (`withEventWrite`, mevcut tamamlanmış/iptal mesajı); kümeyi tek işlemde değiştirir; personel yoksa ya da `status !== "active"` ise `invalid` "Personel bulunamadı ya da aktif değil".
  - `sectionHeadActionDefs.set` ve `section-heads-actions.ts` ("use server") `setSectionHeadsAction`.
  - `<SectionHeadsCard eventId heads={SectionHead[]} candidates={{ staffId; fullName }[]} canEdit />` — çoklu seçim, "Kaydet". Bağlama Task 10'da.

- [ ] **Step 1: Başarısız testi yaz**

```ts
it("F&B yöneticisi iki kısım sorumlusu atar", /* liste 2, ada göre */);
it("küme değiştirilir: eski kayıt kalkar", /* [A,B] → [B,C] → [B,C] */);
it("boş liste tüm atamaları kaldırır");
it("aynı personel iki kez → invalid 'Aynı personel iki kez seçilemez'");
it("pasif personel → invalid 'Personel bulunamadı ya da aktif değil'");
it("Entertainment yöneticisi atayamaz", /* ForbiddenError */);
it("F&B asistanı atar ve kaldırır", /* kaldırma bir 'edit'tir */);
it("tamamlanmış etkinlikte atama yapılamaz", /* conflict */);
```

- [ ] **Step 2:** Çalıştır → FAIL; servis, eylem ve bileşeni yaz → PASS.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(staffing): etkinlik kısım sorumlusu ataması`

---

### Task 6: Personel seçicide geçmiş değerlendirme ipucu

**Files:**
- Create: `src/features/staffing/review-hints.ts`
- Modify: `src/features/staffing/organization-service.ts` (`getOrganization` dönüşü), `src/features/staffing/components/staff-picker.tsx`
- Test: `tests/features/staffing/review-hints.test.ts`

**Interfaces:**
- Consumes: `staffPerformanceReviews`, `events` tabloları; `RatingBand` (`reviews/score.ts`).
- Produces:
  - `type ReviewHint = { reviewCount: number; averageScore: number; lastBand: RatingBand; lastEventName: string; lastNextEventNotes: string | null }` (`averageScore` yuvarlanmış tam sayı)
  - `listReviewHints(ex: Db | Tx, actor: PolicyActor, event: { id: string; reviewHistoryVisible: boolean }, staffIds: readonly string[]): Promise<Record<string, ReviewHint>>` — Varsayım 7 kuralları; "son" = etkinlik başlangıcı en yeni olan; değerlendirmesi olmayan personel anahtar olarak yer almaz.
  - `Organization` türü (`getOrganization` dönüşü) `reviewHints: Record<string, ReviewHint>` kazanır.
  - `StaffPicker` yeni isteğe bağlı prop'u `hints?: Record<string, ReviewHint>`; satırda `` `Ort. ${averageScore} · ${reviewCount} değ.` `` rozeti, `title` = son etkinlik adı ve doluysa sonraki etkinlik notu.

- [ ] **Step 1: Başarısız testi yaz**

```ts
it("anahtar kapalıyken ipucu dönmez", /* reviewHistoryVisible false → {} */);
it("yalnızca tamamlanmış ve başka etkinliklere ait değerlendirmeler", /* taslak ve mevcut etkinlik sayılmaz */);
it("ortalama ve son değerlendirme", /* E1 (eski) 60, E2 (yeni) 80, E2 nextEventNotes "Bar'a alın" →
  { reviewCount: 2, averageScore: 70, lastBand: "successful", lastEventName: "E2", lastNextEventNotes: "Bar'a alın" } */);
it("özel notlar sızmaz", /* JSON.stringify(sonuç) privateNotes metnini içermez */);
it("staff:edit izni olmayan aktör ipucu görmez", /* memberActor("fnb", { staff: "v---" }) → {} */);
it("getOrganization reviewHints alanını doldurur");
```

- [ ] **Step 2:** Çalıştır → FAIL; sorgu ve `getOrganization` değişikliği → PASS.
- [ ] **Step 3:** Seçiciyi güncelle; sihirbazın seçiciyi çağırdığı yerde `hints` prop'u T10'da bağlanır (bu görev `wizard.tsx`'e dokunmaz; prop isteğe bağlı olduğu için derleme bozulmaz).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(staffing): personel seçicide geçmiş değerlendirme ipucu`

---

### Task 7: Değerlendirme servislerini hiyerarşiye taşı

**Files:**
- Modify: `src/features/reviews/service.ts`, `action-defs.ts`, `queries.ts`, `leader-scope.ts`, `leader-queries.ts`, `staff-summary.ts`, `labels.ts`
- Test: mevcut `tests/features/reviews/*.test.ts` (gerektiği kadar), Create: `tests/features/reviews/hierarchy-flows.test.ts`

**Interfaces:**
- Consumes: Task 2 `assertCanReview`, `reviewableStaff`, `reviewEventIds`, `ReviewBasis`, `REVIEW_BASIS_LABELS`; Task 3 `isReviewComplete`, `ReviewView.formKind/overallRating`; Task 1 `REVIEW_ROUTES`.
- Produces (dışa açık imzalar **değişmez**; yalnızca davranış ve aşağıdaki ek alanlar):
  - `service.ts`: `resolveTeam` kaldırılır, yerine `assertCanReview`; `completeReview` ve `completeAllReviews` tamamlık için `isReviewComplete` kullanır; `currentlyReviewable` `reviewableStaff` ile hesaplanır; bildirim `actionUrl` = `REVIEW_ROUTES.reviewBoard(event.id)`; `loadReviewEvent` ve `authorizeReviewsGate` dışa açık kalır (Task 8 kullanır).
  - `action-defs.ts` `RESOURCE`: `actor.staffId ? { reviewerStaffIds: [actor.staffId] } : {}` (yalnızca kapı; asıl denetim serviste).
  - `queries.ts`: `BoardMember` `bases: ReviewBasis[]` kazanır. Pano, aktörün değerlendirebildiği personeli E'nin ekiplerine göre gruplar; hiçbir E ekibinde olmayan değerlendirilebilir personel `{ id: "ekip-disi", name: "Ekip dışı personel", color: "#64748b" }` sahte ekibinde listelenir (yalnızca böyle personel varsa). Bir personel birden fazla ekipteyse ilk ekipte (sıralama mevcut `sortOrder, name`) bir kez görünür. `listReviewableEvents` sayıları aynı kümeden hesaplanır.
  - `leader-scope.ts` `scopedTeams`: aktörün değerlendirebildiği en az bir personeli içeren ekipler (tüm etkinlikler); `scopedMembers` yalnızca değerlendirilebilir üyeleri döner.
  - `leader-queries.ts`, `staff-summary.ts`: `ownTeamOnly` dalları `reviewEventIds`/`reviewableStaff` ile değiştirilir; dönen türler değişmez.
  - `labels.ts`: `REVIEW_MESSAGES.notOnTeam` metni `"Personel bu etkinlikte sizin değerlendirebileceğiniz bir görevde değil"` olur.

- [ ] **Step 1: Başarısız akış testlerini yaz** (`hierarchy-flows.test.ts`; Task 2'deki dünya kurulumu `tests/helpers/fnb.ts` ile)

```ts
it("süpervizör grubundaki ekipsiz personeli kaydeder ve tamamlar", /* S→W3 saveReviewDraft + completeReview → isCompleted true */);
it("kaptan ekipsiz personeli değerlendiremez", /* C→W3 ForbiddenError */);
it("kısım sorumlusu panoda herkesi görür, kendini görmez; ekipsiz personel 'Ekip dışı personel' altında", /* H → W3 sahte ekipte */);
it("iki dayanaklı değerlendirici tek satır üretir ve panoda personel bir kez görünür", /* bases ["captain","supervisor"] */);
it("kısım sorumluluğu kaldırılınca sonraki istekte erişim biter", /* delete event_section_heads → H→W1 ForbiddenError */);
it("tümünü tamamla yetkisi kalkan taslağı atlar", /* S'nin W3 taslağı; W3'ün ataması silinir → skipped 1 */);
it("kısa taslak puansızken tamamlanamaz, puanlıyken tamamlanır", /* createShortReview null → invalid incomplete; 4 → completed */);
it("eski ayrıntılı satır panoda aynen görünür", /* full satır formKind "full", 8 kategori korunur, score değişmez */);
it("bildirim bağlantısı yeni rotadadır", /* actionUrl "/fnb/team/reviews/<eventId>" */);
it("staffId'siz F&B kullanıcısı hiçbir ekip görmez", /* scopedTeams → [] */);
```

- [ ] **Step 2:** Çalıştır → FAIL. Servisleri taşı → PASS. Mevcut testlerden yalnızca **dayanak değişikliği yüzünden** kırılanları güncelle (ör. `notOnTeam` metni); kaptan davranışını sınayan testler değişmeden geçmeli.
- [ ] **Step 3:** `grep -rn "teamLeaderStaffId" src/features/reviews` → boş. `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 4:** Commit: `refactor(reviews): değerlendirme kapsamını hiyerarşiden hesapla`

---

### Task 8: Kısa formu servis ve panoya bağla

**Files:**
- Create: `src/features/reviews/short-review-service.ts`, `src/features/reviews/short-review-action-defs.ts`
- Modify: `src/features/reviews/actions.ts`, `src/features/reviews/components/review-board.tsx`, `src/features/reviews/components/review-form.tsx`
- Test: `tests/features/reviews/short-review-service.test.ts`

**Interfaces:**
- Consumes: Task 2 `assertCanReview`; Task 3 `shortReviewSchema`, `shortReviewValues`, `<ShortReviewForm>`, `ReviewView.formKind/overallRating`; `loadReviewEvent`, `authorizeReviewsGate`, `ReviewRow`, `REVIEW_MESSAGES` (mevcut).
- Produces:
  - `saveShortReview(ex: Db | Tx, actor: Actor, input: ShortReviewInput): Promise<ReviewRow>` — kapı `authorizeReviewsGate(actor, "view")`; fiil kayıt varsa `edit`, yoksa `create` (`assertCanReview`); etkinlikte değerlendirme kapalıysa mevcut `disabled` mesajı; `insert … onConflictDoUpdate` hedef `(staff_id, event_id, reviewer_id)`, `setWhere is_completed = false`; dönüş yoksa `conflict` `REVIEW_MESSAGES.locked`.
  - `shortReviewActionDefs.save` (kapı `reviews:view`, `resource` Task 7'deki `RESOURCE` ile aynı biçim) ve `actions.ts` dışa aktarımı `saveShortReviewAction` (`{ id, score, band, updatedAt }` döner).
  - `<ReviewBoard>` ve `<ReviewForm>` dışa açık prop'ları **değişmez**. Form, `review === null` ise kısa türde açılır, aksi hâlde kaydın türünde; "Ayrıntılı forma geç" / "Kısa forma geç" bağlantısı. Taslakta veri varken tür değiştirilirse onay: "Girilen puanlar silinecek. Devam edilsin mi?". Tamamlama düğmesi mevcut `complete` eylemini kullanır.

- [ ] **Step 1: Başarısız testi yaz**

```ts
it("kısa taslak 4 yıldızla kaydedilir: score 80, band successful, formKind short", /* S→W3 */);
it("ayrıntılı taslak kısa forma geçince kategori puanları temizlenir", /* önce saveReviewDraft FULL_RATINGS, sonra saveShortReview → RATING_KEYS hepsi null */);
it("kısa kayıt özel notlara dokunmaz", /* önce privateNotes "gizli" → sonra saveShortReview → privateNotes "gizli" */);
it("tamamlanmış değerlendirme yeniden kaydedilemez", /* conflict locked */);
it("kapsam dışı personel → ForbiddenError; değerlendirme kapalı etkinlik → conflict disabled");
```

- [ ] **Step 2:** Çalıştır → FAIL; servis ve eylemi yaz → PASS.
- [ ] **Step 3:** Pano ve formu güncelle. Tarayıcı doğrulaması (şerit dev sunucusu; T9 henüz birleşmediyse eski `/leader/reviews/<id>` yolundan): kısa formla kaydet, sayfayı yenile, yıldızlar korunur; tamamla; ayrıntılı forma geçiş onayı çıkar.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(reviews): kısa değerlendirme formunu panoya bağla`

---

### Task 9: Ekip modülünü `/fnb/team` altına taşı

**Files:**
- Move: `src/app/(app)/leader/page.tsx` → `src/app/(app)/fnb/team/page.tsx`; `leader/events/**` → `fnb/team/events/**`; `leader/team/**` → `fnb/team/members/**`; `leader/reviews/**` → `fnb/team/reviews/**`; `leader/reports/**` → `fnb/team/reports/**` (`git mv`; `leader/` klasörü kalmaz)
- Create: `src/features/reviews/legacy-redirects.ts`, `tests/features/reviews/legacy-redirects.test.ts`
- Modify: `next.config.ts`, `src/features/auth/nav.ts` (yalnızca beş `href`), `src/features/reviews/components/{leader-ui,leader-event-plan,team-member-list}.tsx`, `src/features/staff/components/team-cards-grid.tsx`, `src/features/staffing/components/teams-step.tsx`, `tests/features/auth/nav.test.ts`, `tests/components/layout/shell-nav.test.ts`, `tests/components/active-module.test.ts`

**Interfaces:**
- Consumes: Task 1 `REVIEW_ROUTES`.
- Produces:
  - `LEGACY_LEADER_REDIRECTS: readonly { source: string; destination: string; permanent: true }[]` (`legacy-redirects.ts`) — sıra ve değerler birebir: `/leader → /fnb/team`, `/leader/events → /fnb/team/events`, `/leader/events/:eventId → /fnb/team/events/:eventId`, `/leader/team → /fnb/team/members`, `/leader/team/:staffId → /fnb/team/members/:staffId`, `/leader/reviews → /fnb/team/reviews`, `/leader/reviews/:eventId → /fnb/team/reviews/:eventId`, `/leader/reports → /fnb/team/reports`.
  - `next.config.ts`: `async redirects() { return [...LEGACY_LEADER_REDIRECTS]; }` (göreli içe aktarım, `drizzle-kit` notundaki gibi takma ad kullanılmaz).
  - Menü öğeleri (etiketler aynı): `/fnb/team · Ekip Panosu`, `/fnb/team/events · Ekip Etkinlikleri`, `/fnb/team/members · Ekibim`, `/fnb/team/reviews · Değerlendirmeler`, `/fnb/team/reports · Raporlar`.
  - Uygulama içi tüm bağlantılar `REVIEW_ROUTES` üzerinden kurulur; kaynak kodda `"/leader` metni kalmaz.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("eski yollar yeni yollara kalıcı yönlenir", () => expect(LEGACY_LEADER_REDIRECTS).toEqual([/* yukarıdaki 8 satır birebir */]));
it("menüde F&B ekip öğeleri yeni yollarda", /* nav.test.ts: NAV_ITEMS'ta href'ler /fnb/team… ; öğe sayısı aynı (20) */);
it("/fnb/team/reviews/abc yolunda etkin öğe Değerlendirmeler'dir; /fnb altında 'Etkinlikler' etkin değildir", /* isItemActive */);
```

- [ ] **Step 2:** Çalıştır → FAIL. Sayfaları taşı, bağlantıları `REVIEW_ROUTES`'a çevir, `redirects()` ve menüyü güncelle → PASS.
- [ ] **Step 3:** `grep -rn '"/leader\|`/leader' src` → yalnızca `legacy-redirects.ts`. `npm run typecheck && npm run lint && npm test && npm run build` → yeşil (`build` rota çakışmasını yakalar).
- [ ] **Step 4:** Tarayıcıda doğrula: `/leader/reviews` → 308 → `/fnb/team/reviews`; menüde "Değerlendirmeler" etkin; ekip kartlarından üye sayfasına geçiş `/fnb/team/members/<id>`.
- [ ] **Step 5:** Commit: `feat(fnb): ekip modülünü /fnb/team altına taşı; eski yollar yönlenir`

---

### Task 10: Sihirbaz bağlantıları, geçiş temizliği ve uçtan uca doğrulama

**Files:**
- Modify: `src/features/staffing/components/wizard.tsx`, `src/features/staffing/organization-service.ts`, `src/features/auth/policy.ts`, `src/features/auth/nav.ts` (yalnızca tür uyumu gerekiyorsa), `tests/features/auth/policy.test.ts`; Delete: `tests/features/auth/policy-review-hierarchy.test.ts`
- Create: `e2e/fnb-reviews.spec.ts`

**Interfaces:**
- Consumes: Task 4 `listLocaStaffing`, `<LocaStep>`; Task 5 `listSectionHeads`, `<SectionHeadsCard>`; Task 6 `Organization.reviewHints`, `StaffPicker.hints`.
- Produces:
  - `Organization` iki alan kazanır: `locaStaffing: LocaStaffingRow[]`, `sectionHeads: SectionHead[]`.
  - Sihirbazda "Masa grupları" adımından sonra "Localar" adımı (`LocaStep`); "Özet" adımında "Kısım sorumluları" kartı (`SectionHeadsCard`); personel seçiciye `hints`.
  - `PolicyResource = { reviewerStaffIds?: readonly string[] }` — `teamLeaderStaffId` silinir; `can()` kuralı yalnızca `reviewerStaffIds` ile.

- [ ] **Step 1:** `policy.test.ts`'e ekle: `can(fnbUser, "reviews", "view", { teamLeaderStaffId: "s1" } as never)` artık `false` (alan tanınmaz); Task 2'deki dört vaka buraya taşınır, `policy-review-hierarchy.test.ts` silinir.
- [ ] **Step 2:** Çalıştır → FAIL; `teamLeaderStaffId`'yi kaldır, sihirbazı ve `getOrganization`'ı bağla → PASS. `grep -rn "teamLeaderStaffId" src tests` → boş.
- [ ] **Step 3:** `e2e/fnb-reviews.spec.ts` (şerit E2E portu/veritabanı): admin F&B yöneticisi ve iki F&B kullanıcısı oluşturur (personel kaydına bağlı: kaptan C, süpervizör S); F&B yöneticisi etkinlikte ekip (lider C), masa grubu (süpervizör S), bir loca grubu ("Grupsuz locaları gruplandır") ve kısım sorumlusu atar, değerlendirmeyi açar (Entertainment'tan). S girişte menüde Food & Beverage › Değerlendirmeler'i görür, C'yi kısa formla 4 yıldız değerlendirip tamamlar; C, S'yi listede görmez; `/leader/reviews` eski adresi yeni sayfaya yönlenir.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- e2e/fnb-reviews.spec.ts` → yeşil. Tarayıcıda 375px genişlikte loca adımı ve kısa form taşmıyor.
- [ ] **Step 5:** Commit: `feat(fnb): loca ve kısım sorumlusu adımları; eski değerlendirme kaynağı kaldırıldı`

---

## Kapsam dışı

Masa kategorisi ve casino tahsisi (Faz 4), planlama aşamaları ve "personel planı hazır" geçişi (Faz 2; bu faz loca/kısım verisini sağlar ama aşama önkoşuluna bağlamaz), yeni bildirim türleri, değerlendirme raporlarının Excel'e aktarımı, F&B iç kademelerinin (kaptan/süpervizör) kullanıcı düzeyi olarak modellenmesi — kademe veride personel görevinden (ekip lideri, grup süpervizörü, kısım sorumlusu) türetilir, `department_level` değişmez.

## Self-review notları

- Spec kapsamı: §4.4 loca → Task 1/4; Ekip Lideri taşıma → Task 9; hiyerarşik yetki → Task 2/7; kısa form → Task 3/8; geçmiş değerlendirme → Task 6; §4.1 `leader` kademeleri → Varsayım 1 ve "Kapsam dışı" son madde.
- Tür tutarlılığı: `ReviewBasis`, `reviewerStaffIds`, `REVIEW_ROUTES`, `LocaStaffingRow`, `SectionHead`, `ReviewHint`, `Organization` alanları görevler arasında aynı adla geçer.
- Review Focus 1 → Task 2 "kendini görmez" ve Task 7; 2 → Task 2/7 iki dayanak; 3 → Task 7 erişim kaybı; 4 → Task 1 CHECK ve Task 7 eski satır; 5 → Task 4 üç yol (kayıt, şablon, yerleşim).
