import { z } from "zod";

export const resendOrderEmailSchema = z.strictObject({ orderId: z.uuid("Geçersiz sipariş") });

export const ordersOverviewSchema = z.strictObject({
  eventId: z.uuid("Geçersiz etkinlik"),
  /** PNR veya alıcı adı araması. */
  search: z.string().trim().max(100).optional(),
});

/** Açık bilet aktarımı: hedef etkinlik ve masa başına koltuk seçimi (adet satışında `seatNos` verilmez). */
export const transferSeatMapSchema = z.strictObject({ eventId: z.uuid("Geçersiz etkinlik") });

export const requestTransferSchema = z.strictObject({
  orderId: z.uuid("Geçersiz sipariş"),
  eventId: z.uuid("Geçersiz etkinlik"),
  items: z
    .array(
      z.strictObject({
        tableId: z.uuid("Geçersiz masa"),
        quantity: z.number().int().min(1).max(50),
        seatNos: z.array(z.number().int().min(1).max(500)).max(50).optional(),
      }),
    )
    .min(1, "En az bir koltuk seçilmelidir")
    .max(20),
  note: z.string().trim().max(500, "Not en çok 500 karakter olabilir").optional(),
});

export const approveTransferSchema = z.strictObject({ id: z.uuid("Geçersiz talep") });

export const rejectTransferSchema = z.strictObject({
  id: z.uuid("Geçersiz talep"),
  note: z.string().trim().max(500, "Not en çok 500 karakter olabilir").optional(),
});
