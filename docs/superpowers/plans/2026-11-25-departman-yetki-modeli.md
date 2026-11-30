# Departman ve Yetki Modeli (Faz 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Altı sabit rolün (admin, organizer, staff, leader, controller, venue_owner) yerine "Sistem Yöneticisi + departman üyelikleri (Entertainment, Food & Beverage, Casino) + modül bazında izinler" modelini kurmak.

**Architecture:** Yetki kararı tek yerde kalır (`features/auth/policy.ts` → `can/authorize`); karar girdisi artık rol değil, aktörün departman üyelikleri ve izin satırlarıdır. Geçiş "strangler" düzeniyle yapılır: yeni model önce eski rollerin yanına eklenir (`role = "user"` dalı), testler ve çağrı noktaları yeni modele taşınır, en son eski roller silinir; böylece her görev sonunda test paketi yeşildir. Her departmanın bir **tavan matrisi** vardır; yönetici tavanın tamamını, asistan silme hariç tamamını, kullanıcı yalnızca kendisine verilen izinlerin tavanla kesişimini alır; birden fazla üyelikte sonuç birleşimdir.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Better Auth, Zod 4, Vitest.

**Spec:** `docs/merit-yeniden-yapilandirma-raporu.md` — Bölüm 1.1 (kesinleşen kararlar) ve Bölüm 4.1 (yetki boşluğu). Plan bu belgeden hareket eder; uygulayan ikisini birlikte okur.

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Testler yerel PostgreSQL ister: `npm run db:start`.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa/eylem kodu yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- Çalışma `feat/departman-yetki-modeli` dalında yapılır. Çalışma ağacındaki ilgisiz değişiklikler (`web/package.json`, `web/scripts/pg.mjs`, `docs/merit-*`) commit'lere **eklenmez**; her commit yalnızca kendi dosyalarını `git add` eder.
- Arayüz metinleri, hata mesajları, test adları ve kod yorumları Türkçedir. Departman adları arayüzde: `Entertainment`, `Food & Beverage`, `Casino`. Düzey adları: `Yönetici`, `Yönetici Asistanı`, `Kullanıcı`. Admin etiketi: `Sistem Yöneticisi`.
- Departmanlar tam olarak üçtür. Check-in ayrı bir departman **değildir**; `check_in` modülü üzerinden verilen bir yetkidir.
- `users` ve `settings` modülleri yalnızca `admin` rolüne açıktır; hiçbir departman tavanında yer almaz.
- Yönetici Asistanı = Yönetici ile aynı, **`delete` fiili hariç**.
- Bir kullanıcı birden fazla departmana üye olabilir; departman başına tek üyelik (tek düzey).
- Kullanıcı düzeyindeki izinler oluşturma anında belirlenir, sonradan güncellenebilir. İzin satırı artık **verilen yetkidir** (kısıt değil).
- Veritabanı boş kurulacak; veri taşıma yazılmaz. Migration'lar yine de `drizzle/README.md` kurallarına uyar (tek işlem; `ADD VALUE` ile eklenen değer SQL'de kullanılmaz).
- HR kataloğundaki `departments` tablosuyla ad çakışması olmaz: yeni tablo `department_memberships`, enumlar `app_department` ve `department_level`.
- URL'ler bu fazda değişmez (`/leader/*` yolları kalır; yalnızca menüde Food & Beverage altında görünür).
- Her görev sonunda: `npm run typecheck`, `npm run lint`, `npm test` yeşil.

## Review Focus

1. **Üyeliği olmayan `user`** giriş yapar → hiçbir modüle erişemez, ana sayfa çökmeden "Henüz bir departmana atanmadınız" boş durumunu gösterir. (Task 3 ve Task 8 testleri)
2. **İki departmanlı kullanıcı**: bir modül bir tavanda geniş, diğerinde dar (ör. `venues`: F&B `vced`, Casino `v---`) → birleşim geçerli; hiçbir tavanda olmayan modüle izin kaydetme reddedilir. (Task 3, Task 6)
3. **Asistanın silme denemesi** sunucu eyleminde `forbidden` döner (yalnızca düğmenin gizlenmesi yetmez). (Task 3)
4. **`canView` olmadan `canCreate/canEdit/canDelete`** içeren izin satırı kaydedilemez; aksi hâlde kullanıcı göremediği kaydı değiştirebilir. (Task 6)
5. **Son etkin admin** `user` rolüne düşürülemez, pasife alınamaz, silinemez. (Task 6)
6. **`staffId`'si olmayan F&B kullanıcısı** `reviews` izni alsa da hiçbir ekibin değerlendirmesini göremez (tüm ekipleri değil). (Task 3)
7. **Düzey düşürme** (Yönetici → Kullanıcı, izinsiz) bir sonraki istekte geçerlidir; aktör her istekte veritabanından okunur, önbellek yoktur. (Task 3)

## Dosya haritası

| Dosya | Sorumluluk |
| --- | --- |
| `src/features/auth/departments.ts` (yeni) | Departman/düzey sözlüğü, etiketler, tavan matrisi (saf) |
| `src/features/auth/policy.ts` | `can/authorize`; departman dalı, sonunda tek dal |
| `src/features/auth/scope.ts` (yeni) | `isAdmin`, `inDepartment`, `ownTeamOnly`, `seesOnlyOwnEvents` (geçici) |
| `src/features/auth/session.ts` | `Actor` üyelik ve izinleri taşır |
| `src/db/schema/people.ts` | `department_memberships` tablosu, iki enum |
| `src/features/users/*` | Üyelik + izinle kullanıcı oluşturma/güncelleme |
| `src/features/auth/nav.ts`, `src/features/dashboard/modules.ts`, `src/components/layout/*` | Departman grupları, etiketler |
| `src/app/(app)/fnb/page.tsx` (yeni) | F&B giriş sayfası |
| `src/features/notifications/*`, `src/features/realtime/*` | Hedef kitle (audience) |
| `tests/helpers/actors.ts` (yeni) | Testlerde aktör üretimi |

