import type { z } from "zod";
import { db } from "@/db/client";
import type { ActionOptions } from "@/lib/action";
import { sendOrderEmail } from "./eticket-mail";
import { getOrdersOverview } from "./queries";
import {
  approveTransferSchema,
  ordersOverviewSchema,
  rejectTransferSchema,
  requestTransferSchema,
  resendOrderEmailSchema,
  transferSeatMapSchema,
} from "./schemas";
import { approveTransfer, getTransferSeatMap, rejectTransfer, requestTransfer } from "./transfers";

function def<S extends z.ZodType, T>(options: ActionOptions<S, T>): ActionOptions<S, T> {
  return options;
}

export const ticketingActionDefs = {
  resendEmail: def({
    module: "ticketing",
    verb: "edit",
    input: resendOrderEmailSchema,
    handler: ({ input }) => sendOrderEmail(db, input.orderId),
  }),
  /** Canlı yenileme için okuma eylemi (liste, doluluk, toplamlar). */
  overview: def({
    module: "ticketing",
    verb: "view",
    input: ordersOverviewSchema,
    handler: ({ actor, input }) => getOrdersOverview(db, actor, input.eventId, { search: input.search }),
  }),
  // Açık bilet aktarımı: kimin açıp kimin onaylayacağı serviste denetlenir (`transfers.ts`).
  transferSeatMap: def({
    module: "ticketing",
    verb: "view",
    input: transferSeatMapSchema,
    handler: ({ actor, input }) => getTransferSeatMap(db, actor, input.eventId),
  }),
  requestTransfer: def({
    module: "ticketing",
    verb: "view",
    input: requestTransferSchema,
    handler: ({ actor, input }) =>
      requestTransfer(db, actor, {
        orderId: input.orderId,
        eventId: input.eventId,
        note: input.note,
        items: input.items.map((item) => ({
          tableId: item.tableId,
          quantity: item.quantity,
          ...(item.seatNos ? { seatNos: item.seatNos } : {}),
        })),
      }),
  }),
  approveTransfer: def({
    module: "ticketing",
    verb: "view",
    input: approveTransferSchema,
    handler: ({ actor, input }) => approveTransfer(db, actor, input),
  }),
  rejectTransfer: def({
    module: "ticketing",
    verb: "view",
    input: rejectTransferSchema,
    handler: ({ actor, input }) => rejectTransfer(db, actor, input),
  }),
};
