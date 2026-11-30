// Finansın dayandığı kişi sayıları: satılabilir sandalye, Casino kapasitesi ve kapıdan giren misafirler.
// Kişi başı kalemler bu sayılarla çarpılır; Casino tarafı rezervasyon ve karşılama verisinden okunur.
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { reservations, tickets } from "@/db/schema";
import { SALE_CATEGORIES } from "@/domain/seating";
import { getSaleSettings } from "@/features/seating/settings-service";
import { casinoCapacity, sellableSeatsByCategory } from "./seats";

export type FinanceHeadcount = {
  /** Satışa açık sandalye (tüm kategoriler). */
  sellableSeats: number;
  /** Casino'ya ayrılan masaların kapasitesi. */
  casinoCapacity: number;
  /** Beklenen kişi: satılabilir sandalye + Casino kapasitesi. Kişi başı tahminin çarpanı. */
  expected: number;
  /** Kesilmiş bilet. */
  ticketsIssued: number;
  /** Kapıdan girmiş biletli misafir. */
  ticketsCheckedIn: number;
  /** Casino rezervasyonlarındaki kişi (iptal ve gelmeyenler hariç). */
  casinoReserved: number;
  /** Karşılanmış Casino misafiri. */
  casinoArrived: number;
  /** Gelen kişi: biletli giriş + karşılanan Casino misafiri. Kişi başı gerçekleşenin çarpanı. */
  attended: number;
};

export const EMPTY_HEADCOUNT: FinanceHeadcount = {
  sellableSeats: 0,
  casinoCapacity: 0,
  expected: 0,
  ticketsIssued: 0,
  ticketsCheckedIn: 0,
  casinoReserved: 0,
  casinoArrived: 0,
  attended: 0,
};

/** Etkinliğin kişi sayıları. Yetki denetimi çağırana aittir. */
export async function getFinanceHeadcount(ex: Db | Tx, eventId: string): Promise<FinanceHeadcount> {
  // Sıralı okuma: işlem (tek bağlantı) içinde eşzamanlı sorgu kullanılmaz.
  const settings = await getSaleSettings(ex, eventId);
  const seats = await sellableSeatsByCategory(ex, eventId, { includeLoca: settings.locaOnline });
  const capacity = await casinoCapacity(ex, eventId);
  const [ticketRow] = await ex
    .select({
      issued: sql<number>`count(*)::int`,
      checkedIn: sql<number>`count(${tickets.checkedInAt})::int`,
    })
    .from(tickets)
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "issued")));
  const [reservationRow] = await ex
    .select({
      reserved: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int`,
      arrived: sql<number>`coalesce(sum(${reservations.guestCount}) filter (where ${reservations.status} = 'checked_in'), 0)::int`,
    })
    .from(reservations)
    .where(
      and(eq(reservations.eventId, eventId), inArray(reservations.status, ["pending", "confirmed", "checked_in"])),
    );

  const sellableSeats = SALE_CATEGORIES.reduce((total, category) => total + seats[category], 0);
  const ticketsCheckedIn = ticketRow?.checkedIn ?? 0;
  const casinoArrived = reservationRow?.arrived ?? 0;
  return {
    sellableSeats,
    casinoCapacity: capacity,
    expected: sellableSeats + capacity,
    ticketsIssued: ticketRow?.issued ?? 0,
    ticketsCheckedIn,
    casinoReserved: reservationRow?.reserved ?? 0,
    casinoArrived,
    attended: ticketsCheckedIn + casinoArrived,
  };
}
