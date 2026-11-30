import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { listBuyers } from "@/features/ticketing/buyers";
import { managerActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { createPaidOrder, createPendingHold } from "../../helpers/ticketing";
import { saleEvent } from "./fixtures";

const actor = managerActor("entertainment");
const ayse = { firstName: "Ayşe", lastName: "Yılmaz", email: "ayse@example.com" };
const mehmet = { firstName: "Mehmet", lastName: "Demir", email: "mehmet@example.com", phone: "+905331112233" };

describe("listBuyers", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("ödenmiş siparişleri alıcı e-postasına göre (büyük/küçük harf ayırmadan) toplar", async () => {
    const first = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
    const second = await saleEvent();
    await createPaidOrder(db, { eventId: first.event.id, items: [{ tableId: first.tables[0]!.id, quantity: 3 }], buyer: ayse });
    const last = await createPaidOrder(db, {
      eventId: second.event.id,
      items: [{ tableId: second.tables[0]!.id, quantity: 2 }],
      buyer: { ...ayse, email: "AYSE@Example.com" },
    });
    await createPaidOrder(db, { eventId: first.event.id, items: [{ tableId: first.tables[1]!.id, quantity: 1 }], buyer: mehmet });
    // Ödenmemiş tutma alıcı sayılmaz.
    await createPendingHold(db, { eventId: first.event.id, items: [{ tableId: first.tables[1]!.id, quantity: 2 }] });

    const { rows, truncated } = await listBuyers(db, actor);

    expect(truncated).toBe(false);
    expect(rows).toHaveLength(2);
    const a = rows.find((r) => r.email === "ayse@example.com");
    expect(a).toMatchObject({
      name: "Ayşe Yılmaz",
      phone: null,
      orderCount: 2,
      ticketCount: 5,
      totals: [{ currency: "TRY", amount: "7500.00" }],
      lastOrder: { orderId: last.orderId, eventId: second.event.id, eventName: second.event.name },
    });
    expect(a?.lastOrder.pnr).toBeTruthy();
    expect(a?.lastOrder.paidAt).toBeInstanceOf(Date);
    const m = rows.find((r) => r.email === "mehmet@example.com");
    expect(m).toMatchObject({ name: "Mehmet Demir", phone: "+905331112233", orderCount: 1, ticketCount: 1 });
  });

  it("son siparişi en yeni olan alıcı önce gelir", async () => {
    const { event, tables } = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[0]!.id, quantity: 1 }], buyer: ayse });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[1]!.id, quantity: 1 }], buyer: mehmet });

    const { rows } = await listBuyers(db, actor);

    expect(rows.map((r) => r.email)).toEqual(["mehmet@example.com", "ayse@example.com"]);
  });

  it("ad, e-posta ve PNR ile arar; LIKE özel karakterleri metin sayılır", async () => {
    const { event, tables } = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[0]!.id, quantity: 1 }], buyer: ayse });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[1]!.id, quantity: 1 }], buyer: mehmet });
    const emails = async (search: string) => (await listBuyers(db, actor, { search })).rows.map((r) => r.email);

    expect(await emails("yılmaz")).toEqual(["ayse@example.com"]);
    expect(await emails("Mehmet Demir")).toEqual(["mehmet@example.com"]);
    expect(await emails("MEHMET@")).toEqual(["mehmet@example.com"]);
    expect(await emails("%")).toEqual([]);

    const pnr = (await listBuyers(db, actor)).rows.find((r) => r.email === "ayse@example.com")!.lastOrder.pnr;
    expect(await emails(pnr)).toEqual(["ayse@example.com"]);
    expect(await emails(pnr.replace(/[^0-9a-z]/gi, ""))).toEqual(["ayse@example.com"]);
  });

  it("sınırı aşan listeyi keser ve bildirir", async () => {
    const { event, tables } = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[0]!.id, quantity: 1 }], buyer: ayse });
    await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[1]!.id, quantity: 1 }], buyer: mehmet });

    const { rows, truncated } = await listBuyers(db, actor, { limit: 1 });

    expect(rows).toHaveLength(1);
    expect(truncated).toBe(true);
  });

  it("bilet görüntüleme yetkisi olmayanı reddeder", async () => {
    await expect(listBuyers(db, noAccessActor())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listBuyers(db, managerActor("fnb"))).rejects.toBeInstanceOf(ForbiddenError);
  });
});
