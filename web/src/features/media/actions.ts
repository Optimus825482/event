"use server";

import { defineAction } from "@/lib/action";
import { mediaActionDefs } from "./action-defs";

export const listEventMediaAction = defineAction(mediaActionDefs.list);
export const listGeneralMediaAction = defineAction(mediaActionDefs.listGeneral);
export const setSiteImageFromMediaAction = defineAction(mediaActionDefs.setSiteImage);
export const deleteEventMediaAction = defineAction(mediaActionDefs.delete);
export const deleteGeneralMediaAction = defineAction(mediaActionDefs.deleteGeneral);