---

### Task 1: Departman sözlüğü ve tavan matrisi

**Files:**
- Create: `src/features/auth/departments.ts`
- Test: `tests/features/auth/departments.test.ts`

**Interfaces:**
- Consumes: `Module`, `Verb` türleri (`policy.ts`, yalnızca `import type`).
- Produces:
  - `DEPARTMENTS = ["entertainment","fnb","casino"] as const`, `type Department`
  - `DEPARTMENT_LEVELS = ["manager","assistant","member"] as const`, `type DepartmentLevel`
  - `type Membership = { department: Department; level: DepartmentLevel }`
  - `DEPARTMENT_LABELS: Record<Department,string>`, `LEVEL_LABELS: Record<DepartmentLevel,string>`
  - `ceilingOf(department: Department, module: Module): readonly Verb[]`
  - `grantableCeiling(memberships: readonly Membership[]): Partial<Record<Module, readonly Verb[]>>` — yalnızca `member` düzeyindeki üyeliklerin tavan birleşimi (izin formu ve doğrulama bunu kullanır).

Tavan matrisi (v=view c=create e=edit d=delete; yazılmayan modül kapalı):

| Modül | entertainment | fnb | casino |
| --- | --- | --- | --- |
| events | vced | v--- | v--- |
| invitations | vced | — | — |
| notifications | vced | v--- | v--- |
| venues | v--- | vced | v--- |
| staff | — | vced | — |
| reviews | — | vced | — |
| reservations | — | — | vced |
| customers | — | — | vced |
| check_in | vc-- | vc-- | vc-- |
| users, settings | — | — | — |

- [ ] **Step 1: Başarısız testi yaz**

```ts
describe("departman tavanı", () => {
  it("sözlük sabittir", () => {
    expect(DEPARTMENTS).toEqual(["entertainment", "fnb", "casino"]);
    expect(DEPARTMENT_LEVELS).toEqual(["manager", "assistant", "member"]);
    expect(DEPARTMENT_LABELS).toEqual({ entertainment: "Entertainment", fnb: "Food & Beverage", casino: "Casino" });
    expect(LEVEL_LABELS).toEqual({ manager: "Yönetici", assistant: "Yönetici Asistanı", member: "Kullanıcı" });
  });
  it("matris tablodaki gibidir", () => {
    // Yukarıdaki tablonun 11 modül × 3 departman hücresinin tamamı elle yazılır ("vced" gösterimiyle).
  });
  it("users ve settings hiçbir tavanda yoktur", () => {
    for (const d of DEPARTMENTS) for (const m of ["users", "settings"] as const) expect(ceilingOf(d, m)).toEqual([]);
  });
  it("grantableCeiling yalnızca member üyeliklerini birleştirir", () => {
    const g = grantableCeiling([{ department: "fnb", level: "member" }, { department: "casino", level: "manager" }]);
    expect(g.venues).toEqual(["view", "create", "edit", "delete"]);
    expect(g.reservations).toBeUndefined();
    expect(grantableCeiling([])).toEqual({});
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/features/auth/departments.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `departments.ts` dosyasını yukarıdaki arayüz ve matrisle yaz (matris `Record<Department, Partial<Record<Module, readonly Verb[]>>>`).
- [ ] **Step 4:** Aynı komut → PASS. `npm run typecheck` → temiz.
- [ ] **Step 5:** Commit: `feat(auth): departman sözlüğü ve tavan matrisi`

---

### Task 2: Şema — üyelik tablosu ve `user` rol değeri

**Files:**
- Modify: `src/db/schema/people.ts`, `src/features/auth/roles.ts`, `src/components/layout/role-labels.ts`
- Create: `drizzle/0012_*.sql` (+ `drizzle/meta`), `tests/db/department-memberships.test.ts`
- Modify: `tests/helpers/factories.ts`

**Interfaces:**
- Produces:
  - `appDepartment = pgEnum("app_department", DEPARTMENTS)`, `departmentLevel = pgEnum("department_level", DEPARTMENT_LEVELS)`
  - `departmentMemberships` tablosu: `id uuid pk default random`, `user_id uuid not null → users.id on delete cascade`, `department app_department not null`, `level department_level not null`, `created_at timestamptz not null default now()`, `unique(user_id, department)`
  - `ROLES` sonuna `"user"` eklenir (geçici: yedi değer); `ROLE_LABELS.user = "Kullanıcı"`, `ROLE_LABELS.admin = "Sistem Yöneticisi"`.
  - `createMembership(ex, { userId, department, level })` fabrika işlevi.

- [ ] **Step 1: Başarısız testi yaz** — mevcut DB testlerinin kurulum düzenini izle (`tests/db/` veya `tests/features/users/` içindeki bir test örnek alınır):

```ts
it("aynı kullanıcı aynı departmana iki kez eklenemez", async () => {
  const u = await createUser(tx, { role: "user" });
  await createMembership(tx, { userId: u.id, department: "fnb", level: "member" });
  await expect(createMembership(tx, { userId: u.id, department: "fnb", level: "manager" })).rejects.toSatisfy(
    (e) => pgErrorCode(e) === "23505",
  );
});
it("aynı kullanıcı iki ayrı departmana eklenebilir", async () => { /* fnb + casino → 2 satır */ });
it("kullanıcı silinince üyelikleri de silinir", async () => { /* delete users → 0 satır */ });
```

- [ ] **Step 2:** Testi çalıştır → FAIL (`createMembership` / tablo yok).
- [ ] **Step 3:** Şemayı ve `ROLES`'u güncelle; `npm run db:generate` ile migration üret. Üretilen SQL'de `ALTER TYPE … ADD VALUE 'user'` ve iki `CREATE TYPE` + `CREATE TABLE` bulunmalı; `'user'` değeri SQL içinde başka yerde **geçmemeli** (README Kural 2). `npm run db:migrate`.
- [ ] **Step 4:** Fabrikayı ekle; testi çalıştır → PASS. `npm test` → tümü yeşil.
- [ ] **Step 5:** Commit: `feat(db): departman üyelikleri tablosu ve user rolü`

---

### Task 3: Aktör üyelik/izin taşır; `can()` departman dalı

**Files:**
- Modify: `src/features/auth/session.ts`, `src/features/auth/permissions.ts`, `src/features/auth/policy.ts`, `src/lib/action.ts`
- Create: `src/features/auth/scope.ts`
- Test: `tests/features/auth/policy-departments.test.ts`, `tests/features/auth/session.test.ts` (varsa genişlet), `tests/features/auth/scope.test.ts`

**Interfaces:**
- Consumes: Task 1 `Membership`, `ceilingOf`; Task 2 `departmentMemberships`.
- Produces:
  - `Actor = { id; username; role; staffId; memberships: Membership[]; permissions: PermissionRow[] }` — `getActorFromHeaders` ikisini de yükler.
  - `PolicyActor = { id; role; staffId; memberships?: readonly Membership[]; permissions?: readonly PermissionRow[] }` (opsiyonellik Task 10'da kalkar).
  - `loadMemberships(userId: string): Promise<Membership[]>` (`permissions.ts`).
  - `ActorWithPermissions = Actor`; `withPermissions(actor)` aktörü olduğu gibi döndürür; `requirePolicyActor` imzası aynı kalır.
  - `lib/action.ts`: ayrı `loadPermissions` çağrısı kalkar; `authorize(actor, …)` doğrudan aktörle çağrılır. Test bağımlılığı `ActionDeps.getActor` aynı.
  - `scope.ts`:
    - `isAdmin(actor: { role: Role }): boolean`
    - `inDepartment(actor: PolicyActor, department: Department, levels?: readonly DepartmentLevel[]): boolean`
    - `ownTeamOnly(actor: PolicyActor): boolean` — eski `leader` rolü **veya** `user` olup F&B'de yönetici/asistan olmayan.
    - `seesOnlyOwnEvents(actor: { role: Role }): boolean` — `role === "organizer"` (Task 10'da silinir).

`can()` kuralı, `role === "user"` için (eski roller BASELINE dalında değişmeden kalır):

1. `users`/`settings` → ret.
2. Üyeliklerden en az biri izin veriyorsa kabul: `ceilingOf(department, module)` fiili içermeli **ve** düzey `manager` ise tamam; `assistant` ise fiil `delete` değilse tamam; `member` ise aktörün o modüldeki izin satırında ilgili bayrak `true` ise tamam.
3. `module === "reviews"` ve `ownTeamOnly(actor)` ise ek koşul: `actor.staffId !== null && resource?.teamLeaderStaffId === actor.staffId`.

- [ ] **Step 1: Başarısız politika testini yaz** — `policy.test.ts`'teki "vced" tablo düzeniyle, kaynak verilmeden:

```ts
const user = (memberships: Membership[], grants: Partial<Record<Module, string>> = {}, staffId: string | null = null) =>
  ({ id: "u1", role: "user" as const, staffId, memberships, permissions: rowsFrom(grants) });

