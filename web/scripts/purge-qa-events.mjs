/**
 * Adı belirli bir önekle ("QA " varsayılan) başlayan deneme etkinliklerini bağlı kayıtlarıyla kalıcı olarak siler
 * (düz Node ESM; tsx ve TypeScript kaynağı gerektirmez). Üretim imajında `/opt/migrator/purge-qa-events.mjs`.
 *
 * Arayüzdeki silme yalnızca rezervasyonsuz taslakları kabul eder; elle oluşturulmuş deneme etkinlikleri
 * (yayınlanmış, tamamlanmış, rezervasyonlu) bu betikle temizlenir. Sıra `features/demo/purge.ts` ile aynıdır.
 *
 * Kullanım:
 *   node scripts/purge-qa-events.mjs                  Yalnızca listeler; hiçbir şey silmez.
 *   node scripts/purge-qa-events.mjs --confirm <N>    Listelenen etkinlik sayısı tam N ise siler.
 *   ... --prefix "<önek>"                             Öneki değiştirir (en az 3 karakter; büyük/küçük harf duyarlı).
 *
 * `--confirm` sayısı listedeki sayıyla eşleşmezse hiçbir şey silinmez: listeyi gördükten sonra araya giren
 * yeni bir kayıt yanlışlıkla silinmesin. Silme tek işlemdir; herhangi bir hata her şeyi geri alır.
 * Yüklenen görsel dosyalarına ve müşteri kayıtlarına dokunmaz. Veritabanı DATABASE_URL'dendir.
 *
 * Çıkış kodları: 0 başarılı | 1 kullanım/yapılandırma hatası | 2 onay sayısı uyuşmuyor | 5 veritabanı hatası.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

export const DEFAULT_PREFIX = "QA ";
export const MIN_PREFIX_LENGTH = 3;
export const EXIT = { ok: 0, usage: 1, mismatch: 2, database: 5 };

/** Betik çıkış koduyla biten, kullanıcıya gösterilecek hata. */
export class CliError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function parseArgs(argv) {
  const out = { prefix: DEFAULT_PREFIX, confirm: undefined };
  const rest = [...argv];
  while (rest.length > 0) {
    const arg = rest.shift();
    if (arg === "--prefix" || arg === "--confirm") {
      const value = rest.shift();
      if (value === undefined) throw new CliError(EXIT.usage, `${arg} için değer gerekli`);
      if (arg === "--prefix") out.prefix = value;
      else if (/^\d+$/.test(value)) out.confirm = Number(value);
      else throw new CliError(EXIT.usage, "--confirm bir sayı ister (listelenen etkinlik sayısı)");
    } else throw new CliError(EXIT.usage, `Bilinmeyen seçenek: ${arg}`);
  }
  if (out.prefix.length < MIN_PREFIX_LENGTH) {
    throw new CliError(EXIT.usage, `Önek en az ${MIN_PREFIX_LENGTH} karakter olmalı (boşluk dahil)`);
  }
  return out;
}

const LIST_SQL = `
  SELECT e.id, e.name, e.status, e.starts_at,
    (SELECT count(*)::int FROM reservations r WHERE r.event_id = e.id) AS reservations,
    (SELECT count(*)::int FROM orders o WHERE o.event_id = e.id) AS orders,
    (SELECT count(*)::int FROM tickets t WHERE t.event_id = e.id) AS tickets,
    (SELECT count(*)::int FROM event_archives a WHERE a.event_id = e.id) AS archives
  FROM events e
  WHERE starts_with(e.name, $1)
  ORDER BY e.starts_at, e.name`;

/** Öneke uyan etkinlikler ve bağlı kayıt sayıları. `forUpdate` ile satırlar işlem sonuna kadar kilitlenir. */
export async function listMatching(client, prefix, { forUpdate = false } = {}) {
  const { rows } = await client.query(forUpdate ? `${LIST_SQL} FOR UPDATE OF e` : LIST_SQL, [prefix]);
  return rows;
}

/**
 * Verilen etkinlikleri bağlı kayıtlarıyla siler; çağıran işlemi açar/kapatır. Silmeyi `restrict` ile engelleyen
 * tablolar sırayla temizlenir; kalan bağlı tablolar (masa, finans, ekip, davetiye, site) `cascade` ile gider.
 */
export async function purgeEvents(client, eventIds) {
  const ids = [eventIds];
  const run = async (sql) => (await client.query(sql, ids)).rowCount ?? 0;
  const deleted = {};
  deleted.checkIns = await run(`
    DELETE FROM check_in_events
    WHERE ticket_id IN (SELECT id FROM tickets WHERE event_id = ANY($1::uuid[]))
       OR reservation_id IN (SELECT id FROM reservations WHERE event_id = ANY($1::uuid[]))`);
  deleted.paymentAttempts = await run(
    `DELETE FROM payment_attempts WHERE order_id IN (SELECT id FROM orders WHERE event_id = ANY($1::uuid[]))`,
  );
  deleted.tickets = await run(`DELETE FROM tickets WHERE event_id = ANY($1::uuid[])`);
  deleted.orders = await run(`DELETE FROM orders WHERE event_id = ANY($1::uuid[])`);
  deleted.reservations = await run(`DELETE FROM reservations WHERE event_id = ANY($1::uuid[])`);
  deleted.archives = await run(`DELETE FROM event_archives WHERE event_id = ANY($1::uuid[])`);
  deleted.notifications = await run(`DELETE FROM notifications WHERE event_id = ANY($1::uuid[])`);
  deleted.events = await run(`DELETE FROM events WHERE id = ANY($1::uuid[])`);
  return deleted;
}

function formatRow(row) {
  const day = new Date(row.starts_at).toISOString().slice(0, 10);
  return `  ${day}  ${row.status.padEnd(10)} rez:${row.reservations} sipariş:${row.orders} bilet:${row.tickets} arşiv:${row.archives}  ${row.name}`;
}

export async function main(argv, { log = console.log } = {}) {
  const { prefix, confirm } = parseArgs(argv);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new CliError(EXIT.usage, "DATABASE_URL tanımlı değil");

  const client = new pg.Client({ connectionString: databaseUrl, connectionTimeoutMillis: 15_000 });
  await client.connect();
  try {
    if (confirm === undefined) {
      const rows = await listMatching(client, prefix);
      log(`purge-qa-events: adı ${JSON.stringify(prefix)} ile başlayan ${rows.length} etkinlik:`);
      for (const row of rows) log(formatRow(row));
      if (rows.length > 0) log(`Silmek için: node purge-qa-events.mjs --confirm ${rows.length}  (geri alınamaz)`);
      return EXIT.ok;
    }

    await client.query("BEGIN");
    try {
      const rows = await listMatching(client, prefix, { forUpdate: true });
      if (rows.length !== confirm) {
        throw new CliError(
          EXIT.mismatch,
          `Onay sayısı uyuşmuyor: ${confirm} beklendi, ${rows.length} etkinlik bulundu. Hiçbir şey silinmedi; listeyi yeniden alın.`,
        );
      }
      const deleted = await purgeEvents(
        client,
        rows.map((r) => r.id),
      );
      await client.query("COMMIT");
      log(`purge-qa-events: silindi ${JSON.stringify(deleted)}`);
      return EXIT.ok;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    await client.end();
  }
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      const known = error instanceof CliError;
      console.error(`purge-qa-events: ${known ? error.message : `veritabanı hatası, hiçbir şey silinmedi: ${error.message}`}`);
      process.exit(known ? error.code : EXIT.database);
    },
  );
}
