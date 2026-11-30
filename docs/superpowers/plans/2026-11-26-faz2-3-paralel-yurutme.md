# Faz 2 ve Faz 3 Paralel Yürütme (Koordinasyon) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faz 2 (`2026-11-26-faz2-planlama-asamalari.md`) ve Faz 3'ü (`2026-11-26-faz3-fnb-ekip-ve-degerlendirme.md`) aynı anda, birbirinin çalışma ağacını, test veritabanını ve migration zincirini bozmadan yürütmek; bunun için gereken küçük test altyapısı değişikliğini (Task 0) tanımlamak.

**Architecture:** Her eşzamanlı görev (şerit) kendi git worktree'sinde, kendi `node_modules`'ü, kendi `.env.local`'i ve ortak yerel PostgreSQL kümesindeki **kendi** veritabanlarıyla çalışır. Küme tektir (ana depodaki `web/.pgdata`, port 54329); şeritler yalnızca veritabanı adıyla ayrışır. İki fazın şema görevleri ortak bir `temel` dalında sırayla birleşir (Faz 2 → `0016`, Faz 3 → `0017`); sonraki hiçbir görev migration üretmez, bu yüzden faz dalları arasında migration çakışması olmaz.

**Tech Stack:** Git worktree, Git Bash / PowerShell 7 (Windows 11), Node 24, npm, PostgreSQL 17 (yerel küme, `scripts/pg.mjs`), drizzle-kit, Vitest, Playwright.

**Spec:** `docs/merit-yeniden-yapilandirma-raporu.md` Bölüm 5 (faz tablosu: Faz 2 ve 3 yalnızca Faz 1'e bağlı); `web/drizzle/README.md` (Kural 1–3); faz planları.

## Global Constraints

- Faz 1 (`feat/departman-yetki-modeli`) Task 10 dahil bitmiş, testleri yeşil olmadan Task 0 başlamaz. `BASE` = o dalın son commit'i (Faz 1 `main`'e birleştiyse `main`).
- **Ön koşul (sahibine sorulur):** ana ağaçta commit'lenmemiş `web/package.json` (`predev`) ve `web/scripts/pg.mjs` (`ensure`, `-t 180`) değişiklikleri var. Task 0 aynı iki dosyayı değiştirir; başlamadan önce sahibi bunları commit eder (önerilen) ya da Task 0'ın bunları içermesine onay verir. Sorulmadan atılmaz, üzerine yazılmaz.
- `main`'e birleştirme Coolify'da otomatik dağıtım tetikler (CI yok; doğrulama için dağıtım günlüğü sahibinden istenir). Şerit ve faz dalları `main`'e yalnızca "Birleştirme sırası"ndaki noktalarda gider.
- Ortak küme yalnızca ana depodan (`D:/PROJELLER/event/web`) başlatılır/durdurulur. Şerit worktree'lerinde `npm run db:stop` ve `npm run db:reset` çalıştırılmaz.
- Test komutları her zaman şeridin `TEST_DB_NAME`'iyle koşar (Task 0 sonrası `.env.local`'den otomatik). İki süreç aynı `TEST_DB_NAME`'i asla paylaşmaz.
- Paylaşılan dosyalar "Çapraz faz çakışma haritası"ndaki sahibine aittir; sahibi olmayan görev o dosyaya dokunmaz.
- Metinler Türkçe; komutlar Git Bash için yazılır, PowerShell karşılığı gerektiğinde verilir.

## Review Focus

1. **Yanlış veritabanını silme**: `db:reset`/`db:drop-test` bir şeritte çalışınca başka şeridin ya da ana ağacın veritabanına dokunmamalı; önek dışı ada izin verilmez. (Task 0)
2. **Sessizce atlanan migration**: Drizzle, kayıtlı son migration'ın `created_at`'inden eski `when` değerli girdiyi uygulamaz; yeniden üretimden sonra şerit veritabanı düşürülmezse eksik şemayla "yeşil" test görülebilir. (Task 0 journal testi + "Migration numaralama" adım 5)
3. **`.env.local`'deki sırların teste sızması**: şerit ayarları için `.env.local` okunurken yalnızca izinli anahtarlar alınmalı; `BETTER_AUTH_SECRET`, `SEED_ADMIN_PASSWORD` gibi değerler test ortamına geçmemeli. (Task 0)
4. **Port ve bağlantı tükenmesi**: on şerit aynı anda dev sunucusu açarsa PostgreSQL `max_connections` (100) dolar. ("Yalıtım tarifi" adım 1)
5. **Varsayılanlar değişmemeli**: hiçbir şerit ayarı olmayan ana ağaçta `npm test`, `npm run dev`, `npm run test:e2e` bugünkü gibi çalışmalı. (Task 0)