const CASES: [string, PolicyActor, Partial<Row>][] = [
  ["entertainment yönetici", user([m("entertainment", "manager")]),
    { events: "vced", invitations: "vced", notifications: "vced", venues: "v---", check_in: "vc--" }],
  ["entertainment asistan", user([m("entertainment", "assistant")]),
    { events: "vce-", invitations: "vce-", notifications: "vce-", venues: "v---", check_in: "vc--" }],
  ["fnb yönetici", user([m("fnb", "manager")]),
    { events: "v---", venues: "vced", staff: "vced", reviews: "vced", check_in: "vc--", notifications: "v---" }],
  ["casino yönetici", user([m("casino", "manager")]),
    { events: "v---", reservations: "vced", customers: "vced", venues: "v---", check_in: "vc--", notifications: "v---" }],
  ["casino kullanıcı, tavan dışı izin yok sayılır",
    user([m("casino", "member")], { reservations: "vc--", staff: "vced" }), { reservations: "vc--" }],
  ["izinsiz kullanıcı", user([m("casino", "member")]), {}],
  ["iki departman birleşimi", user([m("fnb", "member"), m("casino", "manager")], { venues: "vce-" }),
    { venues: "vce-", events: "v---", reservations: "vced", customers: "vced", check_in: "vc--", notifications: "v---" }],
  ["üyeliksiz", user([]), {}],
];
// Her vaka için 11 modül × 4 fiil karşılaştırılır; yazılmayan modül "----" beklenir.

