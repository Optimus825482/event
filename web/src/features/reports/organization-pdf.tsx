import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Document, Font, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatMoney, formatRate } from "@/features/archive/format";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { formatDate } from "@/lib/utils";
import type { AttendanceReport, CasinoReport, EntertainmentReport, FnbReport, OrganizationReport } from "./organization";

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

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingHorizontal: 40,
    paddingBottom: 64,
    fontFamily: FONT_FAMILY,
    fontSize: 8.5,
    color: INK,
    lineHeight: 1.35,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 38, height: 36, objectFit: "contain" },
  brandName: { fontSize: 13, letterSpacing: 2.2, color: INK },
  brandSub: { fontSize: 6.5, letterSpacing: 2.6, color: GOLD, marginTop: 2 },
  headerRight: { alignItems: "flex-end" },
  headerMeta: { fontSize: 6.5, letterSpacing: 1.4, color: MUTED, textTransform: "uppercase" },
  goldRule: { height: 1, backgroundColor: GOLD, marginBottom: 18 },
  kicker: { fontSize: 7, letterSpacing: 2.4, color: GOLD, textTransform: "uppercase", marginBottom: 5 },
  title: { fontSize: 22, lineHeight: 1.15, color: INK, marginBottom: 4 },
  subtitle: { fontSize: 10, color: MUTED, marginBottom: 14 },
  metaGrid: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 0.6, borderTopColor: LINE, paddingTop: 10, marginBottom: 16 },
  metaCell: { width: "25%", paddingRight: 8 },
  metaLabel: { fontSize: 6.5, letterSpacing: 1.1, color: MUTED, textTransform: "uppercase", marginBottom: 2 },
  metaValue: { fontSize: 8.5, color: INK },
  section: { marginBottom: 14 },
  sectionHead: { flexDirection: "row", alignItems: "center", marginBottom: 7 },
  sectionBar: { width: 3, height: 10, backgroundColor: GOLD, marginRight: 6 },
  sectionTitle: { fontSize: 9, letterSpacing: 1.5, color: INK, textTransform: "uppercase" },
  sectionNote: { fontSize: 7, color: MUTED, marginLeft: 6 },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  card: { width: "31.8%", backgroundColor: PANEL, borderWidth: 0.6, borderColor: LINE, borderRadius: 3, padding: 8, marginBottom: 1 },
  cardLabel: { fontSize: 6.5, letterSpacing: 0.8, color: MUTED, textTransform: "uppercase", marginBottom: 3 },
  cardValue: { fontSize: 13, color: INK },
  cardHint: { fontSize: 6.5, color: MUTED, marginTop: 2 },
  rows: { flexDirection: "row", flexWrap: "wrap" },
  row: { width: "50%", flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, paddingRight: 12, borderBottomWidth: 0.5, borderBottomColor: LINE },
  rowLabel: { color: MUTED },
  rowValue: { color: INK },
  table: { marginTop: 6, borderTopWidth: 0.6, borderTopColor: LINE },
  tableHead: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: GOLD, paddingVertical: 4 },
  tableRow: { flexDirection: "row", borderBottomWidth: 0.4, borderBottomColor: LINE, paddingVertical: 3.5 },
  th: { fontSize: 6.5, letterSpacing: 0.6, color: MUTED, textTransform: "uppercase" },
  td: { fontSize: 8, color: INK },
  right: { textAlign: "right" },
  empty: { fontSize: 8, color: MUTED, marginTop: 4 },
  barTrack: { width: "100%", height: 5, backgroundColor: LINE, borderRadius: 2, marginTop: 2 },
  barFill: { height: 5, backgroundColor: GOLD, borderRadius: 2 },
  footer: {
    position: "absolute",
    left: 40,
    right: 40,
    bottom: 24,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.6,
    borderTopColor: LINE,
    paddingTop: 6,
  },
  footerText: { fontSize: 6.5, color: MUTED, letterSpacing: 0.5 },
  note: { fontSize: 7, color: MUTED, marginTop: 8 },
});

function money(amount: string | null | undefined, currency: string | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return currency ? formatMoney(amount, currency) : amount;
}