---

## Task 0: Paralel test altyapısı

**Neden gerekli:** `TEST_DB_NAME` bugün Vitest'te zaten destekleniyor (`tests/helpers/db-name.ts`), ama paralel worktree'ler için dört açık var: (a) `scripts/pg.mjs` küme dizinini worktree'nin kendi `web/.pgdata`'sı sayar — yeni worktree'de `db:start` ya da `predev` yeni, boş bir küme kurmaya çalışır ve `reset` her zaman `eventflow_dev`/`eventflow_test`'i siler; (b) `tests/scripts/migrate-runtime.test.ts` sabit `eventflow_test_fixh_mig` veritabanını düşürüp yeniden kurar — iki eşzamanlı koşu birbirini bozar; (c) E2E veritabanı (`eventflow_e2e`) ve portlar (3100/3101) sabittir; (d) `drizzle.config.ts` `.env.local`'i okumaz — şeritte `npm run db:migrate` ortak `eventflow_dev`'e birleşmemiş migration uygular. Ayrıca `TEST_DB_NAME`'i her komutta kabuğa yazmak unutulmaya açıktır.

**Files:**
- Create: `scripts/pg-config.mjs`, `tests/helpers/local-env.ts`, `e2e/support/env.ts`, `tests/scripts/pg-config.test.ts`, `tests/lib/local-env.test.ts`, `tests/lib/e2e-env.test.ts`, `tests/scripts/migration-journal.test.ts`
- Modify: `scripts/pg.mjs`, `package.json` (yalnızca `scripts`), `vitest.config.ts`, `tests/helpers/db-name.ts`, `tests/scripts/migrate-runtime.test.ts`, `e2e/support/constants.ts`, `playwright.config.ts`, `drizzle.config.ts`, `drizzle/README.md`, `.gitignore` (gerekirse `.env.local` zaten yok sayılıyor mu kontrol)

**Interfaces:**
- Produces:
  - `scripts/pg-config.mjs`: `resolvePgConfig(env: Record<string, string | undefined>, root: string): { dataDir: string; port: "54329"; databases: string[] }` — `dataDir` = `env.PGDATA_DIR` (mutlak yol) ya da `join(root, ".pgdata")`; `databases` = [geliştirme veritabanı, test veritabanı]: geliştirme adı `DATABASE_URL` yerel kümeyi (localhost/127.0.0.1/::1 ve port 54329) gösteriyorsa onun adı, göstermiyorsa listeye girmez, yoksa `eventflow_dev`; test adı `resolveTestDbName(env.TEST_DB_NAME)` kuralıyla. Geliştirme adı `^eventflow_dev[a-z0-9_]*$` desenine uymazsa hata: `DATABASE_URL veritabanı adı geçersiz: "<ad>". Ad eventflow_dev önekli olmalıdır.`
  - `scripts/pg.mjs`: yapılandırmayı `resolvePgConfig(process.env, root)`'tan alır; `reset` yalnızca `databases`'i siler; yeni komut `drop-test` yalnızca test veritabanını `with (force)` siler (sonraki `npm test` global kurulumda yeniden kurar ve migrate eder).
  - `package.json` betikleri: `db:start`, `db:stop`, `db:reset` → `node --env-file-if-exists=.env.local scripts/pg.mjs <komut>`; yeni `db:drop-test` → `node --env-file-if-exists=.env.local scripts/pg.mjs drop-test`. `predev` (sahibi commit ettiyse) aynı kalır.
  - `tests/helpers/db-name.ts`: `derivedTestDbName(base: string, suffix: string): string` — `` `${base}_${suffix}` ``; sonuç `resolveTestDbName` kuralını geçmezse aynı hata.
  - `tests/helpers/local-env.ts`: `pickLocalEnv(text: string, keys: readonly string[]): Record<string, string>` (saf; `KEY=değer`, `#` yorum, çift/tek tırnak, boş satır; yalnızca `keys`) ve `localTestDbName(env: NodeJS.ProcessEnv, webRoot: string): string | undefined` — önce `env.TEST_DB_NAME`, yoksa `webRoot/.env.local` içinden yalnızca `TEST_DB_NAME`.
  - `vitest.config.ts`: `resolveTestDbName(localTestDbName(process.env, import.meta.dirname))`; `test.env.TEST_DB_NAME` olarak da geçirilir (çalışanlar aynı adı görür).
  - `tests/scripts/migrate-runtime.test.ts`: `DB_NAME = derivedTestDbName(TEST_DB, "mig")`.
  - `e2e/support/env.ts`: `resolveE2eEnv(env: Record<string, string | undefined>): { dbName: string; port: number; prodPort: number }` — varsayılan `{ dbName: "eventflow_e2e", port: 3100, prodPort: 3101 }`; `E2E_DB_NAME` `^eventflow_e2e[a-z0-9_]*$` ve en fazla 63 karakter; `E2E_PORT`/`E2E_PROD_PORT` 1024–65535 tam sayı ve birbirinden farklı. Hata mesajları `E2E_DB_NAME geçersiz: …`, `E2E_PORT geçersiz: …`, `E2E_PORT ile E2E_PROD_PORT aynı olamaz`. `constants.ts` değerleri buradan türetir; `playwright.config.ts` `.env.local`'den yalnızca bu üç anahtarı `pickLocalEnv` ile okur (süreç ortamı önceliklidir).
  - `drizzle.config.ts`: `.env.local` varsa `process.loadEnvFile` ile yüklenir (yalnızca `DATABASE_URL` tanımlı değilse etkisi olur).
  - `tests/scripts/migration-journal.test.ts`: `drizzle/meta/_journal.json` bütünlüğü.
  - `drizzle/README.md` "Kural 4 - paralel dallarda migration": koordinasyon belgesindeki "Migration numaralama" özetini ve `migration-journal.test.ts` adını içerir.

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// tests/scripts/pg-config.test.ts
const ROOT = "D:/w/web";
it("varsayılanlar bugünküyle aynı", () =>
  expect(resolvePgConfig({}, ROOT)).toEqual({ dataDir: path.join(ROOT, ".pgdata"), port: "54329", databases: ["eventflow_dev", "eventflow_test"] }));