it("asistan silemez", () => expect(() => authorize(user([m("fnb", "assistant")]), "staff", "delete")).toThrow(ForbiddenError));
it("F&B kullanıcısı yalnızca kendi ekibinin değerlendirmesine erişir", () => {
  const a = user([m("fnb", "member")], { reviews: "vce-" }, "s1");
  expect(can(a, "reviews", "view", { teamLeaderStaffId: "s1" })).toBe(true);
  expect(can(a, "reviews", "view", { teamLeaderStaffId: "s2" })).toBe(false);
  expect(can(a, "reviews", "view")).toBe(false);
});
it("staffId'siz F&B kullanıcısı hiçbir ekibe erişemez", () => {
  expect(can(user([m("fnb", "member")], { reviews: "vced" }), "reviews", "view", { teamLeaderStaffId: "s1" })).toBe(false);
});
it("F&B yöneticisi tüm ekiplere erişir", () => {
  expect(can(user([m("fnb", "manager")]), "reviews", "edit", { teamLeaderStaffId: "s9" })).toBe(true);
});
```

- [ ] **Step 2:** `npx vitest run tests/features/auth/policy-departments.test.ts` → FAIL.
- [ ] **Step 3:** `scope.ts` ve `can()` departman dalını yaz; `scope.test.ts` dört yardımcının doğruluk tablosunu içerir.
- [ ] **Step 4:** Oturum testi (DB): `user` rolünde, F&B `member` üyeliği ve `venues` izin satırı olan kullanıcı için `getActorFromHeaders` → `memberships` ve `permissions` dolu; üyelik `manager`→`member` güncellenince **sonraki çağrıda** yeni değer döner (Review Focus 7). `session.ts`, `permissions.ts`, `action.ts` değişikliklerini yap.
- [ ] **Step 5:** `Actor` literal'i kuran mevcut testlerde tür hatası çıkarsa `memberships: [], permissions: []` ekle (davranış değişmez). `npm run typecheck && npm test` → yeşil.
- [ ] **Step 6:** Commit: `feat(auth): departman üyeliğine dayalı yetki dalı`

---

### Task 4: Test aktör yardımcısı ve testlerin yeni modele taşınması

**Files:**
- Create: `tests/helpers/actors.ts`
- Modify: `tests/**` içinde rol literal'i kullanan dosyalar (≈67 dosya, ≈348 kullanım)

**Interfaces:**
- Produces (`tests/helpers/actors.ts`):
  - `adminActor(o?: Partial<Actor>): Actor`
  - `managerActor(department: Department, o?): Actor`
  - `assistantActor(department: Department, o?): Actor`
  - `memberActor(department: Department, grants: Partial<Record<Module, string>>, o?): Actor` — `"vce-"` gösterimi
  - `noAccessActor(o?): Actor` — `user`, üyeliksiz
  - `persistActor(ex, actor): Promise<Actor>` — `createUser` + `createMembership` + izin satırlarını yazar, gerçek `id` ile döner (DB testleri için)

Taşıma eşlemesi (testin **niyetine** göre):

| Testteki eski aktör | Yeni aktör |
| --- | --- |
| `admin` | `adminActor()` |
| `organizer` — etkinlik/davetiye/bildirim işi | `managerActor("entertainment")` |
| `organizer` — mekân/ekip/vardiya/değerlendirme işi | `managerActor("fnb")` |
| `organizer` — rezervasyon/müşteri/misafir işi | `managerActor("casino")` |
| `staff` (rezervasyon görevlisi) | `memberActor("casino", { reservations: "vce-", customers: "v---", check_in: "vc--" })` |
| `leader` | `memberActor("fnb", { reviews: "vce-", check_in: "vc--", notifications: "v---" }, { staffId })` |
| `controller` | `memberActor("casino", { check_in: "vc--" })` |
| "yetkisiz" amaçlı herhangi bir rol | `noAccessActor()` ya da ilgisiz departmanın yöneticisi |

**Bu görevde dokunulmayanlar** (Task 8/9/10'da yeniden yazılır ya da silinir): `tests/features/auth/policy.test.ts`, `nav.test.ts`, `tests/features/dashboard/modules.test.ts`, bildirim hedef rolü testleri, "organizatör yalnızca kendi etkinliğini görür" ve `venue_owner` sahiplik testleri.

- [ ] **Step 1:** `actors.ts` için kendi testini yaz (`tests/helpers/actors.test.ts`): `can(managerActor("fnb"), "staff", "delete") === true`, `can(assistantActor("fnb"), "staff", "delete") === false`, `memberActor("casino", { reservations: "vc--" }).permissions` tek satır ve bayrakları doğru, `persistActor` sonrası DB'de 1 üyelik + 1 izin satırı.
- [ ] **Step 2:** Çalıştır → FAIL; yardımcıyı yaz → PASS.
- [ ] **Step 3:** Testleri özellik klasörü bazında taşı (her klasör sonrası `npx vitest run tests/features/<klasör>`): events, invitations, notifications(hedef rol testleri hariç) → venue, staffing, reviews → reservations, customers, check-in → uploads, realtime, dashboard, users, kalanlar. Bir test yeni aktörle kırılıyorsa ve neden **tavan matrisi** ise (ör. F&B yöneticisi `events` düzenleyemez) testi değiştirme: Task 5'e not düş, o dosyayı Task 5'te taşı.
- [ ] **Step 4:** `npm run typecheck && npm test` → yeşil. `grep -rn 'role: "\(organizer\|staff\|leader\|controller\|venue_owner\)"' tests` çıktısı yalnızca "dokunulmayanlar" listesindeki dosyaları göstermeli.
- [ ] **Step 5:** Commit: `test: aktörleri departman modeline taşı`

---

### Task 5: Rol denetimlerini `scope.ts`'e topla; modül sınırlarını departmanlara hizala

**Files:**
- Modify (doğrudan `actor.role` karşılaştıran her dosya): `check-in/read-service.ts`, `customers/notes-service.ts`, `customers/queries.ts`, `dashboard/service.ts`, `events/access.ts`, `events/service.ts`, `reservations/queries.ts`, `reviews/leader-scope.ts`, `reviews/queries.ts`, `reviews/staff-summary.ts`, `reviews/service.ts`, `staffing/team-cards.ts`, `uploads/access.ts`, `staffing/access.ts`, `invitations/templates.ts`, `staffing/templates-service.ts`, `venue/templates-service.ts`, `app/(app)/leader/reviews/[eventId]/page.tsx` (hepsi `src/features/` ya da `src/app/` altında) ve admin denetimi yapan users/settings/reservations dosyaları
- Test: taşınan dosyaların mevcut testleri + `tests/features/staffing/authorization.test.ts`, `tests/features/venue/authorization.test.ts` (yeni)

**Interfaces:**
- Consumes: Task 3 `isAdmin`, `ownTeamOnly`, `seesOnlyOwnEvents`, `inDepartment`.
- Produces: `src/features` ve `src/app` içinde `actor.role ===` / `!==` karşılaştırması yalnızca `policy.ts` ve `scope.ts` içinde kalır.

Modül hizalaması (F&B `events` üzerinde yalnızca `view` sahibi olduğu için gerekli):
- Ekip organizasyonu (staffing) eylem ve sorguları `events` yerine **`staff`** modülüyle yetkilendirilir (`staffing/access.ts` ve staffing `action-defs`).
- Etkinliğe bağlı salon yerleşimi (venue editörü: masa/loca/servis noktası yerleştirme) `events` yerine **`venues`** modülüyle yetkilendirilir. Etkinliğin kendisini okuma `events:view` olarak kalır.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// staffing
it("F&B yöneticisi ekip organizasyonunu düzenler", /* managerActor("fnb") ile bir staffing eylemi → ok: true */);
it("Entertainment yöneticisi ekip organizasyonunu düzenleyemez", /* → code: "forbidden" */);
// venue
it("F&B yöneticisi etkinlik yerleşimini kaydeder", /* ok: true */);
it("Casino yöneticisi yerleşimi görür ama kaydedemez", /* view ok, save → forbidden */);
it("F&B asistanı yerleşimden masa silemez", /* delete eylemi → forbidden */);
```

- [ ] **Step 2:** Çalıştır → FAIL (şu an `events` modülü soruluyor).
- [ ] **Step 3:** Modül hizalamasını yap; `grep -rn 'module: "events"' src/features/staffing src/features/venue` sonucu yalnızca etkinliği okuyan yerleri göstermeli.
- [ ] **Step 4:** Rol karşılaştırmalarını yardımcı çağrılarına çevir (davranış aynı kalır): `=== "admin"` → `isAdmin`, `=== "organizer"` → `seesOnlyOwnEvents`, `=== "leader"` → `ownTeamOnly`. Şablon sahipliği kuralı ("admin ya da oluşturan") aynen kalır.
- [ ] **Step 5:** `grep -rnE 'role (===|!==) "' src --include=*.ts --include=*.tsx` → yalnızca `policy.ts`, `scope.ts`. Task 4'ten ertelenen test dosyalarını taşı. `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 6:** Commit: `refactor(auth): rol denetimlerini scope yardımcılarına topla; staffing ve yerleşim modüllerini hizala`

