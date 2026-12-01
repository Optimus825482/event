import { z } from "zod";
import { KIMLIK_KALIBI } from "./kimlik";
import {
  ALAN_ADI_KALIBI,
  AZAMI_ALAN_ADI,
  AZAMI_ILGI_MS,
  AZAMI_ISARET,
  AZAMI_KONUM,
  AZAMI_YOL,
  BOLGE_KALIBI,
  BOT_ISARETLERI,
  ETKINLIKSIZ_OLAYLAR,
  MASA_OLAYLARI,
  OLAY_TURLERI,
  TIKLAMA_BAYRAKLARI,
  UUID_KALIBI,
  type OlayTuru,
} from "./yol";

/**
 * `/api/olcum` gövdesi; çekirdek `POST /api/sales/v1/analytics` sözleşmesiyle anlamca birebir aynıdır.
 * Tek fark: burada bilinmeyen alanlar reddedilmez, ayıklanır (çekirdeğe yalnız tanınan alanlar gider).
 */
const kimlik = z.string().regex(KIMLIK_KALIBI);
const uuid = z.string().regex(UUID_KALIBI);
const konum = () => z.number().int().min(0).max(AZAMI_KONUM);
const masaOlayi = (kind: OlayTuru) => (MASA_OLAYLARI as readonly OlayTuru[]).includes(kind);

const olay = z
  .object({
    kind: z.enum(OLAY_TURLERI),
    eventId: uuid.optional(),
    path: z
      .string()
      .max(AZAMI_YOL)
      .regex(/^\/[^?#]*$/),
    id: kimlik.optional(),
    pageviewId: kimlik.optional(),
    tableId: uuid.optional(),
    zone: z.string().regex(BOLGE_KALIBI).optional(),
    x: konum().optional(),
    y: konum().optional(),
    flag: z.enum(TIKLAMA_BAYRAKLARI).optional(),
    engagedMs: z.number().int().min(0).max(AZAMI_ILGI_MS).optional(),
    scrollPct: z.number().int().min(0).max(100).optional(),
    interacted: z.boolean().optional(),
  })
  .refine((o) => ETKINLIKSIZ_OLAYLAR.includes(o.kind) || o.eventId !== undefined)
  .refine((o) => masaOlayi(o.kind) === (o.tableId !== undefined))
  .refine((o) => o.kind !== "zone_click" || o.zone !== undefined)
  .refine((o) => o.kind !== "page_engage" || o.pageviewId !== undefined)
  .refine((o) => o.kind !== "page_engage" || o.id === undefined);

export const olcumGovdesi = z.object({
  visitorId: kimlik,
  sessionId: kimlik,
  device: z.enum(["mobile", "tablet", "desktop"]),
  referrerHost: z.string().max(AZAMI_ALAN_ADI).regex(ALAN_ADI_KALIBI).nullable(),
  signals: z
    .array(z.enum(BOT_ISARETLERI))
    .max(AZAMI_ISARET)
    .refine((isaretler) => new Set(isaretler).size === isaretler.length)
    .optional(),
  events: z.array(olay).min(1).max(20),
});

export type OlcumGovdesi = z.infer<typeof olcumGovdesi>;