it("şerit ayarları", () =>
  expect(resolvePgConfig({ PGDATA_DIR: "D:/PROJELLER/event/web/.pgdata",
    DATABASE_URL: "postgres://postgres@localhost:54329/eventflow_dev_f2_a", TEST_DB_NAME: "eventflow_test_f2_a" }, ROOT))
    .toEqual({ dataDir: "D:/PROJELLER/event/web/.pgdata", port: "54329", databases: ["eventflow_dev_f2_a", "eventflow_test_f2_a"] }));
it("uzak DATABASE_URL geliştirme veritabanını listeye almaz", () =>
  expect(resolvePgConfig({ DATABASE_URL: "postgres://u@db.example:5432/prod" }, ROOT).databases).toEqual(["eventflow_test"]));
it("önek dışı geliştirme adı reddedilir", () =>
  expect(() => resolvePgConfig({ DATABASE_URL: "postgres://postgres@localhost:54329/postgres" }, ROOT)).toThrow(/eventflow_dev önekli/));
it("geçersiz TEST_DB_NAME reddedilir", () => expect(() => resolvePgConfig({ TEST_DB_NAME: "eventflow_dev" }, ROOT)).toThrow(/TEST_DB_NAME/));

// tests/lib/local-env.test.ts
it("yalnızca istenen anahtarlar alınır", () =>
  expect(pickLocalEnv('# yorum\nDATABASE_URL=x\nTEST_DB_NAME="eventflow_test_f3_b"\nBETTER_AUTH_SECRET=gizli\n', ["TEST_DB_NAME"]))
    .toEqual({ TEST_DB_NAME: "eventflow_test_f3_b" }));
it("süreç ortamı dosyadan önce gelir", /* env TEST_DB_NAME "eventflow_test_x" + dosyada başka değer → "eventflow_test_x" */);
it("dosya yoksa undefined", /* var olmayan dizin → undefined */);
it("derivedTestDbName", () => {
  expect(derivedTestDbName("eventflow_test_f2_a", "mig")).toBe("eventflow_test_f2_a_mig");
  expect(() => derivedTestDbName(`eventflow_test_${"a".repeat(46)}`, "mig")).toThrow(/TEST_DB_NAME/);
});

// tests/lib/e2e-env.test.ts
it("varsayılan", () => expect(resolveE2eEnv({})).toEqual({ dbName: "eventflow_e2e", port: 3100, prodPort: 3101 }));
it("şerit değerleri", () => expect(resolveE2eEnv({ E2E_DB_NAME: "eventflow_e2e_f2_a", E2E_PORT: "3122", E2E_PROD_PORT: "3123" }))
  .toEqual({ dbName: "eventflow_e2e_f2_a", port: 3122, prodPort: 3123 }));
it.each([[{ E2E_DB_NAME: "eventflow_test" }, /E2E_DB_NAME/], [{ E2E_PORT: "80" }, /E2E_PORT/],
  [{ E2E_PORT: "3122", E2E_PROD_PORT: "3122" }, /aynı olamaz/]])("geçersiz %o", (env, re) => expect(() => resolveE2eEnv(env)).toThrow(re));

