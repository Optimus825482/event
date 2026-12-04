import { notFound, redirect } from "next/navigation";
import { UnauthenticatedError } from "@/features/auth/errors";
import { requirePolicyActor } from "@/features/auth/permissions";
import type { Role } from "@/features/auth/roles";
import { getActorFromHeaders, type Actor } from "@/features/auth/session";
import { OMS_BASE_PATH } from "./constants";

const NO_STORE = { "cache-control": "no-store" } as const;

/** İzleme paneline girebilen roller: owner ve admin. Karar yalnızca role bağlıdır. */
export function canMonitor(actor: { role: Role }): boolean {
  return actor.role === "owner" || actor.role === "admin";
}

/** Yalnızca izleme paneline kısıtlı rol (owner). */
export function isMonitorOnly(actor: { role: Role }): boolean {
  return actor.role === "owner";
}

/** Operasyon kabuğuna girmemesi gereken aktörün gideceği adres; kısıtsız roller için null. */
export function operationRedirect(actor: { role: Role }): string | null {
  return isMonitorOnly(actor) ? OMS_BASE_PATH : null;
}

/** OMS sayfaları için: oturum yoksa girişe, izleme yetkisi yoksa 404'e gönderir. */
export async function requireMonitorActor(): Promise<Actor> {
  let actor: Actor;
  try {
    actor = await requirePolicyActor();
  } catch (error) {
    // redirect() try bloğunun içinde çağrılmaz: yönlendirme hatası yutulurdu.
    if (error instanceof UnauthenticatedError) redirect(`/login?next=${OMS_BASE_PATH}`);
    throw error;
  }
  if (!canMonitor(actor)) notFound();
  return actor;
}

/** OMS API rotaları için: aktör ya da hazır 401/403 yanıtı. */
export async function monitorActorFromRequest(request: Request): Promise<Actor | Response> {
  const actor = await getActorFromHeaders(request.headers);
  if (!actor) return Response.json({ message: "Oturum gerekli" }, { status: 401, headers: NO_STORE });
  if (!canMonitor(actor)) {
    return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
  }
  return actor;
}

/** Operasyon API rotaları için: salt-izleme rolünü 403 ile geri çevirir, diğerleri için null. */
export function rejectMonitorOnly(actor: { role: Role }): Response | null {
  if (!isMonitorOnly(actor)) return null;
  return Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403, headers: NO_STORE });
}
