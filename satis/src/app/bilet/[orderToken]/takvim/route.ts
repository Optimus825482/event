import { isOrderTokenShape } from "@/features/checkout/token";
import { getReader } from "@/features/plan/read";
import { ticketCalendarFile } from "@/features/ticket/calendar";
import { getCore } from "@/lib/core/client";
import type { EventDetail, OrderResponse } from "@/lib/core/contract";
import { CoreError } from "@/lib/core/errors";
import { env } from "@/lib/env";

/**
 * "Takvime ekle" dosyası (.ics). Yalnızca ödenmiş sipariş için üretilir; dosya kişisel veri ya da
 * sipariş bilgisi taşımaz (bkz. `ticketCalendarFile`).
 */
export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

function notFoundResponse(): Response {
  return new Response(null, { status: 404, headers: PRIVATE });
}

async function loadEvent(eventId: string): Promise<EventDetail | null> {
  try {
    return await getReader().event(eventId);
  } catch {
    return null; // etkinlik bilgisi yalnızca bitiş ve kapı saati için ek; dosya onsuz da üretilir
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ orderToken: string }> }): Promise<Response> {
  const { orderToken } = await params;
  if (!isOrderTokenShape(orderToken)) return notFoundResponse();

  let order: OrderResponse;
  try {
    order = await getCore().getOrder(orderToken);
  } catch (error) {
    if (!(error instanceof CoreError)) throw error;
    if (error.code === "order_not_found") return notFoundResponse();
    return new Response(null, { status: 503, headers: PRIVATE });
  }
  if (order.status !== "paid") return notFoundResponse();

  const file = ticketCalendarFile(order, await loadEvent(order.eventId), { siteUrl: env.SITE_URL, now: new Date() });
  if (file === null) return notFoundResponse();

  return new Response(file, {
    status: 200,
    headers: {
      ...PRIVATE,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="etkinlik.ics"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
