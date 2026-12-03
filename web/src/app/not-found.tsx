import { ENTITY_ICONS } from "@/components/ui/icons";
import { ActionButton } from "@/components/ui/actions";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <div className="flex size-20 items-center justify-center rounded-full bg-blue-500/20">
        <ENTITY_ICONS.notFound className="size-10 text-blue-400" aria-hidden="true" />
      </div>
      <p className="text-5xl font-bold text-slate-600">404</p>
      <h1 className="text-2xl font-bold text-white">Sayfa bulunamadı</h1>
      <p className="max-w-md text-sm text-slate-400">Aradığınız sayfa yok ya da taşınmış olabilir.</p>
      <ActionButton action="back" variant="default" href="/">
        Ana sayfaya dön
      </ActionButton>
    </main>
  );
}
