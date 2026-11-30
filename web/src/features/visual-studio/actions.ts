"use server";

import { defineAction } from "@/lib/action";
import { visualStudioActionDefs } from "./action-defs";

export const saveVisualDesignAction = defineAction(visualStudioActionDefs.saveVisualDesign);