// tests/scripts/migration-journal.test.ts
it("journal sıra numaraları 0'dan kesintisiz, etiketler numarayla başlar", /* entries[i].idx === i; tag.startsWith(pad4(i) + "_") */);
it("when değerleri kesin artan", /* entries[i].when > entries[i-1].when */);
it("her girdinin SQL ve snapshot dosyası var; snapshot zinciri kopuk değil", /* snap[i].prevId === snap[i-1].id; snap[0].prevId sıfır UUID */);
it("klasörde journal'a girmemiş SQL dosyası yok");
```

- [ ] **Step 2:** `npx vitest run tests/scripts/pg-config.test.ts tests/lib/local-env.test.ts tests/lib/e2e-env.test.ts tests/scripts/migration-journal.test.ts` → ilk üç dosya FAIL (modüller yok), journal testi bugünkü 0000–0015 için PASS olmalı (geçmezse dur ve bildir: Faz 1 zinciri bozuk demektir).
- [ ] **Step 3:** Interfaces'teki modülleri ve değişiklikleri yap → PASS.
- [ ] **Step 4: Davranış doğrulaması** (Git Bash, iki geçici worktree ile — "Yalıtım tarifi"ndeki komutlarla `t0-a` ve `t0-b` şeritleri kur):
  - Her ikisinde aynı anda `npm test` → ikisi de yeşil; `psql -l` çıktısında `eventflow_test_t0_a`, `eventflow_test_t0_a_mig`, `eventflow_test_t0_b`, `eventflow_test_t0_b_mig` var; `eventflow_test` dokunulmamış (tablo sayısı önceki gibi).
  - `t0-a`'da `npm run db:reset` → yalnızca `eventflow_dev_t0_a` ve `eventflow_test_t0_a` yeniden kurulur; `t0-b` testleri etkilenmez; `t0-a/web/.pgdata` klasörü **oluşmaz**.
  - Ana ağaçta (şerit ayarı yok) `npm test` → bugünkü gibi `eventflow_test` ile yeşil.
  - Geçici worktree'leri kaldır (`git worktree remove`), veritabanlarını sil.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `test: paralel worktree'ler için veritabanı ve port yalıtımı`

---

## Yalıtım tarifi

### Şerit tablosu

| Şerit | Worktree (`D:/PROJELLER/event-wt/…`) | Dal | `TEST_DB_NAME` | Geliştirme DB | Dev portu | `E2E_PORT` / `E2E_PROD_PORT` |
| --- | --- | --- | --- | --- | --- | --- |
| temel | `temel` | `temel` | `eventflow_test_temel` | `eventflow_dev_temel` | 3010 | 3110 / 3111 |
| f2 (faz entegrasyonu) | `f2` | `faz2/main` | `eventflow_test_f2` | `eventflow_dev_f2` | 3020 | 3120 / 3121 |
| f2-a, f2-b, f2-c | `f2-a` … | görev dalı | `eventflow_test_f2_a` … | `eventflow_dev_f2_a` … | 3021–3023 | 3122/3123, 3124/3125, 3126/3127 |
| f3 (faz entegrasyonu) | `f3` | `faz3/main` | `eventflow_test_f3` | `eventflow_dev_f3` | 3030 | 3130 / 3131 |
| f3-a … f3-e | `f3-a` … | görev dalı | `eventflow_test_f3_a` … | `eventflow_dev_f3_a` … | 3031–3035 | 3132/3133 … 3140/3141 |

Görev dalı adları: `faz2/t<N>-<kısa-ad>`, `faz3/t<N>-<kısa-ad>` (ör. `faz2/t3-yerlesim-kilidi`). Bir şerit worktree'si dalgalar boyunca yeniden kullanılır (her dalgada yeni dal).

### 1. Küme hazırlığı (bir kez, ana depoda)

```bash
cd /d/PROJELLER/event/web
npm run db:start
PSQL="/c/Program Files/PostgreSQL/17/bin/psql.exe"
"$PSQL" -h localhost -p 54329 -U postgres -c "ALTER SYSTEM SET max_connections = 300"
npm run db:stop && npm run db:start
"$PSQL" -h localhost -p 54329 -U postgres -tAc "show max_connections"   # → 300
```

Kural: dev sunucusu yalnızca tarayıcı doğrulaması sırasında açık tutulur, bitince durdurulur.

### 2. Şerit kurulumu (Git Bash; `LANE`, `BR`, `FROM`, portları tablodan)

