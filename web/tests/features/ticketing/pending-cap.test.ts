import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import {
  createHold,
  PENDING_CAP_MESSAGE,
  pendingSeatCap,
  type HoldItem,
} from "@/features/ticketing/orders-service";
import { truncateAll } from "../../helpers/db";
import { createPaidOrder, expireOrder } from "../../helpers/ticketing";
import { caughtSales, saleEvent } from "./fixtures";

const hold = (eventId: string, items: HoldItem[], deps = {}) =>
  createHold(db, { eventId, items, clientKey: randomUUID() }, deps);

describe("bekleyen koltuk sınırı", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("sınır: satılabilir koltukların %20'si, en az 10 ve en az tek siparişin sınırı", () => {
    expect(pendingSeatCap(80, 8)).toBe(16);
    expect(pendingSeatCap(81, 8)).toBe(17);
    expect(pendingSeatCap(20, 8)).toBe(10);
    expect(pendingSeatCap(20, 12)).toBe(12);
  });

  it("sınır dolunca yeni tutma reddedilir; süresi dolan ve ödenen koltuk sınırdan düşer", async () => {
    // 10 masa × 8 = 80 satılabilir koltuk → aynı anda en çok 16 koltuk ödeme bekleyebilir.
    const { event, tables } = await saleEvent({
      tables: Array.from({ length: 10 }, () => ({})),
      settings: { maxSeatsPerOrder: 8 },
    });
    const [t1, t2, t3, t4] = tables;
    const first = await hold(event.id, [{ tableId: t1!.id, quantity: 8 }]);
    await hold(event.id, [{ tableId: t2!.id, quantity: 8 }]);

    const err = await caughtSales(hold(event.id, [{ tableId: t3!.id, quantity: 2 }]));
    expect(err.salesCode).toBe("seats_unavailable");
    expect(err.message).toBe(PENDING_CAP_MESSAGE);

    // Yönetim içi tutma (açık bilet aktarımı) sınıra takılmaz.
    await expect(hold(event.id, [{ tableId: t4!.id, quantity: 2 }], { skipPendingCap: true })).resolves.toBeTruthy();

    await expireOrder(db, first.orderId);
    await expect(hold(event.id, [{ tableId: t3!.id, quantity: 2 }])).resolves.toBeTruthy();
  });

  it("ödenmiş siparişin koltukları sınırda sayılmaz", async () => {
    const { event, tables } = await saleEvent({
      tables: Array.from({ length: 10 }, () => ({})),
      settings: { maxSeatsPerOrder: 8 },
    });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[0]!.id, quantity: 8 }] });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[1]!.id, quantity: 8 }] });
    await hold(event.id, [{ tableId: tables[2]!.id, quantity: 8 }]);
    await expect(hold(event.id, [{ tableId: tables[3]!.id, quantity: 8 }])).resolves.toBeTruthy();
  });
});
