import { z } from "zod";
import { db } from "@/db/client";
import type { ActionOptions } from "@/lib/action";
import { deleteEventMedia, listEventMedia, setSlotFromMedia } from "./service";
import { deleteEventMediaSchema, listEventMediaSchema, setSiteImageFromMediaSchema } from "./schemas";

function def<S extends z.ZodType, T>(options: ActionOptions<S, T>): ActionOptions<S, T> {
  return options;
}

export const mediaActionDefs = {
  list: def({
    module: "events",
    verb: "view",
    input: listEventMediaSchema,
    handler: ({ actor, input }) => listEventMedia(db, actor, input.eventId),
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
};