```bash
LANE=f2-a; BR=faz2/t2-asama-servisi; FROM=faz2/main; DEVPORT=3021; E2EPORT=3122; E2EPROD=3123
ID=${LANE//-/_}
cd /d/PROJELLER/event
git worktree add -b "$BR" "../event-wt/$LANE" "$FROM"
cd "../event-wt/$LANE/web"
npm ci                                   # node_modules paylaşılmaz (Turbopack kök dışı bağlantıyı izlemez)
cp /d/PROJELLER/event/web/.env.local .env.local
# Satır eksikse sed değiştiremez ve şerit ana veritabanı adlarına düşer: önce sil, sonra her zaman ekle.
sed -i -e '/^DATABASE_URL=/d' -e '/^BETTER_AUTH_URL=/d' -e '/^UPLOAD_DIR=/d' .env.local
cat >> .env.local <<EOF
DATABASE_URL=postgres://postgres@localhost:54329/eventflow_dev_${ID}
BETTER_AUTH_URL=http://localhost:${DEVPORT}
UPLOAD_DIR=./uploads
PGDATA_DIR=D:/PROJELLER/event/web/.pgdata
TEST_DB_NAME=eventflow_test_${ID}
E2E_DB_NAME=eventflow_e2e_${ID}
E2E_PORT=${E2EPORT}
E2E_PROD_PORT=${E2EPROD}
EOF
npm run db:start                         # ortak küme ana depodan önceden başlatılmış olmalı (şerit initdb çalıştırmaz); yalnızca bu şeridin iki veritabanını oluşturur
npm run db:migrate                       # şeridin geliştirme veritabanına
npm test                                 # şeridin test veritabanında
```

PowerShell karşılığı (aynı değişkenlerle; `sed` yerine):

```powershell
$Lane='f2-a'; $Br='faz2/t2-asama-servisi'; $From='faz2/main'; $DevPort=3021; $E2E=3122; $E2EProd=3123
$Id=$Lane -replace '-','_'
Set-Location D:\PROJELLER\event; git worktree add -b $Br "..\event-wt\$Lane" $From
Set-Location "..\event-wt\$Lane\web"; npm ci
(Get-Content D:\PROJELLER\event\web\.env.local) |
  Where-Object { $_ -notmatch '^(DATABASE_URL|BETTER_AUTH_URL|UPLOAD_DIR)=' } | Set-Content .env.local
Add-Content .env.local "DATABASE_URL=postgres://postgres@localhost:54329/eventflow_dev_$Id`nBETTER_AUTH_URL=http://localhost:$DevPort`nUPLOAD_DIR=./uploads`nPGDATA_DIR=D:/PROJELLER/event/web/.pgdata`nTEST_DB_NAME=eventflow_test_$Id`nE2E_DB_NAME=eventflow_e2e_$Id`nE2E_PORT=$E2E`nE2E_PROD_PORT=$E2EProd"
npm run db:start; npm run db:migrate; npm test
```

Dev sunucusu: `npm run dev -- -p $DEVPORT`. Tarayıcı önizlemesi için şeridin `.claude/launch.json` girdisi `runtimeArgs: ["run","dev","--","-p","<DEVPORT>"]`, `port: <DEVPORT>` (commit'lenmez). `web/AGENTS.md`'ye `next dev`'in eklediği blok commit'lenmez.

Task 0'dan **önce** (Task 0'ın kendi şeridi için) yalnızca test yalıtımı vardır: komutlar `TEST_DB_NAME=eventflow_test_t0 npx vitest run …` biçiminde, kabukta verilir; `db:start`/`db:reset` çalıştırılmaz, `npm run dev` açılmaz.

### 3. Şeridi sonraki dalgaya hazırlama

```bash
cd /d/PROJELLER/event-wt/f2-a/web
git switch -c faz2/t5-asama-paneli faz2/main
git diff --quiet HEAD@{1} HEAD -- package-lock.json || npm ci
git diff --quiet HEAD@{1} HEAD -- drizzle || { npm run db:drop-test; npm run db:migrate; }
```

### 4. Kaldırma

```bash
cd /d/PROJELLER/event
git worktree remove ../event-wt/f2-a
"$PSQL" -h localhost -p 54329 -U postgres -c "drop database if exists eventflow_test_f2_a with (force)" \
  -c "drop database if exists eventflow_test_f2_a_mig with (force)" -c "drop database if exists eventflow_dev_f2_a with (force)" \
  -c "drop database if exists eventflow_e2e_f2_a with (force)"
