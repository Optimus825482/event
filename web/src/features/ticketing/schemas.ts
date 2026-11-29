import { z } from "zod";

export const resendOrderEmailSchema = z.strictObject({ orderId: z.uuid("Geçersiz sipariş") });

export const ordersOverviewSchema = z.strictObject({
  eventId: z.uuid("Geçersiz etkinlik"),
  /** PNR veya alıcı adı araması. */
  search: z.string().trim().max(100).optional(),
});
