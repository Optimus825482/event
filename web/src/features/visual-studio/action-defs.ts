import { z } from "zod";
import { db } from "@/db/client";
import type { ActionOptions } from "@/lib/action";
import { saveVisualDesignSchema } from "./schemas";
import { saveVisualDesign } from "./service";

function def<S extends z.ZodType, T>(options: ActionOptions<S, T>): ActionOptions<S, T> {
  return options;
}

/** `defineAction` seçenekleri; gerçek action `actions.ts` içinde, testler `createAction` ile çalıştırır. */
export const visualStudioActionDefs = {
  saveVisualDesign: def({
    module: "events",
    verb: "edit",
    input: saveVisualDesignSchema,
    handler: ({ actor, input }) => saveVisualDesign(db, actor, input),
  }),
};
