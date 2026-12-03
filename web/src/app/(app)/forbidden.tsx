import type { Metadata } from "next";
import { ActionButton } from "@/components/ui/actions";
import { STATUS_ICONS } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Erişim yok | EventFlow" };

/**
 * Yetkisiz kullanıcı bir sayfayı doğrudan açtığında gösterilir (`ForbiddenError`, bkz.
 * `features/auth/errors.ts`). Hangi iznin eksik olduğu gibi ayrıntı vermez.
 */
export default function Forbidden() {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <div className="flex size-20 items-center justify-center rounded-full bg-amber-500/20">
        <STATUS_ICONS.locked className="size-10 text-amber-400" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold text-white">Bu sayfaya erişim yetkiniz yok</h1>
      <p className="text-sm text-slate-400">
        Hesabınızın bu bölümü görme izni bulunmuyor. Gerekli olduğunu düşünüyorsanız yöneticinizle görüşün.
      </p>
      <ActionButton action="back" variant="default" href="/">
        Ana sayfaya dön
      </ActionButton>
    </div>
  );
}
