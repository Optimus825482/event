import { Home, SearchX } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** Uygulama kabuğu içindeki 404: kenar çubuğu ve üst çubuk yerinde kalır. */
export default function AppNotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-blue-500/20">
        <SearchX className="size-8 text-blue-400" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-white">Sayfa bulunamadı</h1>
      <p className="max-w-md text-sm text-slate-400">
        Aradığınız kayıt silinmiş, taşınmış ya da görüntüleme yetkiniz dışında olabilir.
      </p>
      <Link href="/" className={buttonVariants({ className: "bg-blue-600 text-white hover:bg-blue-700" })}>
        <Home aria-hidden="true" />
        Panele dön
      </Link>
    </div>
  );
}
