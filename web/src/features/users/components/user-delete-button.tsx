"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import type { UserSummary } from "../types";
import { DeleteUserDialog } from "./delete-user-dialog";

/** Ayrıntı sayfasındaki sil düğmesi; uygunluk kontrolü sunucu sayfasında yapılır. */
export function UserDeleteButton({ user }: { user: UserSummary }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <ActionButton action="delete" aria-label={`${user.username} kullanıcısını sil`} onClick={() => setOpen(true)}>
        Kullanıcıyı sil
      </ActionButton>
      <DeleteUserDialog
        user={open ? user : null}
        onClose={() => setOpen(false)}
        onDeleted={() => router.push("/admin/users")}
      />
    </>
  );
}
