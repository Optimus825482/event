import { z } from "zod";
import { IMAGE_SLOTS } from "@/features/sales-site/image-status";

export const listEventMediaSchema = z.object({
  eventId: z.uuid(),
});

export type ListEventMediaInput = z.infer<typeof listEventMediaSchema>;

export const setSiteImageFromMediaSchema = z.object({
  eventId: z.uuid(),
  slot: z.enum(IMAGE_SLOTS),
  mediaId: z.uuid(),
});

export type SetSiteImageFromMediaInput = z.infer<typeof setSiteImageFromMediaSchema>;

export const deleteEventMediaSchema = z.object({
  eventId: z.uuid(),
  mediaId: z.uuid(),
});

export type DeleteEventMediaInput = z.infer<typeof deleteEventMediaSchema>;

export const listGeneralMediaSchema = z.object({});

export const deleteGeneralMediaSchema = z.object({
  mediaId: z.uuid(),
});

export type DeleteGeneralMediaInput = z.infer<typeof deleteGeneralMediaSchema>;
