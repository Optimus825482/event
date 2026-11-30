import { z } from "zod";
import { KIMLIK_KALIBI } from "./kimlik";
import { ALAN_ADI_KALIBI, AZAMI_ALAN_ADI, AZAMI_YOL, OLAY_TURLERI, UUID_KALIBI } from "./yol";

/** `/api/olcum` gövdesi; çekirdek `POST /api/sales/v1/analytics` sözleşmesiyle birebir aynıdır. */
const kimlik = z.string().regex(KIMLIK_KALIBI);

const olay = z
  .object({
    kind: z.enum(OLAY_TURLERI),
    eventId: z.string().regex(UUID_KALIBI).optional(),
    path: z
      .string()
      .max(AZAMI_YOL)
      .regex(/^\/[^?#]*$/),
  })
  .refine((o) => o.kind === "page_view" || o.eventId !== undefined);

export const olcumGovdesi = z.object({
  visitorId: kimlik,
  sessionId: kimlik,
  device: z.enum(["mobile", "tablet", "desktop"]),
  referrerHost: z.string().max(AZAMI_ALAN_ADI).regex(ALAN_ADI_KALIBI).nullable(),
  events: z.array(olay).min(1).max(20),
});

export type OlcumGovdesi = z.infer<typeof olcumGovdesi>;
