// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Membership } from "@/features/auth/departments";
import type { PermissionRow } from "@/features/auth/policy";
import { PermissionsForm } from "@/features/users/components/permissions-form";
import { ASSISTANT_GRANT_HINT } from "@/features/users/form-model";

afterEach(cleanup);

const fnbMember: Membership = { department: "fnb", level: "member" };
const fbAssistant: Membership = { department: "fnb", level: "assistant" };

function renderForm(memberships: Membership[], value: PermissionRow[] = [], onChange = vi.fn()) {
  render(<PermissionsForm memberships={memberships} value={value} onChange={onChange} />);
  return onChange;
}

describe("PermissionsForm", () => {
  it("asistan düzeyinde tabloyu ve tavan açıklamasını gösterir, delete kutusu yoktur", () => {
    renderForm([fbAssistant]);
    expect(screen.getByText(ASSISTANT_GRANT_HINT)).toBeTruthy();
    expect(screen.getByText("İzin ver")).toBeTruthy();
    expect(screen.getByLabelText("Personel: Görüntüle")).toBeTruthy();
    expect(screen.getByLabelText("Personel: Oluştur")).toBeTruthy();
    expect(screen.queryByLabelText("Personel: Sil")).toBeNull();
  });

  it("member düzeyinde mevcut 'İzin ver' tablosunu korur; seçim görüntülemeyi açar", () => {
    const onChange = renderForm([fnbMember]);
    expect(screen.queryByText(ASSISTANT_GRANT_HINT)).toBeNull();
    fireEvent.click(screen.getByLabelText("Mekânlar: Oluştur"));
    expect(onChange).toHaveBeenCalledWith([
      { module: "venues", canView: true, canCreate: true, canEdit: false, canDelete: false },
    ]);
  });

  it("görüntüleme kapanınca satırın tamamı kalkar", () => {
    const onChange = renderForm([fnbMember], [
      { module: "venues", canView: true, canCreate: true, canEdit: false, canDelete: false },
    ]);
    fireEvent.click(screen.getByLabelText("Mekânlar: Görüntüle"));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("yalnız yönetici düzeyinde tablo gösterilmez", () => {
    renderForm([{ department: "fnb", level: "manager" }]);
    expect(screen.getByText("Yönetici düzeyi departman tavanının tamamını alır.")).toBeTruthy();
    expect(screen.queryByText("İzin ver")).toBeNull();
    expect(screen.queryByLabelText("Personel: Görüntüle")).toBeNull();
  });

  it("asistan ve yönetici birlikteyken tek birleşik açıklama görünür", () => {
    renderForm([fbAssistant, { department: "casino", level: "manager" }]);
    expect(screen.getByText(/Yönetici olduğunuz departmanlarda tüm yetkiler geçerlidir/)).toBeTruthy();
    expect(screen.queryByText(ASSISTANT_GRANT_HINT)).toBeNull();
    expect(screen.queryByText("Yönetici düzeyi departman tavanının tamamını alır.")).toBeNull();
    expect(screen.getByLabelText("Personel: Görüntüle")).toBeTruthy();
  });
});