---

### Task 6: Kullanıcı servisi — üyelik ve izinle oluşturma/güncelleme

**Files:**
- Modify: `src/features/users/schemas.ts`, `service.ts`, `types.ts`, `action-defs.ts`
- Test: `tests/features/users/memberships.test.ts`, mevcut `tests/features/users/*.test.ts`

**Interfaces:**
- Consumes: Task 1 `DEPARTMENTS`, `DEPARTMENT_LEVELS`, `grantableCeiling`; Task 2 tablo.
- Produces:
  - `PERMISSION_MODULES`: `users` ve `settings` çıkar, `reviews` eklenir → `events, invitations, notifications, venues, staff, reviews, reservations, customers, check_in`.
  - `membershipSchema = z.object({ department: z.enum(DEPARTMENTS), level: z.enum(DEPARTMENT_LEVELS) })`
  - `createUserSchema`: `role: z.enum(["admin","user"])`, `memberships: membershipSchema[]` (departman tekil), `permissions: permissionRowSchema[]` (modül tekil) eklenir.
  - `setMembershipsSchema = { id, memberships }`, eylem `setUserMemberships`; mevcut `setPermissions` eylemi kalır.
  - `UserDetail` türüne `memberships: Membership[]` eklenir (liste ve ayrıntı sorguları doldurur).
  - Saf doğrulayıcı `checkAccess(role, memberships, permissions): string | null` (`users/access-rules.ts`): hata mesajı ya da `null`.

Kurallar (`checkAccess`, hepsi `DomainError("invalid", …)` olarak yüzeye çıkar):
- `role === "admin"` → `memberships` ve `permissions` boş olmalı: "Sistem yöneticisine departman ya da izin atanmaz".
- `role === "user"` → en az bir üyelik: "En az bir departman seçin".
- İzin satırında `canView` yokken diğer bayraklardan biri varsa: "Görüntüleme izni olmadan diğer izinler verilemez".
- İzin satırının modülü/fiili `grantableCeiling(memberships)` dışında ise: "Bu izin seçilen departmanların kapsamı dışında".
- Tüm bayrakları `false` olan satır kaydedilmez (sessizce atılır).
- Üyelik değişince artık tavan dışında kalan izin satırları aynı işlemde silinir.
- Son etkin admin korunur (rol düşürme, pasife alma, silme): "Son sistem yöneticisi kaldırılamaz". Mevcut koruma varsa testle sabitlenir, yoksa eklenir.
- Oluşturma tek işlemde: kullanıcı + üyelikler + izinler; herhangi biri hata verirse hiçbir satır kalmaz.

- [ ] **Step 1: Başarısız testleri yaz** — `access-rules` için saf tablo testi (yukarıdaki beş mesajın her biri + geçerli üç örnek) ve servis için DB testleri:

```ts
it("kullanıcı üyelik ve izinleriyle tek işlemde oluşturulur", /* fnb member + venues "vce-" → 1 user, 1 membership, 1 permission */);
it("tavan dışı izin tüm oluşturmayı geri alır", /* casino member + staff izni → invalid; users tablosunda satır yok */);
it("iki departmanlı kullanıcı oluşturulur", /* fnb manager + casino member, reservations "vc--" */);
it("üyelik kaldırılınca tavan dışı kalan izinler silinir", /* fnb+casino member, venues "vce-" → fnb çıkarılır → venues satırı yok */);
it("son etkin admin user rolüne düşürülemez / pasife alınamaz / silinemez");
it("admin olmayan aktör üyelik atayamaz", /* managerActor("entertainment") → forbidden */);
```