function rate(value: number | null | undefined): string {
  return formatRate(value ?? null);
}

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={styles.cardValue}>{value}</Text>
      {hint ? <Text style={styles.cardHint}>{hint}</Text> : null}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionBar} />
        <Text style={styles.sectionTitle}>{title}</Text>
        {note ? <Text style={styles.sectionNote}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

type Column = { key: string; label: string; width: number; align?: "right" };

function Table({ columns, rows }: { columns: Column[]; rows: Record<string, string>[] }) {
  if (rows.length === 0) return null;
  return (
    <View style={styles.table}>
      <View style={styles.tableHead}>
        {columns.map((c) => (
          <Text key={c.key} style={[styles.th, { width: c.width }, ...(c.align === "right" ? [styles.right] : [])]}>
            {c.label}
          </Text>
        ))}
      </View>
      {rows.map((row, index) => (
        <View key={index} style={styles.tableRow} wrap={false}>
          {columns.map((c) => (
            <Text key={c.key} style={[styles.td, { width: c.width }, ...(c.align === "right" ? [styles.right] : [])]}>
              {row[c.key] ?? "—"}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function AttendanceBlock({ attendance }: { attendance: AttendanceReport }) {
  return (
    <Section title="Giriş ve Kapı Özeti">
      <View style={styles.cards}>
        <Card label="Beklenen giriş" value={String(attendance.expected)} />
        <Card label="Giriş yapan" value={String(attendance.checkedIn)} />
        <Card label="Kalan" value={String(attendance.remaining)} />
        <Card label="Giriş yüzdesi" value={`%${attendance.checkInPercentage}`} />
        <Card label="Bilet girişi" value={`${attendance.tickets.checkedIn} / ${attendance.tickets.issued}`} hint="giriş / satılan" />
        <Card
          label="Rezervasyon girişi"
          value={`${attendance.reservations.checkedIn} / ${attendance.reservations.expected}`}
          hint="giriş / beklenen"
        />
      </View>
      <View style={styles.rows}>
        <Row label="Beklenen misafir" value={String(attendance.reservations.guestsExpected)} />
        <Row label="Giriş yapan misafir" value={String(attendance.reservations.guestsCheckedIn)} />
      </View>
      <Table
        columns={[
          { key: "gate", label: "Kapı", width: 255 },
          { key: "tickets", label: "Bilet", width: 130, align: "right" },
          { key: "reservations", label: "Rezervasyon", width: 130, align: "right" },
        ]}
        rows={attendance.gates.map((g) => ({
          gate: g.gate === null ? "Belirtilmedi" : `Kapı ${g.gate}`,
          tickets: String(g.tickets),
          reservations: String(g.reservations),
        }))}
      />
      {attendance.gates.length === 0 ? <Text style={styles.empty}>Kapı dağılımı kaydı yok.</Text> : null}
    </Section>
  );
}

function EntertainmentBlock({ entertainment }: { entertainment: EntertainmentReport }) {
  const s = entertainment.summary;
  const currency = s.currency;
  return (
    <>
      <Section title="Organizasyon Özeti">
        <View style={styles.cards}>
          <Card label="Toplam kapasite" value={String(s.totalCapacity)} hint={`${s.sellableSeatCount} satılabilir sandalye`} />
          <Card label="Masa / loca" value={String(s.tableCount)} hint={`${s.casinoTableCount} casino · ${s.onlineTableCount} online`} />
          <Card label="Satılan bilet" value={String(s.ticketsSold)} hint={s.demoTicketsSold > 0 ? `${s.demoTicketsSold} demo` : "gerçek satış"} />
          <Card label="Doluluk" value={rate(s.rates.occupancy)} hint={`Katılım ${rate(s.rates.attendance)}`} />
          <Card label="Check-in" value={String(s.ticketsCheckedIn)} hint="giriş yapan bilet" />
          <Card label="Net gelir" value={money(s.netActual, currency)} hint="gerçekleşen gelir - gider" />
        </View>
      </Section>

      <Section title="Satış ve Bilet">
        <View style={styles.rows}>
          <Row label="Satılan bilet" value={String(s.ticketsSold)} />
          <Row label="Bilet geliri" value={money(s.ticketRevenue, currency)} />
          <Row label="Demo bilet" value={String(s.demoTicketsSold)} />
          <Row label="Demo bilet geliri" value={money(s.demoTicketRevenue, currency)} />
          <Row label="Giriş yapan bilet" value={String(s.ticketsCheckedIn)} />
          <Row label="No-show oranı" value={rate(s.rates.noShow)} />
        </View>
        <Table
          columns={[
            { key: "label", label: "Kategori", width: 255 },
            { key: "issued", label: "Satılan", width: 110, align: "right" },
            { key: "revenue", label: "Gelir", width: 150, align: "right" },
          ]}
          rows={s.details.categories.map((c) => ({
            label: c.label,
            issued: String(c.issued),
            revenue: money(c.revenue, currency),
          }))}
        />
      </Section>

      <Section title="Masa ve Kapasite">
        <View style={styles.rows}>
          <Row label="Masa sayısı" value={String(s.tableCount)} />
          <Row label="Toplam kapasite" value={String(s.totalCapacity)} />
          <Row label="Satılabilir sandalye" value={String(s.sellableSeatCount)} />
          <Row label="Online masa" value={String(s.onlineTableCount)} />
          <Row label="Casino masası" value={String(s.casinoTableCount)} />
          <Row label="Casino sandalyesi" value={String(s.casinoSeatCount)} />
        </View>
      </Section>

      <Section title="Casino">
        <View style={styles.cards}>
          <Card label="Ayrılan masa" value={String(s.casinoTableCount)} />
          <Card label="Casino kapasitesi" value={String(s.casinoSeatCount)} />
          <Card label="Rezervasyon" value={String(s.reservationCount)} />
        </View>
        <View style={styles.rows}>
          <Row label="Giriş yapan rezervasyon" value={String(s.reservationsCheckedIn)} />
          <Row label="No-show rezervasyon" value={String(s.reservationsNoShow)} />
          <Row label="Beklenen misafir" value={String(s.guestsExpected)} />
          <Row label="Giriş yapan misafir" value={String(s.guestsCheckedIn)} />
        </View>
      </Section>

      <Section title="Finans">
        <View style={styles.rows}>
          <Row label="Bilet geliri" value={money(s.ticketRevenue, currency)} />
          <Row label="Gerçekleşen diğer gelir" value={money(s.actualOtherIncome, currency)} />
          <Row label="Casino payı" value={money(s.casinoShare, currency)} />
          <Row label="Gerçekleşen gider" value={money(s.actualExpense, currency)} />
          <Row label="Net (gerçekleşen)" value={money(s.netActual, currency)} />
          <Row label="Tahmini gider" value={money(s.estimatedExpense, currency)} />
          <Row label="Sanatçı ücreti" value={money(s.artistFee, currency)} />
        </View>
        <Table
          columns={[
            { key: "direction", label: "Yön", width: 62 },
            { key: "label", label: "Kalem", width: 195 },
            { key: "estimated", label: "Tahmini", width: 129, align: "right" },
            { key: "actual", label: "Gerçekleşen", width: 129, align: "right" },
          ]}
          rows={s.details.financeItems.map((f) => ({
            direction: f.direction === "expense" ? "Gider" : "Gelir",
            label: f.label,
            estimated: money(f.estimatedAmount, currency),
            actual: money(f.actualAmount, currency),
          }))}
        />
      </Section>

      <Section title="Personel">
        <View style={styles.rows}>
          <Row label="Personel sayısı" value={String(s.fnbStaffCount)} />
          <Row label="Ekip sayısı" value={s.details.teamCount === null || s.details.teamCount === undefined ? "—" : String(s.details.teamCount)} />
        </View>
      </Section>
    </>
  );
}

function FnbBlock({ fnb }: { fnb: FnbReport }) {
  const totalRated = fnb.reviews.distribution.reduce((sum, d) => sum + d.count, 0);
  return (
    <>
      <Section title="Personel ve Organizasyon">
        <View style={styles.cards}>
          <Card label="Personel sayısı" value={String(fnb.staffCount)} />
          <Card label="Ekip sayısı" value={String(fnb.teamCount)} />
          <Card label="Grup sayısı" value={String(fnb.groupCount)} hint={`${fnb.lodgeGroupCount} loca grubu`} />
          <Card label="Servis noktası" value={String(fnb.servicePointCount)} />
          <Card label="Aktif atama" value={String(fnb.assignmentCount)} />
          <Card label="Loca grubu" value={String(fnb.lodgeGroupCount)} />
        </View>
      </Section>

      <Section title="Personel Değerlendirme Özeti" note={`${fnb.reviews.completedCount} tamamlanmış / ${fnb.reviews.count} kayıt`}>
        {fnb.reviews.ratedCount === 0 ? (
          <Text style={styles.empty}>Değerlendirme yok.</Text>
        ) : (
          <>
            <View style={styles.cards}>
              <Card label="Ortalama puan" value={`${fnb.reviews.averageScore ?? "—"} / 5`} hint={`${fnb.reviews.ratedCount} puanlanan değerlendirme`} />
              <Card label="Tamamlanan" value={String(fnb.reviews.completedCount)} hint={`${fnb.reviews.count} toplam kayıt`} />
              <Card label="Puanlanan" value={String(fnb.reviews.ratedCount)} hint={`${totalRated} yıldız kaydı`} />
            </View>
            {fnb.reviews.distribution.map((d) => {
              const width = totalRated > 0 ? `${Math.max(2, Math.round((d.count / totalRated) * 100))}%` : "2%";
              return (
                <View key={d.score} style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
                  <Text style={{ width: 44, fontSize: 8 }}>{d.score} yıldız</Text>
                  <View style={{ flexGrow: 1, marginRight: 8 }}>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width }]} />
                    </View>
                  </View>
                  <Text style={{ width: 24, textAlign: "right", fontSize: 8 }}>{d.count}</Text>
                </View>
              );
            })}
          </>
        )}
      </Section>

      <Section title="Ekipler">
        <Table
          columns={[
            { key: "name", label: "Ekip", width: 360 },
            { key: "members", label: "Personel", width: 155, align: "right" },
          ]}
          rows={fnb.teams.map((t) => ({ name: t.name, members: String(t.memberCount) }))}
        />
        {fnb.teams.length === 0 ? <Text style={styles.empty}>Ekip kaydı yok.</Text> : null}
      </Section>

      <Section title="Gruplar ve Localar">
        <Table
          columns={[
            { key: "name", label: "Grup", width: 195 },
            { key: "type", label: "Tür", width: 90 },
            { key: "tables", label: "Masa", width: 70, align: "right" },
            { key: "team", label: "Ekip", width: 160 },
          ]}
          rows={fnb.groups.map((g) => ({
            name: g.name,
            type: g.groupType === "loca" ? "Loca" : "Standart",
            tables: String(g.tableCount),
            team: g.teamName ?? "—",
          }))}
        />
        {fnb.groups.length === 0 ? <Text style={styles.empty}>Grup kaydı yok.</Text> : null}
      </Section>

      <Section title="Servis Noktaları">
        <Table
          columns={[
            { key: "name", label: "Servis noktası", width: 268 },
            { key: "required", label: "Gerekli", width: 124, align: "right" },
            { key: "assigned", label: "Atanan", width: 123, align: "right" },
          ]}
          rows={fnb.servicePoints.map((s) => ({
            name: s.name,
            required: String(s.requiredStaffCount),
            assigned: String(s.assignedCount),
          }))}
        />
        {fnb.servicePoints.length === 0 ? <Text style={styles.empty}>Servis noktası kaydı yok.</Text> : null}
      </Section>
    </>
  );
}

function CasinoBlock({ casino }: { casino: CasinoReport }) {
  return (
    <>
      <Section title="Casino Özeti">
        <View style={styles.cards}>
          <Card label="Ayrılan masa" value={String(casino.casinoTableCount)} />
          <Card label="Koltuk kapasitesi" value={String(casino.casinoSeatCount)} />
          <Card label="Aktif rezervasyon" value={String(casino.reservedCount)} hint={`${casino.reservedGuests} misafir`} />
          <Card label="Giriş yapan" value={String(casino.checkedInCount)} hint={`${casino.checkedInGuests} misafir`} />
          <Card label="Bekleyen" value={String(casino.pendingCount)} hint={`${casino.pendingGuests} misafir`} />
          <Card label="No-show" value={String(casino.noShowCount)} hint={`${casino.noShowGuests} misafir`} />
        </View>
      </Section>

      <Section title="Rezervasyon ve Misafir Girişi">
        <View style={styles.rows}>
          <Row label="Rezerve edilen" value={String(casino.reservedCount)} />
          <Row label="Giriş yapan" value={String(casino.checkedInCount)} />
          <Row label="Bekleyen" value={String(casino.pendingCount)} />
          <Row label="Gelmeyen (no-show)" value={String(casino.noShowCount)} />
          <Row label="İptal" value={String(casino.cancelledCount)} />
          <Row label="Rezerve misafir" value={String(casino.reservedGuests)} />
          <Row label="Giriş yapan misafir" value={String(casino.checkedInGuests)} />
          <Row label="Bekleyen misafir" value={String(casino.pendingGuests)} />
        </View>
      </Section>

      <Section title="İç Transfer">
        <View style={styles.rows}>
          <Row label="Casino maliyet kipi" value={casino.costMode === "transfer" ? "Transfer" : "Ücretsiz"} />
          <Row label="Sandalye başı transfer fiyatı" value={casino.costMode === "transfer" ? money(casino.transferPrice, casino.currency) : "—"} />
        </View>
      </Section>
    </>
  );
}

function OrganizationReportDocument({ report }: { report: OrganizationReport }) {
  const event = report.event;
  return (
    <Document
      title={`${report.departmentLabel} Organizasyon Raporu - ${event.name}`}
      author="Merit Royal EventFlow PRO"
      subject={`${report.departmentLabel} organizasyon raporu`}
      creator="EventFlow PRO"
      language="tr-TR"
    >
      <Page size="A4" style={styles.page} wrap>
        <View style={styles.header}>
          <View style={styles.brand}>
            {/* react-pdf Image alt desteklemez; antet metni marka adını taşır. */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {LOGO ? <Image src={{ data: LOGO, format: "png" }} style={styles.logo} /> : null}
            <View>
              <Text style={styles.brandName}>MERIT ROYAL</Text>
              <Text style={styles.brandSub}>EVENTFLOW PRO</Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.headerMeta}>Organizasyon Raporu</Text>
            <Text style={styles.headerMeta}>{report.departmentLabel}</Text>
          </View>
        </View>
        <View style={styles.goldRule} />

        <Text style={styles.kicker}>{report.departmentLabel} · Organizasyon Raporu</Text>
        <Text style={styles.title}>{event.name}</Text>
        <Text style={styles.subtitle}>{formatDate(event.startsAt, "full")}</Text>

        <View style={styles.metaGrid}>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>Tarih</Text>
            <Text style={styles.metaValue}>{formatDate(event.startsAt, "datetime")}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>Etkinlik türü</Text>
            <Text style={styles.metaValue}>{event.eventType ?? "—"}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>Sanatçı</Text>
            <Text style={styles.metaValue}>{event.artistName ?? "—"}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>Durum</Text>
            <Text style={styles.metaValue}>{event.isArchived ? "Arşivlendi" : EVENT_STATUS_LABELS[event.status]}</Text>
          </View>
        </View>

        {report.department === "entertainment" ? <EntertainmentBlock entertainment={report.entertainment} /> : null}
        {report.department === "fnb" ? <FnbBlock fnb={report.fnb} /> : null}
        {report.department === "casino" ? <CasinoBlock casino={report.casino} /> : null}

        <AttendanceBlock attendance={report.attendance} />

        {report.department === "entertainment" && report.entertainment.source === "archive" ? (
          <Text style={styles.note}>
            Kaynak: arşiv anlık görüntüsü (sürüm {report.entertainment.revision ?? "—"},{" "}
            {report.entertainment.archivedAt ? formatDate(report.entertainment.archivedAt, "datetime") : "—"}).
          </Text>
        ) : (
          <Text style={styles.note}>Kaynak: canlı etkinlik verileri. Rapor oluşturma: {formatDate(new Date(), "datetime")}.</Text>
        )}

        <View fixed style={styles.footer}>
          <Text style={styles.footerText}>Merit Royal · EventFlow PRO</Text>
          <Text style={styles.footerText}>{formatDate(new Date(), "short")}</Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => `Sayfa ${pageNumber} / ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}

/** Rapor verisini A4 PDF'e çevirir (saf sunucu, ekran görüntüsü yok). */
export async function renderOrganizationReportPdf(report: OrganizationReport): Promise<Uint8Array> {
  return new Uint8Array(await renderToBuffer(<OrganizationReportDocument report={report} />));
}

const ASCII: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

/** Dosya adı: `organizasyon-raporu-<departman>-<etkinlik>.pdf` (ASCII, başlık güvenli). */
export function organizationReportFileName(report: OrganizationReport): string {
  const slug =
    report.event.name
      .toLocaleLowerCase("tr-TR")
      .replace(/[çğıöşü]/g, (c) => ASCII[c] ?? c)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "etkinlik";
  return `organizasyon-raporu-${report.department}-${slug}.pdf`;
}
