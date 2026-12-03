"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { ACTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ACTIONS, type ActionKey } from "@/components/ui/actions";
import { buttonVariants, type ButtonVariant } from "@/components/ui/button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "destructive" | "warning";
  /**
   * Onay düğmesinin eylemi (`ACTIONS` kayıt defteri): etiket varsayılanı, simge ve renk buradan gelir
   * (`confirmText` yine önceliklidir). Verilmezse renk `variant`'tan gelir: default → mavi, destructive → kırmızı,
   * warning → amber.
   */
  action?: ActionKey;
  onConfirm: () => void;
  loading?: boolean;
}

const CONFIRM_VARIANT: Record<NonNullable<ConfirmDialogProps["variant"]>, ButtonVariant> = {
  default: "default",
  destructive: "destructive",
  warning: "warning",
};

/**
 * Onay diyaloğu. Vazgeç (varsayılan iptal etiketi; "İptal" yalnızca etkinlik/sipariş iptali içindir) + onay düğmesi.
 *
 * @example
 *   <ConfirmDialog open={open} onOpenChange={setOpen} action="delete" variant="destructive"
 *     title="Bileti sil" description="Bu işlem geri alınamaz." onConfirm={remove} loading={pending} />
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText,
  cancelText = ACTIONS.cancel.label,
  variant = "default",
  action,
  onConfirm,
  loading = false,
}: ConfirmDialogProps) {
  const icons = {
    default: <STATUS_ICONS.info className="w-6 h-6 text-blue-400" />,
    destructive: <ACTION_ICONS.delete className="w-6 h-6 text-red-400" />,
    warning: <STATUS_ICONS.warning className="w-6 h-6 text-amber-400" />,
  };

  const confirmVariant: ButtonVariant = action ? ACTIONS[action].variant : CONFIRM_VARIANT[variant];
  const ConfirmIcon = action ? ACTIONS[action].icon : null;
  const confirmLabel = confirmText ?? (action ? ACTIONS[action].label : ACTIONS.approve.label);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-start gap-4">
            <div
              className={`p-3 rounded-full ${
                variant === "destructive"
                  ? "bg-red-500/10"
                  : variant === "warning"
                  ? "bg-amber-500/10"
                  : "bg-blue-500/10"
              }`}
            >
              {icons[variant]}
            </div>
            <div className="flex-1">
              <AlertDialogTitle>{title}</AlertDialogTitle>
              <AlertDialogDescription className="mt-2">
                {description}
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-4">
          <AlertDialogCancel disabled={loading}>{cancelText}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              // Radix aksiyon tıklamasında diyaloğu kapatır; `loading` görünsün diye kapanışı
              // üst bileşen işlem bitince yapar.
              event.preventDefault();
              onConfirm();
            }}
            disabled={loading}
            aria-busy={loading}
            className={buttonVariants({ variant: confirmVariant })}
          >
            {loading ? <Loader2 className="animate-spin" aria-hidden /> : ConfirmIcon ? <ConfirmIcon aria-hidden /> : null}
            {loading ? "İşleniyor..." : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
