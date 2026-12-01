"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { BUSY_CLASS, inputClass } from "@/components/ui/form-field";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/cn";
import { ERROR_MESSAGES } from "@/lib/core/errors";
import { payAction, releaseAction } from "./actions";
import { Countdown } from "./countdown-timer";
import { ExpiredView } from "./expired-view";

type Props = {
  orderToken: string;
  eventId: string;
  holdExpiresAt: string;
  serverNow: string;
  demo: boolean;
  /** Modal içi kullanımda Vazgeç sonrası sayfaya yönlendirmek yerine çağrılır. */
  onRelease?: () => void;
  /** Modal içi kullanımda süre dolduğunda çağrılır. */
  onExpire?: () => void;
  /** Geri sayımın altında, formun üstünde gösterilen (ör. DEMO) bildirimler. */
  children?: ReactNode;
};

type Field = "firstName" | "lastName" | "email" | "phone";
const FIELDS: { name: Field; label: string; type: string; autoComplete: string; inputMode?: "email" | "tel" }[] = [
  { name: "firstName", label: "Ad", type: "text", autoComplete: "given-name" },
  { name: "lastName", label: "Soyad", type: "text", autoComplete: "family-name" },
  { name: "email", label: "E-posta", type: "email", autoComplete: "email", inputMode: "email" },
  { name: "phone", label: "Telefon (isteğe bağlı)", type: "tel", autoComplete: "tel", inputMode: "tel" },
];



/** Geri sayım + alıcı formu; ödeme ve bırakma tek istekle ilerler (çift tıklama korumalı). */
export function PaymentForm({ orderToken, eventId, holdExpiresAt, serverNow, demo, onRelease, onExpire, children }: Props) {
  const router = useRouter();
  const [values, setValues] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(false);
  // Eşzamanlı ikinci tıklama state güncellenmeden gelebilir; ref anında kilitler.
  const busy = useRef(false);

  const markExpired = () => {
    setExpired(true);
    if (onExpire) onExpire();
    else router.refresh();
  };

  // Doğrulama hatasında odak ilk geçersiz alana taşınır.
  useEffect(() => {
    const order = ["firstName", "lastName", "email", "phone", "acceptTerms"];
    const first = order.find((name) => fieldErrors[name]);
    if (first) document.getElementById(first === "acceptTerms" ? "buyer-acceptTerms" : `buyer-${first}`)?.focus();
  }, [fieldErrors]);

  if (expired) return <ExpiredView eventId={eventId} />;

  const submit = async (action: "approve" | "decline") => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await payAction(orderToken, action, { ...values, acceptTerms });
      if (result.ok) {
        router.replace(`/bilet/${orderToken}`);
        return; // yönlendirme sürerken düğmeler kilitli kalır
      }
      if (result.code === "hold_expired") {
        markExpired();
        return;
      }
      setError(result.message);
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
    } catch {
      setError(ERROR_MESSAGES.core_unreachable);
    }
    busy.current = false;
    setPending(false);
  };

  const giveUp = async () => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await releaseAction(orderToken);
      if (result.ok || result.code === "order_not_found" || result.code === "hold_expired") {
        if (onRelease) onRelease();
        else router.replace(`/etkinlik/${eventId}`);
        return;
      }
      if (result.code === "already_paid") {
        router.replace(`/bilet/${orderToken}`);
        return;
      }
      setError(result.message);
    } catch {
      setError(ERROR_MESSAGES.core_unreachable);
    }
    busy.current = false;
    setPending(false);
  };

  return (
    <div data-hm="payment-form" className="flex flex-col gap-4">
      <Countdown holdExpiresAt={holdExpiresAt} serverNow={serverNow} onExpire={markExpired} />
      {children}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit("approve");
        }}
      >
        {FIELDS.map((field) => {
          const message = fieldErrors[field.name];
          const id = `buyer-${field.name}`;
          return (
            <div key={field.name} className="flex flex-col gap-1">
              <label htmlFor={id} className="text-ivory">
                {field.label}
              </label>
              <input
                id={id}
                name={field.name}
                type={field.type}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                value={values[field.name]}
                readOnly={pending}
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? `${id}-error` : undefined}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                className={inputClass(Boolean(message))}
              />
              {message ? (
                <p id={`${id}-error`} className="m-0 text-danger">
                  {message}
                </p>
              ) : null}
            </div>
          );
        })}
        <div className="flex flex-col gap-1">
          <label className="flex min-h-11 items-start gap-3 text-ivory">
            <input
              id="buyer-acceptTerms"
              type="checkbox"
              name="acceptTerms"
              checked={acceptTerms}
              aria-invalid={fieldErrors.acceptTerms ? true : undefined}
              aria-describedby={fieldErrors.acceptTerms ? "buyer-acceptTerms-error" : undefined}
              onChange={(event) => {
                if (!busy.current) setAcceptTerms(event.target.checked);
              }}
              className="size-10 shrink-0 accent-gold"
            />
            <span>
              <Link href="/kvkk" target="_blank" rel="noopener" className="inline-block -my-3 py-3 text-gold underline">
                KVKK Aydınlatma Metni
              </Link>
              {"'ni ve "}
              <Link href="/mesafeli-satis" target="_blank" rel="noopener" className="inline-block -my-3 py-3 text-gold underline">
                Mesafeli Satış Sözleşmesi
              </Link>
              {"'ni okudum, kabul ediyorum."}
            </span>
          </label>
          {fieldErrors.acceptTerms ? (
            <p id="buyer-acceptTerms-error" className="m-0 text-danger">
              {fieldErrors.acceptTerms}
            </p>
          ) : null}
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="submit"
            variant="gold"
            size="lg"
            aria-disabled={pending}
            aria-busy={pending}
            className={cn("sm:flex-1", BUSY_CLASS)}
          >
            {pending ? (
              <>
                <span
                  aria-hidden="true"
                  className="mr-2 inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
                />
                Ödeniyor…
              </>
            ) : (
              "Öde"
            )}
          </Button>
          {demo ? (
            <Button variant="glass" size="lg" aria-disabled={pending} onClick={() => void submit("decline")} className={cn("sm:flex-1", BUSY_CLASS)}>
              Reddet (deneme)
            </Button>
          ) : null}
          <Button variant="ghost" size="lg" aria-disabled={pending} onClick={() => void giveUp()} className={BUSY_CLASS}>
            Vazgeç
          </Button>
        </div>
      </form>
    </div>
  );
}