- [ ] **Step 2:** Çalıştır → FAIL.
- [ ] **Step 3:** `access-rules.ts`, şemalar, servis ve eylemleri yaz. İzin satırlarının anlamı artık "verilen yetki"dir; servis yorumlarındaki "kısıt" ifadeleri düzeltilir.
- [ ] **Step 4:** Mevcut users testlerinde eski rol/kısıt varsayımlarını güncelle. `npm run typecheck && npm test` → yeşil.
- [ ] **Step 5:** Commit: `feat(users): departman üyeliği ve izinlerle kullanıcı yönetimi`

---

### Task 7: Kullanıcı yönetimi arayüzü

**Files:**
- Modify: `src/features/users/components/*` (oluşturma formu, düzenleme formu, `permissions-form.tsx`, kullanıcı listesi), `src/app/(app)/admin/users/**`
- Create: `src/features/users/components/membership-fields.tsx`
- Test: `tests/features/users/form-model.test.ts`

**Interfaces:**
- Consumes: Task 6 şemaları ve eylemleri; Task 1 etiketler ve `grantableCeiling`.
- Produces: saf form modeli `src/features/users/form-model.ts`:
  - `permissionGrid(memberships: Membership[]): { module: Module; label: string; verbs: Verb[] }[]` — yalnızca `member` üyeliklerin tavanındaki modüller, `PERMISSION_MODULES` sırasıyla.
  - `pruneGrants(grants: PermissionRow[], memberships: Membership[]): PermissionRow[]` — üyelik değişince tavan dışını atar.
  - `accessSummary(role, memberships): string` — liste için: `"Sistem Yöneticisi"`, `"Food & Beverage · Yönetici, Casino · Kullanıcı"`, üyeliksiz: `"Departman atanmamış"`.

Davranış:
- Rol seçimi iki seçenek: "Sistem Yöneticisi" / "Departman kullanıcısı". Admin seçilince departman ve izin alanları gizlenir.
- Departman başına bir satır: onay kutusu + düzey seçimi (Yönetici / Yönetici Asistanı / Kullanıcı).
- İzin tablosu yalnızca en az bir üyelik `Kullanıcı` düzeyindeyken görünür; başlık "İzin ver" (eski "Kısıtla" dili kalkar). Satırlar `permissionGrid` ile; tavanda olmayan fiilin kutusu gösterilmez. `Görüntüle` kapatılınca aynı satırın diğer kutuları da kapanır; diğer kutulardan biri açılınca `Görüntüle` açılır.
- Yönetici/asistan düzeyi için tablo yerine salt-okunur açıklama: "Departmanın tüm modülleri (asistan: silme hariç)".
- Aynı tablo oluşturma ve düzenleme ekranında kullanılır (izin oluşturma anında verilir).
- Liste sütunu "Rol" yerine "Erişim" (`accessSummary`).

