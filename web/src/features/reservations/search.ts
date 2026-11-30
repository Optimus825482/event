import { ilike, or, sql, type SQL } from "drizzle-orm";
import { foldedLike } from "@/db/folded-like";
import { customers, eventTables, reservations } from "@/db/schema";
import { normalizeCode } from "@/lib/code-format";
import { escapeLike } from "@/lib/identifiers";

/** Parça kod eşleşmesi için en az karakter; daha kısa girdi kod sayılmaz. */
const MIN_CODE_FRAGMENT = 3;

/**
 * Rezervasyon araması: misafir adı, e-posta, masa etiketi, telefon ve rezervasyon kodu.
 * `reservations`, `event_tables` ve (`withCustomer` ise) `customers` birleştirilmiş sorgularda kullanılır.
 * `withCustomer` yalnızca `customers:view` olanlar içindir; yoksa yalnızca rezervasyonun kendi alanlarında aranır.
 * Kod: tire/boşluk atılır, büyük harfe çevrilir; tam kod da parçası da eşleşir.
 */
export function reservationSearchCondition(q: string, withCustomer: boolean): SQL | undefined {
  const pattern = `%${escapeLike(q)}%`;
  const conditions: SQL[] = [
    foldedLike(reservations.guestName, pattern),
    ilike(reservations.guestEmail, pattern),
    foldedLike(eventTables.label, pattern),
  ];
  if (withCustomer) conditions.push(foldedLike(customers.fullName, pattern));
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length >= 3) {
    if (withCustomer) conditions.push(ilike(customers.phoneNormalized, `%${digits}%`));
    conditions.push(sql`regexp_replace(coalesce(${reservations.guestPhone}, ''), '\\D', '', 'g') like ${`%${digits}%`}`);
  }
  // Kod alfabesi `%` ve `_` içermez; normalize edilmiş parça kaçırma gerektirmez.
  const code = normalizeCode(q);
  if (code.length >= MIN_CODE_FRAGMENT) conditions.push(ilike(reservations.bookingCode, `%${code}%`));
  return or(...conditions);
}
