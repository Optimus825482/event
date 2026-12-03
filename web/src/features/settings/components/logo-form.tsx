"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Field, FormStatus, toFormState, type FormState } from "@/features/users/components/field";
import { uploadLogoAction } from "../actions";

const LOGO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const LOGO_MAX_BYTES = 5 * 1024 * 1024;
const LOGO_ACCEPT = LOGO_MIME_TYPES.join(",");

/** Sunucuya göndermeden önce tür ve boyut denetimi; geçersizse Türkçe gerekçe döner. */
function logoError(file: File): string | null {
  if (!(LOGO_MIME_TYPES as readonly string[]).includes(file.type)) {
    return "Yalnızca JPG, PNG veya WebP görsel seçebilirsiniz";
  }
  if (file.size > LOGO_MAX_BYTES) {
    return `Dosya en fazla ${LOGO_MAX_BYTES / (1024 * 1024)} MB olabilir`;
  }
  return null;
}

export function LogoForm({ logo }: { logo: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<FormState>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const invalid = file instanceof File && file.size > 0 ? logoError(file) : "Bir görüntü dosyası seçin";
    if (invalid) {
      setFileError(invalid);
      setState(null);
      return;
    }
    setFileError(null);
    setState(null);
    startTransition(async () => {
      const result = await uploadLogoAction(data);
      setState(toFormState(result, "Logo güncellendi"));
      if (!result.ok) toast.error(result.message);
      if (result.ok) {
        toast.success("Logo güncellendi");
        form.reset();
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-4" noValidate>
      {logo ? (
        <Image
          src={`/api/uploads/${logo}`}
          alt="Firma logosu"
          width={128}
          height={64}
          unoptimized
          className="h-16 w-auto rounded border"
        />
      ) : (
        <p className="text-sm text-muted-foreground">Logo yüklenmemiş.</p>
      )}
      <div className="w-full max-w-xs">
        <Field
          id="logo-file"
          label="Yeni logo"
          errors={fileError ? [fileError] : state?.fieldErrors?._root}
          hint="JPG, PNG veya WebP; en çok 5 MB"
        >
          <Input
            id="logo-file"
            name="file"
            type="file"
            accept={LOGO_ACCEPT}
            required
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? "logo-file-error" : undefined}
            onChange={(event) => {
              const file = event.target.files?.[0];
              setFileError(file ? logoError(file) : null);
            }}
          />
        </Field>
      </div>
      <ActionButton action="upload" type="submit" disabled={pending}>
        {pending ? "Yükleniyor…" : "Logoyu yükle"}
      </ActionButton>
      <FormStatus state={state} />
    </form>
  );
}