- [ ] **Step 1:** `form-model.test.ts` yaz: `permissionGrid([fnb member])` → venues, staff, reviews tam fiil; events ve notifications yalnız `view`; check_in `view, create`; `permissionGrid([fnb manager])` → `[]`; `pruneGrants` ve `accessSummary` için üçer örnek (yukarıdaki metinler birebir).
- [ ] **Step 2:** Çalıştır → FAIL; `form-model.ts` yaz → PASS.
- [ ] **Step 3:** Bileşenleri güncelle. Mevcut form düzenini ve bileşen kitaplığını kullan; yeni tasarım dili getirme.
- [ ] **Step 4:** Tarayıcıda doğrula (`preview_start` ile dev sunucu, admin girişi): (a) F&B Kullanıcı + `venues` görüntüle/düzenle ile kullanıcı oluştur → listede "Food & Beverage · Kullanıcı"; (b) aynı kullanıcıya Casino Yönetici ekle → özet iki departmanı gösterir; (c) F&B üyeliğini kaldır → izin tablosu kaybolur, kayıt sonrası `venues` izni silinmiş; (d) 375px genişlikte form taşmıyor.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(users): departman ve izin atama arayüzü`

---

### Task 8: Menü, başlatıcı ve kabuk — departman grupları

**Files:**
- Modify: `src/features/auth/nav.ts`, `src/features/dashboard/modules.ts`, `src/components/layout/shell-nav.ts`, `src/components/layout/role-labels.ts`, `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`
- Create: `src/app/(app)/fnb/page.tsx`, `src/features/events/fnb-list.ts`
- Test: `tests/features/auth/nav.test.ts` (yeniden yazılır), `tests/features/dashboard/modules.test.ts` (yeniden yazılır), `tests/components/layout/shell-nav.test.ts`, `tests/features/events/fnb-list.test.ts`

**Interfaces:**
- Consumes: Task 3 `inDepartment`, `isAdmin`; Task 1 etiketler.
- Produces:
  - `NavGroupKey = "entertainment" | "fnb" | "casino" | "check_in" | "admin" | "general"`
  - `NavGroup.departments: readonly Department[] | null` — doluysa grup yalnızca admin'e ve o departmanların üyelerine görünür; `null` ise yalnızca öğe izni belirler.
  - `buildShellNav(groups: readonly NavGroupView[]): ShellNav` — `role` parametresi ve "leader" varyantı kalkar.
  - `actorLabel(actor: PolicyActor): string` (`role-labels.ts`) — `"Sistem Yöneticisi"`; tek üyelik `"Casino · Yönetici"`; çoklu `"Food & Beverage +1"`; üyeliksiz `"Kullanıcı"`. `ROLE_LABELS` kaldırılır.
  - `landingFor(actor: PolicyActor): string` (`modules.ts`, `roleLanding` yerine) — tek görünür grup varsa onun ilk öğesi, aksi hâlde `"/"`.
  - `listEventsForFnb(actor): Promise<{ id; name; startsAt; hasLayout: boolean; teamCount: number }[]>` — yaklaşan etkinlikler, `venues:view` ister.

Gruplar ve öğeler (sıra bağlayıcı):

| Grup (etiket, departments) | Öğeler `href · etiket · modül` |
| --- | --- |
| entertainment (Entertainment, `["entertainment"]`) | `/dashboard · Pano · events`, `/events · Etkinlikler · events`, `/templates · Davetiye Şablonları · invitations` |
| fnb (Food & Beverage, `["fnb"]`) | `/fnb · Etkinlikler · venues`, `/venues · Yerleşim Şablonları · venues`, `/staff · Ekipler · staff`, `/leader · Ekip Panosu · reviews`, `/leader/events · Ekip Etkinlikleri · reviews`, `/leader/team · Ekibim · reviews`, `/leader/reviews · Değerlendirmeler · reviews`, `/leader/reports · Raporlar · reviews` |
| casino (Casino, `["casino"]`) | `/reservations · Rezervasyonlar · reservations`, `/customers · Müşteriler · customers`, `/guests · Misafirler · customers` |
| check_in (Check-in, `null`) | `/check-in · Check-in · check_in` |
| admin (Sistem Yönetimi, `null`) | `/admin · Yönetim Paneli · users`, `/admin/users · Kullanıcılar · users`, `/settings/table-types · Masa Tipleri · settings`, `/admin/settings · Sistem Ayarları · settings` |
| general (Genel, `null`) | `/notifications · Bildirimler · notifications` |

`extraPrefixes` mevcut değerleriyle taşınır (`/import/assignments`, `/import/template` → fnb; `/import/reservations` → casino). `/fnb` sayfası her etkinlik için iki bağlantı verir: salon yerleşimi ve ekip organizasyonu (mevcut etkinlik alt sayfalarına).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("gruplar ve öğeler tablodaki sıradadır", /* NAV_ITEMS 20 öğe, [href,label,module,group] birebir */);
it("F&B yöneticisi Entertainment grubunu görmez", () => {
  expect(visibleNavGroups(managerActor("fnb")).map((g) => g.key)).toEqual(["fnb", "check_in", "general"]);
});
it("Entertainment yöneticisi", /* ["entertainment","check_in","general"] */);
it("Casino kullanıcısı yalnızca izinli öğeleri görür", () => {
  const a = memberActor("casino", { reservations: "v---" });
  expect(visibleNavItems(a).map((i) => i.href)).toEqual(["/reservations"]);
});
it("staffId'li F&B kullanıcısı ekip öğelerini görür", /* reviews izni + staffId → /leader… beş öğe */);
it("admin altı grubun hepsini görür");
it("üyeliksiz kullanıcı hiçbir grup görmez", () => expect(visibleNavGroups(noAccessActor())).toEqual([]));
it("actorLabel", /* yukarıdaki dört metin birebir */);
it("landingFor: tek grup → ilk öğe; çok grup ya da hiç → '/'");
```

