import { cn } from "@/lib/cn";

type Props = {
  index: number;
  total: number;
  tableLabel: string;
  seatNo: number | null;
  /** Sandalye numarası gösterilmeyen kiplerde masadaki kişi sayısı. */
  quantity?: number | null;
  qrSrc: string;
  /** Ana uygulamadaki "Masamı bul" adresi; tanımlı değilse bağlantı çizilmez. */
  findTableHref?: string | null;
  className?: string;
};

/** Kişi başı bilet: sıra, masa, sandalye (varsa) ve QR (PNG kendi beyaz zeminini ve sessiz alanını taşır). */
export function TicketCard({ index, total, tableLabel, seatNo, quantity, qrSrc, findTableHref, className }: Props) {
  return (
    <li
      data-hm="ticket"
      className={cn(
        "print-keep flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-line-gold bg-surface-raised p-5",
        className,
      )}
    >
      <p className="m-0 text-xs font-semibold uppercase tracking-wider text-gold-bright">✓ Onaylı E-Bilet</p>
      <h3 className="m-0 text-xl text-ivory">{`Bilet ${index} / ${total}`}</h3>
      <p className="m-0 text-sm font-semibold text-ivory">
        {seatNo === null && quantity ? `Masa ${tableLabel} · ${quantity} kişi` : `Masa ${tableLabel}`}
      </p>
      {seatNo !== null ? <p className="m-0 text-sm font-semibold text-gold-bright">{`Sandalye ${seatNo}`}</p> : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- veri adresi; next/image gerekmez */}
      <img src={qrSrc} alt={`Bilet ${index} QR kodu`} width={240} height={240} className="h-auto w-60 max-w-full rounded-[12px]" />
      {findTableHref ? (
        <a
          href={findTableHref}
          className="no-print inline-flex min-h-9 items-center rounded-full border border-line-gold px-4 text-xs font-semibold text-gold-bright no-underline transition-colors hover:border-gold hover:bg-glass"
        >
          Masanızı bulun
        </a>
      ) : null}
    </li>
  );
}
