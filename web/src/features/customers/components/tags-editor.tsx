"use client";

import { ActionButton } from "@/components/ui/actions";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ACTION_ICONS } from "@/components/ui/icons";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { addTagAction, removeTagAction } from "../actions";
import { tagStyle } from "../vip";
import { useRunAction } from "./use-run-action";

type Props = { customerId: string; tags: string[]; canEdit: boolean };

export function TagsEditor({ customerId, tags, canEdit }: Props) {
  const router = useRouter();
  const { pending, failure, run } = useRunAction();
  const [draft, setDraft] = useState("");
  const [pendingTag, setPendingTag] = useState<string | null>(null);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() === "") return;
    run(
      addTagAction,
      { customerId, tag: draft },
      () => {
        setDraft("");
        router.refresh();
      },
      "Etiket eklendi",
    );
  }

  const tagErrors = failure?.fieldErrors.tag;

  return (
    <div className="space-y-3">
      {tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">Etiket yok.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag}>
              <span className={cn("inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium", tagStyle(tag).className)}>
                {tag}
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={`${tag} etiketini kaldır`}
                    disabled={pending}
                    className="relative -mr-1 ml-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/25 text-current transition-[background-color,transform] duration-150 ease-out after:absolute after:-inset-1 after:content-[''] hover:bg-black/45 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:after:-inset-2.5"
                    onClick={() => setPendingTag(tag)}
                  >
                    <ACTION_ICONS.close aria-hidden className="size-3.5" />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <form onSubmit={add} className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Yeni etiket"
            aria-label="Yeni etiket"
            maxLength={50}
          />
          <ActionButton action="add" type="submit" disabled={pending} />
        </form>
      ) : null}
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {tagErrors ? tagErrors.join(" ") : failure.message}
        </p>
      ) : null}
      <ConfirmDialog
        open={pendingTag !== null}
        onOpenChange={(open) => !open && setPendingTag(null)}
        variant="destructive"
        title="Etiket kaldırılsın mı?"
        description={`"${pendingTag ?? ""}" etiketi bu misafirden kaldırılacak.`}
        confirmText="Kaldır"
        cancelText="Vazgeç"
        loading={pending}
        onConfirm={() => {
          if (pendingTag === null) return;
          run(
            removeTagAction,
            { customerId, tag: pendingTag },
            () => {
              setPendingTag(null);
              router.refresh();
            },
            "Etiket kaldırıldı",
          );
        }}
      />
    </div>
  );
}