- [ ] **Step 2:** Çalıştır → FAIL.
- [ ] **Step 3:** `nav.ts`, `shell-nav.ts`, `role-labels.ts`, `modules.ts` (başlatıcı kartları aynı altı gruba göre), `layout.tsx` (`actorLabel`, `buildShellNav(groups)`) güncelle.
- [ ] **Step 4:** `page.tsx`: görünür grup yoksa boş durum — başlık "Henüz bir departmana atanmadınız", metin "Erişim için sistem yöneticinize başvurun." (Review Focus 1).
- [ ] **Step 5:** `fnb-list.ts` testi (DB): yaklaşan iki etkinlikten yerleşimi olanın `hasLayout === true`; `managerActor("entertainment")` için `ForbiddenError` değil — Entertainment `venues:view` sahibidir, liste döner; `noAccessActor()` → `ForbiddenError`. Sayfayı yaz.
- [ ] **Step 6:** Tarayıcıda doğrula: F&B yöneticisi girişinde üst menüde Food & Beverage + Check-in; `/fnb` listesi açılıyor; `/events/…` düzenleme sayfasına elle gidince 403. `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 7:** Commit: `feat(nav): menü ve başlatıcıyı departmanlara göre düzenle`

---

### Task 9: Bildirim hedef kitlesi ve gerçek zamanlı yayın

**Files:**
- Modify: `src/db/schema/system.ts`, `src/features/notifications/{schemas,service}.ts` ve bileşenleri, `src/features/realtime/{events,hub,listener,access}.ts`
- Create: `drizzle/0013_*.sql`
- Test: `tests/features/notifications/*.test.ts`, `tests/features/realtime/*.test.ts`

**Interfaces:**
- Produces:
  - `notificationAudience = pgEnum("notification_audience", ["all","admin","entertainment","fnb","casino"])`; sütun `target_role` → `audience`. Eski `notification_target_role` türü silinir.
  - `AUDIENCES` (schemas.ts, `TARGET_ROLES` yerine); `createNotificationSchema.audience` (hata: "Geçersiz hedef kitle").
  - `visibleAudiences(actor: PolicyActor): Audience[]` — admin: beşi de; diğerleri: `"all"` + üye olduğu departmanlar.
  - Gerçek zamanlı olay yükünde `targetRole` alanı `audience` olur; hub dağıtımı `visibleAudiences(actor).includes(event.audience)` ile yapılır.
  - Arayüz etiketleri: Herkes, Sistem Yöneticileri, Entertainment, Food & Beverage, Casino.

Migration elle yazılır (dosya başına neden notu): sütunu `text`e çevir → `leader`→`fnb`, `staff`→`casino` → eski türü sil → yeni türü oluştur → sütunu yeni türe çevir ve `audience` olarak yeniden adlandır. `npm run db:generate` sonrası "No schema changes" beklenir.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("visibleAudiences", () => {
  expect(visibleAudiences(adminActor())).toEqual(["all", "admin", "entertainment", "fnb", "casino"]);
  expect(visibleAudiences(managerActor("fnb"))).toEqual(["all", "fnb"]);
  expect(visibleAudiences(noAccessActor())).toEqual(["all"]);
});
it("iki departmanlı kullanıcı iki kitlenin bildirimini de görür");
it("Casino'ya gönderilen bildirim F&B kullanıcısının listesinde ve okunmamış sayısında yoktur");
it("hub: fnb hedefli olay yalnızca fnb üyesi ve admin abonelere ulaşır");
it("Entertainment asistanı bildirim oluşturur ama silemez");
```

- [ ] **Step 2:** Çalıştır → FAIL.
- [ ] **Step 3:** Şema + migration + servis + realtime + bileşenleri güncelle; `npm run db:migrate`.
- [ ] **Step 4:** `grep -rn "targetRole\|target_role\|TARGET_ROLES" src tests` → boş. `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 5:** Commit: `feat(notifications): hedef kitle departmanlara göre`

---

### Task 10: Eski rolleri kaldır

**Files:**
- Modify: `src/features/auth/{roles,policy,scope,nav}.ts`, `src/db/schema/auth.ts`, `src/features/events/{access,service}.ts`, Task 5'te `seesOnlyOwnEvents` çağıran tüm dosyalar, `scripts/create-admin*.{mjs,ts}` (yalnızca tür uyumu), `scripts/migrate-legacy/**` (derlenmiyorsa)
- Create: `drizzle/0014_*.sql`
- Test: `tests/features/auth/policy.test.ts` (yeniden yazılır; `policy-departments.test.ts` buraya birleştirilir), eski sahiplik testleri silinir

**Interfaces:**
- Produces:
  - `ROLES = ["admin", "user"] as const`.
  - `PolicyActor.memberships` ve `.permissions` zorunlu.
  - `policy.ts`: `BASELINE`, `ORGANIZER_MODULES`, `venue_owner`/`leader` sahiplik dalları silinir; `PolicyResource = { teamLeaderStaffId?: string }` (`ownerId` kalkar).
  - `scope.ts`: `seesOnlyOwnEvents` silinir; `ownTeamOnly` yalnızca departman kuralını içerir.
  - `canAccessEvent` silinir; çağrı noktaları koşulsuz hâle gelir. `events.organizerId` sütunu **kalır** (kaydı kimin oluşturduğu bilgisi), yetki kararında kullanılmaz.
  - `user_permissions.can_view` varsayılanı `false` olur.

Migration elle yazılır (dosya başına neden notu):
`DELETE FROM user_permissions` (eski satırlar kısıt anlamındaydı) → `users.role` varsayılanını kaldır, sütunu `text`e çevir → `admin` dışındaki tüm değerleri `'user'` yap → eski rol türünü sil → `('admin','user')` ile yeniden oluştur → sütunu yeni türe çevir (varsayılan varsa `'user'`) → `can_view` varsayılanını `false` yap. Dönüşüm `text` üzerinde yapıldığı için README Kural 2 ihlal edilmez. `npm run db:generate` sonrası "No schema changes" beklenir.

- [ ] **Step 1:** `policy.test.ts`'i yeniden yaz: `ROLES` iki değer; admin her modülde `vced`; Task 3'teki sekiz vaka + ek vakalar; "users ve settings hiçbir departman aktörüne açılmaz" (her departman × her düzey için 2 modül × 4 fiil hepsi `false`).
- [ ] **Step 2: Başarısız davranış testlerini yaz**

```ts
it("Entertainment yöneticisi başkasının oluşturduğu etkinliği görür ve düzenler");
it("Casino yöneticisi tüm etkinliklerin rezervasyonlarını listeler");
it("migration: organizer satırı user olur, admin admin kalır, user_permissions boşalır");
```

- [ ] **Step 3:** Çalıştır → FAIL (sahiplik süzgeci hâlâ var / `ROLES` yedi değer).
- [ ] **Step 4:** Rolleri, politikayı, kapsam yardımcılarını ve çağrı noktalarını sadeleştir; migration'ı yaz ve uygula. Boş veritabanında baştan doğrula: `npm run db:reset && npm run db:migrate` hatasız.
- [ ] **Step 5:** Silinen davranışların testlerini kaldır (organizatör sahipliği, `venue_owner`). Son taramalar boş dönmeli:
  - `grep -rnE '"(organizer|leader|controller|venue_owner)"' src tests scripts --include=*.ts --include=*.tsx --include=*.mjs`
  - `grep -rn "seesOnlyOwnEvents\|canAccessEvent\|ROLE_LABELS\|roleLanding" src tests`
- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test && npm run build` → hepsi yeşil.
- [ ] **Step 7:** Uçtan uca tarayıcı doğrulaması (boş veritabanı, `create-admin` ile admin): admin üç kullanıcı oluşturur (Entertainment Yönetici; F&B Asistan; Casino Kullanıcı — yalnız `reservations` görüntüle + `check_in`). Her biriyle giriş: menü yalnızca kendi departmanını gösterir; asistan bir ekibi silmeyi denediğinde "Bu işlem için yetkiniz yok"; Casino kullanıcısı `/customers` adresine elle gidince 403.
- [ ] **Step 8:** Commit: `feat(auth)!: sabit rolleri kaldır; yetki departman üyeliğine dayanır`

---

## Kapsam dışı (sonraki fazlar)

Casino masa ayırma/serbest bırakma, satışa açma ve yerleşim kilidi, koltuk bazında satış ve satış API'si, ayrı bilet sitesi, demo sanal POS, misafir kroki görünümü, ayrı müşteri havuzları, finans/arşiv/raporlar, `/leader/*` yollarının yeniden adlandırılması. Bu plan yalnızca **kimin neyi yapabildiğini** değiştirir.
