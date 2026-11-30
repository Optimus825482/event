"use client";

import * as React from "react";
import { AlertTriangle, Loader2, Trash2, Info } from "lucide-react";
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

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "default" | "destructive" | "warning";
  onConfirm: () => void;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = "Onayla",
  cancelText = "İptal",
  variant = "default",
  onConfirm,
  loading = false,
}: ConfirmDialogProps) {
  const icons = {
    default: <Info className="w-6 h-6 text-blue-400" />,
    destructive: <Trash2 className="w-6 h-6 text-red-400" />,
    warning: <AlertTriangle className="w-6 h-6 text-amber-400" />,
  };

  const confirmButtonStyles = {
    default: "bg-blue-600 hover:bg-blue-700 text-white",
    destructive: "bg-red-600 hover:bg-red-700 text-white",
    warning: "bg-amber-500 hover:bg-amber-400 text-slate-950",
  };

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
            className={confirmButtonStyles[variant]}
          >
            {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {loading ? "İşleniyor..." : confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
