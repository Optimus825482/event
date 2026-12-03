import { ENTITY_ICONS } from "@/components/ui/icons";
import { ActionButton } from "@/components/ui/actions";

/** Uygulama kabuğu içindeki 404: kenar çubuğu ve üst çubuk yerinde kalır. */
export default function AppNotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-blue-500/20">
        <ENTITY_ICONS.notFound className="size-8 text-blue-400" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-white">Sayfa bulunamadı</h1>
      <p className="max-w-md text-sm text-slate-400">
        Aradığınız kayıt silinmiş, taşınmış ya da görüntüleme yetkiniz dışında olabilir.
      </p>
      <ActionButton action="back" variant="default" href="/">
        Panele dön
      </ActionButton>
    </div>
  );
}
