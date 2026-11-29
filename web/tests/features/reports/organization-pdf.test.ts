import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/reports/organization/[eventId]/pdf/route";
import { db } from "@/db/client";
import { adminActor, createLoginAccount } from "../../helpers/actors";
import { seedScenario } from "../../helpers/archive";
import { truncateAll } from "../../helpers/db";
import { createAdmin } from "../../../scripts/create-admin-dev";
import { PASSWORD, signedInCookie } from "../auth/helpers";

beforeEach(truncateAll);

const ctx = (eventId: string) => ({ params: Promise.resolve({ eventId }) });

function reportRequest(eventId: string, department?: string, cookie?: string): Promise<Response> {
  const query = department ? `?departman=${department}` : "";
  return GET(
    new Request(`http://localhost:3000/api/reports/organization/${eventId}/pdf${query}`, {
      headers: cookie ? { cookie } : {},
    }),
    ctx(eventId),
  );
}

async function adminCookie(): Promise<string> {
  await createAdmin({ username: "rapor_admin", password: PASSWORD });
  return signedInCookie("rapor_admin");
}

describe("GET /api/reports/organization/[eventId]/pdf", () => {
  it("her departman için yetkili PDF döner", async () => {
    const cookie = await adminCookie();
    const s = await seedScenario(db);
    for (const department of ["entertainment", "fnb", "casino"] as const) {
      const res = await reportRequest(s.event.id, department, cookie);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
      expect(res.headers.get("content-disposition")).toContain(`organizasyon-raporu-${department}-`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      expect(bytes.byteLength).toBeGreaterThan(1000);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const pdf = new TextDecoder("latin1").decode(bytes);
      // Font gömülü mü: PDF font adı alt küme önekiyle birlikte "Geist" içerir.
      expect(pdf).toContain("Geist");
      // A4 sayfa kutusu (595.28 x 841.89 pt).
      expect(pdf).toContain("595.28");
      expect(pdf).toContain("841.89");
    }
  }, 60_000);

  it("oturumsuz 401, izinsiz 403, geçersiz departman 400, olmayan arşiv 404", async () => {
    const s = await seedScenario(db);
    expect((await reportRequest(s.event.id, "entertainment")).status).toBe(401);

    const admin = await adminCookie();
    const user = await createLoginAccount(db, adminActor(), "user", {
      username: "rapor_izinsiz",
      password: PASSWORD,
    });
    expect(user.role).toBe("user");
    const userCookie = await signedInCookie("rapor_izinsiz");
    expect((await reportRequest(s.event.id, "entertainment", userCookie)).status).toBe(403);
    expect((await reportRequest(s.event.id, "gecersiz", admin)).status).toBe(400);
    expect((await reportRequest(randomUUID(), "entertainment", admin)).status).toBe(404);
  }, 60_000);
});
