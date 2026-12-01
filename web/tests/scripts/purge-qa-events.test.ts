import { spawnSync } from "node:child_process";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventTables, events, orders, paymentAttempts, reservations, tickets } from "@/db/schema";
import { TEST_DATABASE_URL, truncateAll } from "../helpers/db";
import { ticketedEvent } from "../helpers/door";
import { createCustomer, createEvent, createReservation, createTable } from "../helpers/factories";

const SCRIPT = path.resolve(import.meta.dirname, "../../scripts/purge-qa-events.mjs");

function run(args: string[] = []) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    env: { NODE_ENV: "test", PATH: process.env.PATH ?? "", DATABASE_URL: TEST_DATABASE_URL },
    encoding: "utf8",
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Rezervasyonlu bir etkinlik (arayüzdeki silmenin reddettiği durum). */
async function bookedEvent(name: string, status: "published" | "completed") {
  const event = await createEvent(db, { name, status });
  const table = await createTable(db, event.id);
  const customer = await createCustomer(db);
  await createReservation(db, { eventId: event.id, tableId: table.id, customerId: customer.id });
  return event;
}

async function seed() {
  const sold = await ticketedEvent();
  await db.update(events).set({ name: "QA Bilet 20261127" }).where(eq(events.id, sold.event.id));
  const booked = await bookedEvent("QA Rez 2026112720", "completed");
  const keeper = await bookedEvent("Gala QA Gecesi", "published");
  return { sold: sold.event.id, booked: booked.id, keeper: keeper.id };
}

const count = async (table: typeof events | typeof reservations | typeof orders | typeof tickets | typeof paymentAttempts | typeof eventTables) =>
  (await db.select().from(table)).length;

describe("scripts/purge-qa-events.mjs (üretim imajındaki düz Node betiği)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("onaysız çalışınca yalnızca listeler ve hiçbir şey silmez", async () => {
    await seed();
    const res = run();
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"QA " ile başlayan 2 etkinlik');
    expect(res.stdout).toContain("QA Bilet 20261127");
    expect(res.stdout).toContain("QA Rez 2026112720");
    expect(res.stdout).not.toContain("Gala QA Gecesi");
    expect(res.stdout).toContain("--confirm 2");
    expect(await count(events)).toBe(3);
  });

  it("onay sayısı uyuşmazsa hiçbir şey silmez", async () => {
    await seed();
    const res = run(["--confirm", "1"]);
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Onay sayısı uyuşmuyor");
    expect(await count(events)).toBe(3);
    expect(await count(reservations)).toBe(2);
  });

  it("doğru onayla QA etkinliklerini bağlı kayıtlarıyla siler, diğerlerine dokunmaz", async () => {
    const ids = await seed();
    expect(await count(tickets)).toBeGreaterThan(0);

    const res = run(["--confirm", "2"]);
    expect(res.stderr).toBe("");
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('"events":2');

    const left = await db.select({ id: events.id }).from(events);
    expect(left.map((e) => e.id)).toEqual([ids.keeper]);
    expect(await count(orders)).toBe(0);
    expect(await count(tickets)).toBe(0);
    expect(await count(paymentAttempts)).toBe(0);
    const leftReservations = await db.select({ eventId: reservations.eventId }).from(reservations);
    expect(leftReservations).toEqual([{ eventId: ids.keeper }]);
    const leftTables = await db.select({ eventId: eventTables.eventId }).from(eventTables);
    expect(leftTables).toEqual([{ eventId: ids.keeper }]);
  });

  it("çok kısa öneki reddeder", () => {
    const res = run(["--prefix", "Q"]);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("en az 3 karakter");
  });
});
