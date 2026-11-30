"use client";

import * as React from "react";
import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "warning" | "info";

interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface ToastContextType {
  toasts: Toast[];
  showToast: (type: ToastType, message: string, duration?: number) => void;
  removeToast: (id: string) => void;
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, message: string, duration = 3000) => {
      const id = `toast-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      const newToast: Toast = { id, type, message, duration };

      setToasts((prev) => [...prev, newToast]);
    },
    []
  );

  const success = useCallback(
    (message: string, duration?: number) =>
      showToast("success", message, duration),
    [showToast]
  );

  const error = useCallback(
    (message: string, duration?: number) =>
      showToast("error", message, duration),
    [showToast]
  );

  const warning = useCallback(
    (message: string, duration?: number) =>
      showToast("warning", message, duration),
    [showToast]
  );

  const info = useCallback(
    (message: string, duration?: number) =>
      showToast("info", message, duration),
    [showToast]
  );

  return (
    <ToastContext.Provider
      value={{ toasts, showToast, removeToast, success, error, warning, info }}
    >
      {children}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

// Toast Container - Sağ üstte gösterir
function ToastContainer({
  toasts,
  onRemove,
}: {
  toasts: Toast[];
  onRemove: (id: string) => void;
}) {
  // Ekran okuyucular için canlı bölge hep DOM'da durur (içerik sonradan eklenince okunur).
  return (
    <div aria-live="polite" className="pointer-events-none fixed top-4 left-4 right-4 z-[100] flex flex-col gap-2 sm:left-auto sm:w-full sm:max-w-sm">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  );
}

// Tek bir Toast öğesi
function ToastItem({
  toast,
  onRemove,
}: {
  toast: Toast;
  onRemove: (id: string) => void;
}) {
  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-400" />,
    error: <AlertCircle className="w-5 h-5 text-red-400" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-400" />,
    info: <Info className="w-5 h-5 text-blue-400" />,
  };

  const bgColors = {
    success: "bg-emerald-950/90 border-emerald-500/30",
    error: "bg-red-950/90 border-red-500/30",
    warning: "bg-amber-950/90 border-amber-500/30",
    info: "bg-blue-950/90 border-blue-500/30",
  };

  const [isExiting, setIsExiting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const remainingRef = useRef(toast.duration ?? 0);

  useEffect(() => {
    if (isPaused || isExiting || !toast.duration) return;

    const startedAt = Date.now();
    const timer = window.setTimeout(
      () => setIsExiting(true),
      Math.max(remainingRef.current, 0)
    );

    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(
        remainingRef.current - (Date.now() - startedAt),
        0
      );
    };
  }, [isPaused, isExiting, toast.duration]);

  useEffect(() => {
    if (!isExiting) return;

    const timer = window.setTimeout(() => onRemove(toast.id), 150);
    return () => window.clearTimeout(timer);
  }, [isExiting, onRemove, toast.id]);

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={cn(
        "pointer-events-auto flex items-start gap-3 p-4 rounded-lg border shadow-lg backdrop-blur-sm motion-reduce:animate-none",
        isExiting
          ? "animate-out fade-out-0 slide-out-to-right-full fill-mode-forwards duration-150"
          : "animate-in fade-in-0 slide-in-from-right-full duration-300",
        bgColors[toast.type]
      )}
    >
      {icons[toast.type]}
      <p className="flex-1 text-sm text-white">{toast.message}</p>
      <button
        onClick={() => setIsExiting(true)}
        className="p-1 rounded hover:bg-white/10 transition-colors"
        aria-label="Kapat"
      >
        <X className="w-4 h-4 text-slate-400" />
      </button>
    </div>
  );
}


