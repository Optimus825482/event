import "server-only";
import { Fragment } from "react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Circle, Document, Font, Image, Page, Rect, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { ALLOCATION_LABELS } from "@/domain/seating";
import { isNegativeAmount } from "@/features/archive/format";
import { formatAmount } from "@/lib/money-format";
import { chartNumber } from "./finance-charts";
import { PANEL_NAME } from "./constants";
import type { MonitorReport } from "./report";
import {
  bucketClock,
  channelLabel,
  estimatesAvailable,
  fitGateFlow,
  formatFraction,
  formatMoment,
  groupSegments,
  INTERIM_NOTE,
  isTerminalSegment,
  kindLabel,
  NO_ESTIMATE,
  NO_RECORD,
  peakBucket,
  share,
  tableFill,
} from "./report-format";
import { formatStageDuration } from "./stage-format";

// Yazı tipi ve logo kurulumu `features/reports/organization-pdf.tsx` ile aynıdır (Geist, Türkçe karakterleri içerir).
const FONT_FILE = path.join(process.cwd(), "public", "fonts", "Geist-Regular.ttf");
const FONT_FAMILY = existsSync(FONT_FILE) ? "Geist" : "Helvetica";
if (FONT_FAMILY === "Geist") {
  Font.register({ family: "Geist", fonts: [{ src: FONT_FILE }] });
}
const LOGO_FILE = path.join(process.cwd(), "public", "images", "merit-royal-logo.png");
const LOGO = existsSync(LOGO_FILE) ? readFileSync(LOGO_FILE) : null;

const INK = "#12203A";
const GOLD = "#B8924C";
const MUTED = "#667085";
const LINE = "#DCE3EC";
const PANEL = "#F7F9FC";
const INCOME = "#1F7A4D";
const EXPENSE = "#B54708";
const LOSS = "#B42318";
const WARN_BG = "#FFF6E5";

const CONTENT_WIDTH = 595.28 - 80; // A4 genişliği − yatay dolgu
/** Sayfaya sığan en çok kapı dilimi (en az ~1,5 pt çubuk); fazlası birleştirilir. */
const GATE_MAX_SLOTS = 200;

const styles = StyleSheet.create({
  page: { paddingTop: 36, paddingHorizontal: 40, paddingBottom: 64, fontFamily: FONT_FAMILY, fontSize: 8.5, color: INK, lineHeight: 1.35 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 38, height: 36, objectFit: "contain" },
  brandName: { fontSize: 12, letterSpacing: 1.6, color: INK },
  badge: { fontSize: 7.5, letterSpacing: 1.2, color: "#FFFFFF", backgroundColor: INK, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 3 },
  badgeInterim: { backgroundColor: EXPENSE },
  goldRule: { height: 1, backgroundColor: GOLD, marginBottom: 16 },
  title: { fontSize: 20, lineHeight: 1.15, color: INK, marginBottom: 4 },
  subtitle: { fontSize: 9.5, color: MUTED, marginBottom: 3 },
  notice: { backgroundColor: WARN_BG, borderWidth: 0.6, borderColor: GOLD, borderRadius: 3, padding: 8, marginTop: 8, marginBottom: 4, fontSize: 8.5 },
  section: { marginTop: 14 },
  sectionHead: { flexDirection: "row", alignItems: "center", marginBottom: 7 },
  sectionBar: { width: 3, height: 10, backgroundColor: GOLD, marginRight: 6 },
  sectionTitle: { fontSize: 9, letterSpacing: 1.2, color: INK, textTransform: "uppercase" },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  card: { width: "31.8%", backgroundColor: PANEL, borderWidth: 0.6, borderColor: LINE, borderRadius: 3, padding: 8 },
  cardLabel: { fontSize: 6.5, letterSpacing: 0.8, color: MUTED, textTransform: "uppercase", marginBottom: 3 },
  cardValue: { fontSize: 12.5, color: INK },
  cardHint: { fontSize: 6.5, color: MUTED, marginTop: 2 },
  sub: { fontSize: 7.5, color: MUTED, marginBottom: 4, marginTop: 8, textTransform: "uppercase", letterSpacing: 0.8 },
  table: { borderTopWidth: 0.6, borderTopColor: LINE },
  tableHead: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: GOLD, paddingVertical: 4 },
  tableRow: { flexDirection: "row", borderBottomWidth: 0.4, borderBottomColor: LINE, paddingVertical: 3.5 },
  th: { fontSize: 6.5, letterSpacing: 0.6, color: MUTED, textTransform: "uppercase" },
  td: { fontSize: 8, color: INK },
  right: { textAlign: "right" },
  empty: { fontSize: 8.5, color: MUTED, paddingVertical: 4 },
  legend: { flexDirection: "row", gap: 12, marginBottom: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  note: { fontSize: 7, color: MUTED, marginTop: 6 },
  footer: { position: "absolute", left: 40, right: 40, bottom: 24, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.6, borderTopColor: LINE, paddingTop: 6 },
  footerText: { fontSize: 6.5, color: MUTED, letterSpacing: 0.5 },
});

