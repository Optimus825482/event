import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { SECTION_ICONS } from "@/components/ui/icons";
import { BAND_LABELS } from "@/features/reviews/labels";
import type { StaffReviewSummary } from "@/features/reviews/staff-summary";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: APP_TIME_ZONE });

/** "Değerlendirmeler" sekmesi: kişi başına tamamlanmış değerlendirme özeti (özel notlar yok). */
export function ReviewSummaryTable({ rows }: { rows: StaffReviewSummary[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<SECTION_ICONS.reviews />}
        title="Henüz tamamlanmış değerlendirme yok"
        description="Ekip kaptanları değerlendirmeleri tamamladıkça personel özeti burada listelenir."
      />
    );
  }
  return (
    <SimpleDataTable
      label="Personel puan özeti"
      toolbar={<DataTableToolbar title="Personel puan özeti" icon={<SECTION_ICONS.reviews />} count={rows.length} />}
      minWidth={640}
      stickyFirst
      rows={rows}
      rowKey="staffId"
      columns={[
        {
          key: "name",
          header: "Ad soyad",
          cell: (row) => (
            <Link
              href={`/staff/${row.staffId}`}
              className="inline-flex items-center gap-2 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            >
              <span aria-hidden className="inline-block size-3 rounded-full" style={{ backgroundColor: row.color ?? "#94a3b8" }} />
              {row.fullName}
            </Link>
          ),
        },
        { key: "sicil", header: "Sicil", muted: true, cell: (row) => row.sicilNo },
        { key: "count", header: "Değerlendirme", numeric: true, cell: (row) => row.reviewCount },
        {
          key: "score",
          header: "Ortalama puan",
          numeric: true,
          cell: (row) => (
            <Badge variant="outline">
              {row.averageScore} · {BAND_LABELS[row.band]}
            </Badge>
          ),
        },
        { key: "last", header: "Son değerlendirme", muted: true, cell: (row) => dateFormat.format(new Date(row.lastReviewAt)) },
      ]}
    />
  );
}
