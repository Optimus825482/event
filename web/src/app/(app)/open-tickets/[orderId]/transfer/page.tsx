import { TicketX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { TransferForm } from "@/features/ticketing/components/transfer-form";
import { canRequestTransfer, getTransferSource, listTransferTargets } from "@/features/ticketing/transfers";

export const metadata: Metadata = { title: "Açık Bileti Aktar | EventFlow" };

export default async function TransferPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) notFound();
  const actor = await requirePolicyActor();
  if (!canRequestTransfer(actor)) notFound();

  const source = await getTransferSource(db, actor, orderId);
  const blocked = source.ticketCount === 0 ? "Bu siparişte aktarılacak açık bilet yok." : source.hasPendingRequest ? "Bu sipariş için bekleyen bir aktarım talebi var." : null;
  const targets = blocked ? [] : await listTransferTargets(db, actor, source.eventId);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader
        title="Açık Bileti Aktar"
        description={`${source.buyerName || source.buyerEmail || "—"} · ${source.pnr ?? "PNR yok"} · ${source.eventName}`}
        icon={<TicketX className="size-8 text-blue-400" aria-hidden />}
        back={{ href: "/open-tickets", label: "Açık Biletler" }}
      />
      {blocked ? (
        <EmptyState
          icon={<TicketX aria-hidden />}
          title="Aktarım başlatılamıyor"
          description={blocked}
          action={
            <Link href="/open-tickets" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Açık biletlere dön
            </Link>
          }
        />
      ) : (
        <TransferForm
          source={source}
          targets={targets.map((t) => ({ eventId: t.eventId, name: t.name, startsAt: t.startsAt.toISOString() }))}
        />
      )}
    </div>
  );
}