/** Geist yazı tipinde ₺ glifi yok (kutucuk çıkar): PDF'te simge yerine para birimi kodu yazılır. */
const money = (amount: string, currency: string): string => `${formatAmount(amount)} ${currency}`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead} wrap={false} minPresenceAhead={80}>
        <View style={styles.sectionBar} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Card({ label, value, hint, negative }: { label: string; value: string; hint?: string; negative?: boolean }) {
  return (
    <View style={styles.card} wrap={false}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={[styles.cardValue, ...(negative ? [{ color: LOSS }] : [])]}>{value}</Text>
      {hint ? <Text style={styles.cardHint}>{hint}</Text> : null}
    </View>
  );
}

function Empty() {
  return <Text style={styles.empty}>{NO_RECORD}</Text>;
}

type Col = { label: string; width: string; right?: boolean };

function Table({ cols, rows }: { cols: Col[]; rows: string[][] }) {
  return (
    <View style={styles.table}>
      <View style={styles.tableHead} wrap={false}>
        {cols.map((c) => (
          <Text key={c.label} style={[styles.th, { width: c.width }, ...(c.right ? [styles.right] : [])]}>
            {c.label}
          </Text>
        ))}
      </View>
      {rows.map((row, i) => (
        <View key={i} style={styles.tableRow} wrap={false}>
          {row.map((cell, j) => (
            <Text key={j} style={[styles.td, { width: cols[j]?.width ?? "10%" }, ...(cols[j]?.right ? [styles.right] : [])]}>
              {cell}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Yatay çubuk satırı: etiket, çubuk (Svg), değer. `fraction` 0..1 yalnızca geometri. */
function BarRow({ label, value, fraction, color, hollow }: { label: string; value: string; fraction: number; color: string; hollow?: boolean }) {
  const labelW = 120;
  const valueW = 110;
  const barW = CONTENT_WIDTH - labelW - valueW;
  const w = Math.max(fraction > 0 ? 1.5 : 0, fraction * barW);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 2 }} wrap={false}>
      <Text style={[styles.td, { width: labelW }]}>{label}</Text>
      <Svg width={barW} height={8}>
        <Rect x={0} y={0} width={barW} height={8} fill={LINE} />
        {hollow ? (
          <Rect x={0.5} y={0.5} width={Math.max(0, w - 1)} height={7} fill="#FFFFFF" stroke={color} strokeWidth={1} />
        ) : (
          <Rect x={0} y={0} width={w} height={8} fill={color} />
        )}
      </Svg>
      <Text style={[styles.td, styles.right, { width: valueW }]}>{value}</Text>
    </View>
  );
}

function Legend({ color, entries }: { color: string; entries: string[] }) {
  return (
    <View style={styles.legend}>
      {entries.map((e, i) => (
        <View key={e} style={styles.legendItem}>
          <Svg width={14} height={8}>
            {i === 0 ? <Rect x={0.5} y={0.5} width={13} height={7} fill="#FFFFFF" stroke={color} strokeWidth={1} /> : <Rect x={0} y={0} width={14} height={8} fill={color} />}
          </Svg>
          <Text style={{ fontSize: 7, color: MUTED }}>{e}</Text>
        </View>
      ))}
    </View>
  );
}

function Slices({ title, slices, currency, color, estimates }: { title: string; slices: MonitorReport["profitLoss"]["income"]; currency: string; color: string; estimates: boolean }) {
  const max = Math.max(0, ...slices.flatMap((s) => [estimates ? chartNumber(s.estimated) : 0, s.actual === null ? 0 : chartNumber(s.actual)]));
  return (
    <View>
      <Text style={styles.sub} minPresenceAhead={50}>{title}</Text>
      {slices.length === 0 ? (
        <Text style={styles.empty}>Kalem yok</Text>
      ) : (
        <>
          {estimates ? <Legend color={color} entries={["Tahmini", "Gerçekleşen"]} /> : <Text style={styles.note}>{NO_ESTIMATE}</Text>}
          {slices.map((s) => (
            <View key={s.key} wrap={false}>
              {estimates ? <BarRow label={s.label} value={money(s.estimated, currency)} fraction={share(chartNumber(s.estimated), max)} color={color} hollow /> : null}
              <BarRow
                label={estimates ? "" : s.label}
                value={s.actual === null ? "Girilmedi" : money(s.actual, currency)}
                fraction={s.actual === null ? 0 : share(chartNumber(s.actual), max)}
                color={color}
              />
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function GateFlow({ flow: raw }: { flow: NonNullable<MonitorReport["gateFlow"]> }) {
  if (raw.length === 0) return <Text style={styles.empty}>Kapı girişi kaydı yok.</Text>;
  const { buckets: flow, minutes } = fitGateFlow(raw, GATE_MAX_SLOTS);
  const max = Math.max(1, ...flow.map((b) => b.people));
  const h = 70;
  const gap = 1;
  const barW = Math.max(1, (CONTENT_WIDTH - gap * (flow.length - 1)) / flow.length);
  const peak = peakBucket(flow);
  const step = Math.max(1, Math.ceil(flow.length / 8));
  return (
    <View wrap={false}>
      <Svg width={CONTENT_WIDTH} height={h}>
        <Rect x={0} y={h - 0.5} width={CONTENT_WIDTH} height={0.5} fill={MUTED} />
        {flow.map((b, i) => {
          const bh = b.people > 0 ? Math.max(1, share(b.people, max) * (h - 4)) : 0;
          return <Rect key={b.start} x={i * (barW + gap)} y={h - 1 - bh} width={barW} height={bh} fill={GOLD} />;
        })}
      </Svg>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}>
        {flow.filter((_, i) => i % step === 0).map((b) => (
          <Text key={b.start} style={{ fontSize: 6.5, color: MUTED }}>
            {bucketClock(b.start)}
          </Text>
        ))}
      </View>
      {peak ? <Text style={styles.note}>Dilim: {minutes} dk. En yoğun dilim: {bucketClock(peak.start)}, {peak.people} kişi.</Text> : null}
    </View>
  );
}

function Floor({ floor }: { floor: NonNullable<MonitorReport["floor"]> }) {
  const { canvas, tables } = floor;
  if (tables.length === 0 || !(canvas.width > 0) || !(canvas.height > 0)) return <Text style={styles.empty}>Salonda masa yok.</Text>;
  const w = CONTENT_WIDTH;
  const h = Math.min(260, (w * canvas.height) / canvas.width);
  const scale = Math.min(w / canvas.width, h / canvas.height);
  const r = Math.max(4, Math.min(11, 16 * scale));
  return (
    <View wrap={false}>
      <Svg width={w} height={h}>
        <Rect x={0.5} y={0.5} width={w - 1} height={h - 1} fill={PANEL} stroke={LINE} strokeWidth={1} />
        {tables.map((t) => {
          const fill = tableFill(t);
          const cx = Math.min(w - r, Math.max(r, t.x * scale));
          const cy = Math.min(h - r, Math.max(r, t.y * scale));
          return (
            <Fragment key={t.tableId}>
              <Circle cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke={INK} strokeWidth={0.8} />
              {fill > 0 ? <Circle cx={cx} cy={cy} r={Math.max(1.5, r * Math.sqrt(fill))} fill={INK} /> : null}
            </Fragment>
          );
        })}
      </Svg>
      <Text style={styles.note}>Daire içindeki dolu alan masa doluluğunu gösterir (satılan + Casino misafiri / kapasite).</Text>
    </View>
  );
}

export function ReportDocument({ report }: { report: MonitorReport }) {
  const { event, summary, attendance, sales, profitLoss, budgetVariance, casino } = report;
  const estimates = estimatesAvailable(report);
  const cur = event.currency;
  const interim = report.kind === "interim";
  const segments = report.stageDurations === null ? null : groupSegments(report.stageDurations);
  const maxDuration = Math.max(0, ...(report.stageDurations ?? []).map((s) => s.durationMinutes ?? 0));
  const subtitle = [formatMoment(event.startsAt), event.venueName].filter((x): x is string => Boolean(x)).join(" · ");
  return (
    <Document title={`${kindLabel(report.kind)} - ${event.name}`} author={PANEL_NAME}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.brand}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image, DOM <img> değildir */}
            {LOGO ? <Image src={LOGO} style={styles.logo} /> : null}
            <Text style={styles.brandName}>{PANEL_NAME}</Text>
          </View>
          <Text style={[styles.badge, ...(interim ? [styles.badgeInterim] : [])]}>{kindLabel(report.kind).toUpperCase()}</Text>
        </View>
        <View style={styles.goldRule} />
        <Text style={styles.title}>{event.name}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <Text style={styles.subtitle}>
          {interim ? "Anlık görüntü" : "Arşivlenme"}: {formatMoment(report.generatedAt)}
        </Text>
        {interim ? <Text style={styles.notice}>{INTERIM_NOTE}</Text> : null}

        <Section title="Özet">
          <View style={styles.cards}>
            <Card label="Satılan bilet" value={`${summary.ticketsSold} / ${summary.capacity}`} />
            <Card label="Doluluk" value={formatFraction(summary.occupancyRate)} hint="Bilet + Casino misafiri" />
            <Card label="Katılım" value={formatFraction(attendance.rate)} hint={`${attendance.checkedIn} / ${attendance.expected} kişi`} />
            <Card label="Gelir (gerçekleşen)" value={money(summary.incomeActual, cur)} />
            <Card label="Gider (gerçekleşen)" value={money(summary.expenseActual, cur)} />
            <Card
              label="Net (gerçekleşen)"
              value={money(summary.netActual, cur)}
              hint={estimates ? `Tahmini ${money(summary.netEstimated, cur)}` : NO_ESTIMATE}
              negative={isNegativeAmount(summary.netActual)}
            />
          </View>
        </Section>

        <Section title="Satış ve kanallar">
          {sales.byCategory.length === 0 ? (
            <Empty />
          ) : (
            <Table
              cols={[
                { label: "Kategori", width: "40%" },
                { label: "Kesilen bilet", width: "25%", right: true },
                { label: "Gelir", width: "35%", right: true },
              ]}
              rows={sales.byCategory.map((c) => [c.label, String(c.issued), money(c.revenue, cur)])}
            />
          )}
          <Text style={styles.sub}>Kanallar</Text>
          {sales.channels === null ? (
            <Empty />
          ) : sales.channels.length === 0 ? (
            <Text style={styles.empty}>Kanal satışı yok.</Text>
          ) : (
            <Table
              cols={[
                { label: "Kanal", width: "30%" },
                { label: "Koltuk", width: "20%", right: true },
                { label: "Giriş yapan", width: "20%", right: true },
                { label: "Gelir", width: "30%", right: true },
              ]}
              rows={sales.channels.map((c) => [channelLabel(c.channel), String(c.seats), String(c.checkedIn), money(c.revenue, cur)])}
            />
          )}
        </Section>

        <Section title="Salon ve katılım">
          <View style={styles.cards}>
            <Card label="Beklenen" value={`${attendance.expected} kişi`} />
            <Card label="Giriş yapan" value={`${attendance.checkedIn} kişi`} />
            <Card label="Gelmeyen" value={`${attendance.noShow} kişi`} />
          </View>
          <Text style={styles.sub}>Salon doluluğu</Text>
          {report.floor === null ? <Empty /> : <Floor floor={report.floor} />}
          <Text style={styles.sub}>Kapı girişleri (15 dakikalık dilimler)</Text>
          {report.gateFlow === null ? <Empty /> : <GateFlow flow={report.gateFlow} />}
          {report.floor !== null && report.floor.tables.length > 0 ? (
            <View>
              <Text style={styles.sub}>Masa dökümü</Text>
              <Table
                cols={[
                  { label: "Masa", width: "26%" },
                  { label: "Tahsis", width: "22%" },
                  { label: "Kapasite", width: "13%", right: true },
                  { label: "Satılan", width: "13%", right: true },
                  { label: "Casino", width: "13%", right: true },
                  { label: "Giriş", width: "13%", right: true },
                ]}
                rows={report.floor.tables.map((t) => [
                  t.label,
                  ALLOCATION_LABELS[t.allocation],
                  String(t.capacity),
                  String(t.sold),
                  String(t.casinoGuests),
                  String(t.checkedIn),
                ])}
              />
            </View>
          ) : null}
        </Section>

        <Section title="Finans">
          <Slices title="Gelir kırılımı" slices={profitLoss.income} currency={cur} color={INCOME} estimates={estimates} />
          <Slices title="Gider kırılımı" slices={profitLoss.expense} currency={cur} color={EXPENSE} estimates={estimates} />
          <View style={[styles.cards, { marginTop: 8 }]}>
            <Card label="Net (gerçekleşen)" value={money(profitLoss.net, cur)} negative={isNegativeAmount(profitLoss.net)} />
            <Card label="Net (tahmini)" value={estimates ? money(summary.netEstimated, cur) : NO_ESTIMATE} negative={estimates && isNegativeAmount(summary.netEstimated)} />
            <Card label="Casino payı" value={money(casino.share, cur)} hint={`${casino.seats} koltuk, ${casino.guests} misafir`} />
          </View>
          <Text style={styles.sub}>Bütçe sapması (gerçekleşen − tahmini)</Text>
          {budgetVariance.length === 0 ? (
            <Text style={styles.empty}>Gider kalemi yok.</Text>
          ) : (
            <Table
              cols={[
                { label: "Kategori", width: "28%" },
                { label: "Tahmini", width: "24%", right: true },
                { label: "Gerçekleşen", width: "24%", right: true },
                { label: "Sapma", width: "24%", right: true },
              ]}
              rows={budgetVariance.map((b) => [
                b.label,
                estimates ? money(b.estimated, cur) : NO_ESTIMATE,
                b.actual === null ? "Girilmedi" : money(b.actual, cur),
                estimates && b.variance !== null ? money(b.variance, cur) : "—",
              ])}
            />
          )}
        </Section>

        <Section title="Aşama süreleri">
          {segments === null ? (
            <Empty />
          ) : segments.length === 0 ? (
            <Text style={styles.empty}>Aşama kaydı yok.</Text>
          ) : (
            segments.map((g) => (
              <View key={g.axis}>
                <Text style={styles.sub}>{g.title}</Text>
                {g.items.map((s, i) => {
                  const terminal = isTerminalSegment(s);
                  const text = s.state === "pending" ? "Bekliyor" : terminal ? (s.enteredAt ? formatMoment(s.enteredAt) : "—") : formatStageDuration(s.durationMinutes);
                  return (
                    <BarRow
                      key={`${s.key}-${i}`}
                      label={s.label}
                      value={text}
                      fraction={terminal || s.state === "pending" ? 0 : share(s.durationMinutes ?? 0, maxDuration)}
                      color={GOLD}
                    />
                  );
                })}
              </View>
            ))
          )}
        </Section>

        <View fixed style={styles.footer}>
          <Text style={styles.footerText}>{PANEL_NAME} · {kindLabel(report.kind)}</Text>
          <Text style={styles.footerText}>{formatMoment(report.generatedAt)}</Text>
          <Text style={styles.footerText} render={({ pageNumber, totalPages }) => `Sayfa ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** Raporu A4 PDF'e çevirir (saf sunucu). Ekranla aynı modelden çizilir. */
export async function renderMonitorReportPdf(report: MonitorReport): Promise<Uint8Array> {
  return new Uint8Array(await renderToBuffer(<ReportDocument report={report} />));
}
