"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { SimpleDataTable } from "@/components/ui/data-table";
import { SECTION_ICONS } from "@/components/ui/icons";
import { useRunAction } from "@/features/customers/components/use-run-action";
import type { ActionResult } from "@/lib/action";
import type { ImportRowResult, PreviewResult } from "../types";

type CommitResult = { rows: ImportRowResult[] };

type Props = {
  eventId: string;
  templateHref: string;
  /** `true`: tek hata varsa onay kapalı (tüm dosya birlikte yazılır). */
  allOrNothing: boolean;
  previewAction: (raw: unknown) => Promise<ActionResult<PreviewResult>>;
  importAction: (raw: unknown) => Promise<ActionResult<CommitResult>>;
};

function payload(eventId: string, file: File): FormData {
  const data = new FormData();
  data.set("eventId", eventId);
  data.set("file", file);
  return data;
}

type DisplayRow = { row: number; ok: boolean; summary: string; message: string };

function ResultTable({ rows }: { rows: DisplayRow[] }) {
  return (
    <SimpleDataTable
      label="İçe aktarma satırları"
      maxHeight="28rem"
      minWidth={560}
      rows={rows}
      rowKey="row"
      columns={[
        { key: "row", header: "Satır", width: 64, numeric: true, cell: (r) => r.row },
        { key: "summary", header: "Özet", cell: (r) => r.summary },
        {
          key: "status",
          header: "Durum",
          cell: (r) => <Badge variant={r.ok ? "success" : "destructive"}>{r.ok ? "Uygun" : "Hata"}</Badge>,
        },
        { key: "message", header: "Ayrıntı", muted: true, cellClassName: "whitespace-normal", cell: (r) => r.message },
      ]}
    />
  );
}

/**
 * Yükle, önizle (hiçbir şey yazılmaz), onayla. Onayda aynı dosya yeniden gönderilir ve sunucuda
 * yeniden ayrıştırılır; önizleme sonucuna güvenilmez.
 */
export function ImportPanel({ eventId, templateHref, allOrNothing, previewAction, importAction }: Props) {
  const { pending, failure, run, clear } = useRunAction();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [result, setResult] = useState<CommitResult | null>(null);

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    clear();
  }

  const blocked = preview === null || preview.okCount === 0 || (allOrNothing && preview.errorCount > 0);
  const created = result?.rows.filter((r) => r.status === "created").length ?? 0;
  const skipped = result ? result.rows.length - created : 0;

  return (
    <div className="space-y-6">
      {result === null ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (file) run(previewAction, payload(eventId, file), setPreview);
          }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="import-file" className="sr-only">
              Excel dosyası (.xlsx)
            </label>
            <input
              id="import-file"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="text-sm"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                clear();
              }}
            />
            <ActionButton action="view" type="submit" disabled={!file || pending}>
              {pending && preview === null ? "Okunuyor…" : "Önizle"}
            </ActionButton>
            <ActionButton action="download" asChild>
              <a href={templateHref} download>
                Şablonu indir
              </a>
            </ActionButton>
          </div>
          <p className="text-xs text-muted-foreground">
            Yalnızca .xlsx, en çok 10 MB ve 5000 satır; yalnızca ilk sayfa okunur. Önizlemede hiçbir şey kaydedilmez.
          </p>
        </form>
      ) : null}

      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure.message}
        </p>
      ) : null}

      {preview !== null && result === null ? (
        <section aria-labelledby="preview-title" className="space-y-3">
          <SectionHeading
            id="preview-title"
            icon={<SECTION_ICONS.list />}
            title={`Önizleme: ${preview.okCount} uygun, ${preview.errorCount} hatalı satır`}
          />
          <ResultTable
            rows={preview.rows.map((r) => ({ row: r.row, ok: r.status === "ok", summary: r.summary, message: r.message }))}
          />
          {allOrNothing && preview.errorCount > 0 ? (
            <p role="status" className="text-sm text-destructive">
              Bu içe aktarma tümüyle ya da hiç yazılır: hatalı satırları düzeltip dosyayı yeniden yükleyin.
            </p>
          ) : null}
          {!allOrNothing && preview.errorCount > 0 ? (
            <p role="status" className="text-sm text-muted-foreground">
              Hatalı satırlar atlanır, uygun olanlar oluşturulur. Kesin sonuç onay anında belirlenir (müsaitlik yeniden denetlenir).
            </p>
          ) : null}
          <div className="flex gap-3">
            <ActionButton
              action="approve"
              disabled={blocked || pending || !file}
              onClick={() => {
                if (file) run(importAction, payload(eventId, file), setResult);
              }}
            >
              {pending ? "Aktarılıyor…" : "Onayla ve içe aktar"}
            </ActionButton>
            <ActionButton action="cancel" onClick={reset} disabled={pending} />
          </div>
        </section>
      ) : null}

      {result !== null ? (
        <section aria-labelledby="result-title" className="space-y-3">
          <SectionHeading
            id="result-title"
            icon={<SECTION_ICONS.list />}
            title={`Sonuç: ${created} satır işlendi, ${skipped} satır atlandı`}
          />
          <ResultTable
            rows={result.rows.map((r) => ({ row: r.row, ok: r.status === "created", summary: "", message: r.message }))}
          />
          <ActionButton action="upload" onClick={reset}>
            Yeni dosya yükle
          </ActionButton>
        </section>
      ) : null}
    </div>
  );
}
