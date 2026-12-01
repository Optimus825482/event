import type { Metadata } from "next";
import { ContentPage } from "@/components/content-page";
import { Notice } from "@/components/ui/notice";
import { LEGAL_PAGES, LEGAL_PLACEHOLDER_NOTICE, VISIT_MEASUREMENT } from "@/content/legal";

export const metadata: Metadata = { title: LEGAL_PAGES.kvkk.title, alternates: { canonical: "/kvkk" } };

export default function KvkkPage() {
  return (
    <ContentPage eyebrow="Yasal" title={LEGAL_PAGES.kvkk.title}>
      <Notice tone="demo" data-placeholder="legal">
        {LEGAL_PLACEHOLDER_NOTICE}
      </Notice>

      <section className="space-y-3 rounded-[16px] border border-line bg-surface-raised p-6">
        <h2 className="text-2xl text-ivory">{VISIT_MEASUREMENT.title}</h2>
        {VISIT_MEASUREMENT.paragraphs.map((p) => (
          <p key={p} className="text-sm leading-relaxed text-muted">
            {p}
          </p>
        ))}
      </section>
    </ContentPage>
  );
}
