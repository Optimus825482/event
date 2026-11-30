import { z } from "zod";
import { db } from "@/db/client";
import type { ActionOptions } from "@/lib/action";
import { deleteEventMedia, deleteGeneralMedia, listGeneralMedia, listSlotMedia, setSlotFromMedia } from "./service";
import {
  deleteEventMediaSchema,
  deleteGeneralMediaSchema,
  listEventMediaSchema,
  listGeneralMediaSchema,
  setSiteImageFromMediaSchema,
} from "./schemas";

function def<S extends z.ZodType, T>(options: ActionOptions<S, T>): ActionOptions<S, T> {
  return options;
}

export const mediaActionDefs = {
  // Slot seçimi için etkinlik galerisi + genel havuz birlikte listelenir.
  list: def({
    module: "events",
    verb: "view",
    input: listEventMediaSchema,
    handler: ({ actor, input }) => listSlotMedia(db, actor, input.eventId),
  }),
  listGeneral: def({
    module: "events",
    verb: "view",
    input: listGeneralMediaSchema,
    handler: ({ actor }) => listGeneralMedia(db, actor),
  }),
  setSiteImage: def({
    module: "events",
    verb: "edit",
    input: setSiteImageFromMediaSchema,
    handler: ({ actor, input }) => setSlotFromMedia(db, actor, input),
  }),
  delete: def({
    module: "events",
    verb: "edit",
    input: deleteEventMediaSchema,
    handler: ({ actor, input }) => deleteEventMedia(db, actor, input),
  }),
  deleteGeneral: def({
    module: "events",
    verb: "edit",
    input: deleteGeneralMediaSchema,
    handler: ({ actor, input }) => deleteGeneralMedia(db, actor, input),
  }),
};