```

---

## Migration numaralama

- **Ayrılmış numaralar:** Faz 1 son = `0015`. `0016` = Faz 2 Task 1 (`0016_faz2_planlama_asamalari`), `0017` = Faz 3 Task 1 (`0017_faz3_fnb_degerlendirme`). `0018` ve sonrası yalnızca entegratörün (faz dalında değil, `temel` ya da `main` üzerinde) üretebileceği numaralardır. Faz 1 `0015`'ten fazla migration ile biterse numaralar kaydırılır (`N+1`, `N+2`); sıra değişmez.
- **Sahiplik:** her fazda migration üreten tek görev Task 1'dir; ikisi de Dalga 1'dedir. Dalga 2 ve sonrası `drizzle/` klasörüne dokunmaz; ihtiyaç çıkarsa görev durur, entegratör karar verir.
- **Kural:** migration commit'i görevin son ve ayrı commit'idir; journal ve snapshot **asla elle birleştirilmez**, çatışmada düşürülüp yeniden üretilir.

Dalga 1 entegrasyonu (entegratör, `temel` worktree'si):

1. `temel` dalı Task 0'ın birleştiği `BASE` üzerinden açılır.
2. Faz 2 T1 (`f2-a`) kapıları geçer → `temel`'e `--ff-only` birleşir (zaten `temel` üzerindedir).
3. Faz 3 T1 (`f3-a`): `git reset --hard HEAD~1` (yalnızca migration commit'ini düşürür; önce `git log -1 --stat` ile commit'in yalnızca `drizzle/` içerdiği doğrulanır) → `git rebase temel` → `npm run db:generate -- --name faz3_fnb_degerlendirme` → Faz 3 planı Task 1'deki `UPDATE` satırı ve neden notu yeniden eklenir → dosya adı `0017_…` olmalı.
4. `npm run db:drop-test && npm test` (şerit test veritabanı sıfırdan, `0000`–`0017`); `migration-journal.test.ts` ve `migrate-runtime.test.ts` yeşil.
5. Şeridin geliştirme veritabanı da düşürülür ve yeniden migrate edilir (eski `0016` kaydı yeni `0016`'i sessizce atlatır — Review Focus 2).
6. Migration commit'i yeniden yapılır → `temel`'e `--ff-only`.
7. `faz2/main` ve `faz3/main` dalları `temel`'den açılır. Her iki faz dalı iki şemayı da içerir; kullanılmayan sütunlar zararsızdır (ekleyici değişiklikler).

---

## Çapraz faz çakışma haritası

| Dosya / kaynak | Faz 2 | Faz 3 | Çakışmayı önleyen kural |
| --- | --- | --- | --- |
| `drizzle/0016`, `0017`, `meta/_journal.json`, snapshot'lar | T1 | T1 | Ayrılmış numaralar; `temel`'de sırayla (F2 sonra F3, yeniden üretim); başka görev dokunmaz |
| `src/db/schema/index.ts` | T1 (`planning` dışa aktarımı) | — | Faz 3 yeni tabloyu mevcut `staffing.ts` içine koyar, barrel'a dokunmaz |
| `src/db/schema/events.ts`, `system.ts`, `planning.ts` | T1 | — | Faz 2'nin |
| `src/db/schema/reviews.ts`, `staffing.ts` | — | T1 | Faz 3'ün |
| `notification_type` enum, `features/notifications/**` | T1 (dört değer), T2 (yalnızca tüketir) | — | Faz 3 yeni tür eklemez, mevcut `staff_review_*` türlerini kullanır |
| Bildirim kitleleri (`notification_audience`) | tüketir | tüketir | Hiçbir faz yeni kitle eklemez |
| `features/realtime/**` (olay türleri, hub) | — | — | Hiçbir faz değiştirmez; aşama değişikliği `notification.created` ile duyurulur |
| `features/auth/policy.ts`, `scope.ts`, `departments.ts` | — | T2, T10 (`policy.ts`) | Faz 3'ün; Faz 2 yalnızca `can/authorize` çağırır |
| `features/auth/nav.ts` (menü kaydı) | — | T2 (`navResource`), T9 (href), T10 | Faz 3'ün; Faz 2 menü öğesi eklemez (paneller mevcut sayfalara gömülür) |
| `next.config.ts` | — | T9 | Faz 3'ün |
| `features/venue/service.ts` | T3 | — | Faz 2'nin |
| `features/venue/layout-core.ts` | — | T4 | Faz 3'ün (loca bayrağı kuralı); Faz 2 kilidi `service.ts`'ten bağlar |
| `features/venue/components/**`, `venue/editor/**` | T6 | — | Faz 2'nin |
| `features/staffing/**` | — (yalnızca tablo okur, `planning/preconditions.ts`) | T4, T5, T6, T10 | Faz 3'ün |
| `app/(app)/events/[id]/**` (team-organization dahil) | T6, T7 | — | Faz 2'nin; Faz 3 sihirbaz bileşenine bağlanır |
| `app/(app)/fnb/page.tsx`, `features/events/fnb-list.ts` | T7 | — | Faz 2'nin; Faz 3 yalnızca yeni `app/(app)/fnb/team/**` klasörünü yaratır |
| `features/events/**` (şema, servis, form, pano) | T4, T7 | — | Faz 2'nin |
| `features/reviews/**`, `app/(app)/leader/**` | — | T1–T10 | Faz 3'ün |
| Etiketler / i18n (`STAGE_LABELS`, `REVIEW_BASIS_LABELS`, `GROUP_TYPE_LABELS`) | kendi yeni dosyalarında | kendi yeni dosyalarında | Ortak etiket dosyası (`role-labels.ts`, `departments.ts`) değiştirilmez |
| `tests/helpers/factories.ts`, `actors.ts`, `db.ts` | — | — | Donuk; Faz 2 `tests/helpers/planning.ts`, Faz 3 `tests/helpers/fnb.ts` |
| `e2e/support/**` | — | — | Task 0'ın; fazlar yalnızca yeni `e2e/*.spec.ts` ekler |
| `package.json`, `package-lock.json` | — | — | Task 0 dışında değiştirilmez; yeni bağımlılık gerekiyorsa görev durur ve entegratöre sorar |
| Test veritabanları, portlar | şerit tablosu | şerit tablosu | Şerit başına ad/port; ortak `eventflow_test`'te koşu yok |

Bir görev tabloda sahibi olmadığı bir dosyayı değiştirmesi gerektiğini fark ederse durur, değişikliği tarif eden bir not bırakır; entegratör sahibine ekler ya da sonraki dalgaya erteler.

---

## Birleştirme sırası ve entegrasyon kapıları

**Şerit → faz dalı** (her görev için, kendi şeridinde):

1. Görev tamam, gözden geçirici onayı alındı.
2. `git rebase faz2/main` (Faz 3'te `faz3/main`). Aynı dalgadaki görevler ayrık dosyalara sahip olduğundan çatışma beklenmez; çatışma çıkarsa sahiplik tablosu ihlal edilmiştir → dur, entegratöre bildir.
3. Şerit kapısı: `npm run typecheck && npm run lint && npm test`.
4. Faz worktree'sinde: `git merge --ff-only <görev dalı>`.
5. Faz kapısı (faz worktree'sinde, faz test veritabanıyla): `npm run typecheck && npm run lint && npm test`. Birleşen dal `drizzle/` içeriyorsa önce `npm run db:drop-test`.
6. Aynı dalgada sırada bekleyen şeritler adım 2'den devam eder (yeni uca rebase).

Dalga içi birleştirme sırası: Faz 2 Dalga 2'de T4 → T3 → T2 (küçükten büyüğe; çatışma yüzeyi yok, yalnızca kapı süresini kısaltır); Faz 3 Dalga 2'de T3 → T5 → T6 → T4 → T2; Dalga 3'te T9 → T8 → T7. Sıra bağlayıcı değildir; bağlayıcı olan "her birleşmeden sonra faz kapısı"dır.

**Dalga kapısı** (bir dalganın son görevi birleşince, faz worktree'sinde): faz kapısı + `npm run build`. Sonraki dalganın şeritleri ancak bundan sonra açılır.

**Faz dalı → `main`:**

1. Faz 2 önce: `faz2/main`'de son kapı = `npm run db:drop-test && npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e` (tam E2E, faz E2E portlarıyla). Geçince `main`'e birleşir → otomatik dağıtım → sahibinden Coolify dağıtım günlüğü istenir (migration `0016` ve `0017` uygulandı mı).
2. Faz 3: `faz3/main`'e `git merge main` (Faz 2'nin kodu gelir; migration'lar zaten ortak `temel`'den geldiği için `drizzle/` çatışmaz). Çatışma beklenmez; çıkarsa çakışma haritasının ihlalidir. Aynı son kapı, ardından `main`'e birleşme ve dağıtım günlüğü.
3. Faz 3 Faz 2'den önce biterse sıra ters çevrilebilir; kural aynıdır (ikinci giden, birinciyi `main`'den alıp tam kapıdan geçer).
4. `main` üzerinde son doğrulama: boş veritabanından zincir (`npm run db:drop-test && npm test`), `npm run build`, tam E2E.

---

## Ajan ve model dağılımı

Kademeler: **ucuz** (Haiku), **standart** (Sonnet), **en yetenekli** (Opus). Gözden geçirici kademesi ayrı belirtilir; belirtilmeyen yerde gözden geçirici standarttır. Faz sonu dal incelemesi her iki faz için en yetenekli modelle yapılır.

| Görev | Uygulayıcı | Gerekçe | Gözden geçirici |
| --- | --- | --- | --- |
| Task 0 | standart | Betik ve yapılandırma; davranış testleri kesin | **en yetenekli** — yanlış veritabanını silme riski |
| F2 T1 | standart | Şema + üretilmiş migration, kurallar planda | **en yetenekli** — README Kural 2, `when` sırası |
| F2 T2 | **en yetenekli** | Eşzamanlılık, yetki sırası, bildirim kitlesi | **en yetenekli** |
| F2 T3 | **en yetenekli** | Satılmış masaların korunması; Faz 4/6 kaynak sözleşmesi | **en yetenekli** |
| F2 T4 | ucuz | Tek alanlık form/şema değişikliği | standart |
| F2 T5 | standart | Saf görünüm modeli + bileşen | standart |
| F2 T6 | standart | Konva editörüne dokunur, saf kural testli | standart |
| F2 T7 | standart | Bağlama ve E2E | standart |
| F3 T1 | standart | Şema + elle bir satırlık migration düzeltmesi | **en yetenekli** — migration ve yeniden üretim |
| F3 T2 | **en yetenekli** | Yetki modeli değişikliği, çok tablolu kapsam sorguları | **en yetenekli** |
| F3 T3 | standart | Saf şema/puan + erişilebilir yıldız bileşeni | standart |
| F3 T4 | standart | Üç yazma yolunda tutarlılık kuralı | standart |
| F3 T5 | ucuz | Basit küme değiştirme CRUD'u | standart |
| F3 T6 | standart | Kişisel veri sızıntısı riski (özel notlar) | standart |
| F3 T7 | **en yetenekli** | Yedi dosyada yetki geçişi, davranış koruma | **en yetenekli** |
| F3 T8 | standart | Servis + mevcut panoya entegrasyon | standart |
| F3 T9 | ucuz | Mekanik taşıma ve bağlantı değişimi; `build` yakalar | standart |
| F3 T10 | standart | Bağlama, temizlik, E2E | **en yetenekli** — faz sonu |

Eşzamanlı uygulayıcı üst sınırı (dosya sahipliğine göre güvenli olan): Dalga 0: 1 · Dalga 1: 2 · Dalga 2: 8 (F2: 3, F3: 5) · Dalga 3: 5 (F2: 2, F3: 3) · Dalga 4: 2. Makine sınırı: Dalga 2'de sekiz şerit × `npm ci` (~1 GB disk her biri) ve sekiz eşzamanlı Vitest koşusu (her biri tek dosya sırayla, 1–2 bağlantı); dev sunucuları aynı anda en fazla dört açık tutulur.

---

## Zaman çizelgesi

```
Dalga  │ Faz 2                         │ Faz 3                                   │ Eşzamanlı
───────┼───────────────────────────────┼─────────────────────────────────────────┼──────────
  0    │ Task 0 (koordinasyon)                                                   │ 1
  1    │ T1 şema 0016  ──┐             │ T1 şema (yerelde)  ──┐                  │ 2
       │  temel'e 1. ◄───┘             │  temel'e 2.: yeniden üret → 0017 ◄──────┘
       │ ── faz2/main ve faz3/main temel'den açılır ──                           │
  2    │ T2 aşama servisi              │ T2 yetki çekirdeği                      │ 8
       │ T3 yerleşim kilidi            │ T3 kısa form modeli                     │
       │ T4 sanatçı alanı              │ T4 loca   T5 kısım sorumlusu            │
       │                               │ T6 geçmiş ipucu                         │
  3    │ T5 aşama paneli               │ T7 servis geçişi                        │ 5
       │ T6 editör kilidi              │ T8 kısa form bağlama   T9 rota taşıma   │
  4    │ T7 bağlama + E2E              │ T10 sihirbaz + temizlik + E2E           │ 2
  5    │ faz2/main → main (dağıtım)  ──► faz3/main ← main, kapılar → main        │ entegratör
```

Faz 2'nin Dalga 3'ü Faz 3'ünkünden kısa sürerse Faz 2 Dalga 4'e geçebilir; dalgalar faz içinde senkrondur, fazlar arasında değildir (tek ortak senkron nokta Dalga 1 sonundaki `temel`).

## Self-review notları

- İstenen bölümler: yalıtım tarifi (Task 0 + komutlar), çakışma haritası, birleştirme sırası ve kapılar, model dağılımı, zaman çizelgesi, migration şeması — hepsi mevcut.
- Task 0 gerekçesi kodda doğrulandı: `scripts/pg.mjs` sabit `dataDir`/`DATABASES`, `migrate-runtime.test.ts` sabit `eventflow_test_fixh_mig`, `e2e/support/constants.ts` sabit ad/port, `drizzle.config.ts` `.env.local` okumuyor. `TEST_DB_NAME` desteği (`tests/helpers/db-name.ts`) zaten var ve korunur.
- Review Focus 1 → pg-config testleri ve Step 4; 2 → journal testi + "Migration numaralama" adım 5; 3 → `pickLocalEnv` testi; 4 → küme hazırlığı adımı; 5 → pg-config ve e2e-env varsayılan testleri + Step 4 ana ağaç koşusu.
