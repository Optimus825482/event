"use server";

import { defineAction } from "@/lib/action";
import { ticketingActionDefs } from "./action-defs";

export const resendOrderEmailAction = defineAction(ticketingActionDefs.resendEmail);
export const ordersOverviewAction = defineAction(ticketingActionDefs.overview);
export const transferSeatMapAction = defineAction(ticketingActionDefs.transferSeatMap);
export const requestTransferAction = defineAction(ticketingActionDefs.requestTransfer);
export const approveTransferAction = defineAction(ticketingActionDefs.approveTransfer);
export const rejectTransferAction = defineAction(ticketingActionDefs.rejectTransfer);
