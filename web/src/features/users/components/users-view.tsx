"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Badge } from "@/components/ui/badge";
import { ActionButton, ActionIconButton } from "@/components/ui/actions";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ACTION_ICONS, ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { isAdmin } from "@/features/auth/scope";
import { setUserActiveAction } from "../actions";
import { countUsers, filterUsers, isDeletedAccount, type RoleFilter, type StatusFilter } from "../filter";
import { accessSummary, ROLE_CHOICES } from "../form-model";
import type { LinkableStaff, UserDetail } from "../queries";
import { CreateUserForm } from "./create-user-form";
import { DeleteUserDialog } from "./delete-user-dialog";
import { EditUserForm } from "./edit-user-form";
import { SELECT_CLASS } from "./field";
import { ResetPasswordForm } from "./reset-password-form";

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; user: UserDetail }
  | { kind: "password"; user: UserDetail }
  | { kind: "toggle"; user: UserDetail }
  | { kind: "delete"; user: UserDetail }
  | null;

type Props = {
  users: UserDetail[];
  selfId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  staffOptions: LinkableStaff[];
};

export function UsersView({ users, selfId, canCreate, canEdit, canDelete, staffOptions }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [announcement, setAnnouncement] = useState("");

  const staffNames = useMemo(() => new Map(staffOptions.map((p) => [p.id, p.fullName])), [staffOptions]);
  const counts = useMemo(() => countUsers(users), [users]);
  const visible = useMemo(() => filterUsers(users, { search, role, status }), [users, search, role, status]);

  function done(message: string) {
    setAnnouncement(message);
    setDialog(null);
  }

  function setActive(user: UserDetail, active: boolean) {
    startTransition(async () => {
      const result = await setUserActiveAction({ id: user.id, active });
      setDialog(null);
      if (result.ok) {
        const message = active ? "Kullanıcı etkinleştirildi" : "Kullanıcı pasifleştirildi";
        toast.success(message);
        setAnnouncement(message);
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Kullanıcılar"
        description="Sistem kullanıcılarını, departman erişimlerini ve hesap durumlarını yönetin"
        icon={<ENTITY_ICONS.user className="text-amber-400" />}
        actions={
          canCreate ? (
            <ActionButton action="create" onClick={() => setDialog({ kind: "create" })}>
              Yeni kullanıcı
            </ActionButton>
          ) : null
        }
      />
      <p role="status" className="sr-only">
        {announcement}
      </p>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Toplam" value={counts.total} tone="amber" icon={<ENTITY_ICONS.team aria-hidden="true" />} />
        <StatCard label="Aktif" value={counts.active} tone="emerald" icon={<STATUS_ICONS.success aria-hidden="true" />} />
        <StatCard label="Pasif" value={counts.inactive} tone="red" icon={<STATUS_ICONS.cancelled aria-hidden="true" />} />
        <StatCard label="Yönetici" value={counts.admins} tone="purple" icon={<ENTITY_ICONS.admin aria-hidden="true" />} />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <ACTION_ICONS.search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Kullanıcı adı, ad, e-posta, telefon veya görev ara…"
            aria-label="Kullanıcı ara"
            className="pl-9"
          />
        </div>
        <select
          aria-label="Rol süzgeci"
          value={role}
          onChange={(event) => setRole(event.target.value as RoleFilter)}
          className={`${SELECT_CLASS} sm:w-44`}
        >
          <option value="all">Tüm roller</option>
          {ROLE_CHOICES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Durum süzgeci"
          value={status}
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
          className={`${SELECT_CLASS} sm:w-40`}
        >
          <option value="all">Tüm durumlar</option>
          <option value="active">Aktif</option>
          <option value="inactive">Pasif</option>
        </select>
      </div>

      <DataTable
        label="Kullanıcılar"
        toolbar={<DataTableToolbar title="Kullanıcılar" icon={<ENTITY_ICONS.user />} count={visible.length} />}
        minWidth={760}
        stickyFirst
      >
        <DataTableHeader>
          <DataTableRow>
            <DataTableHead>Kullanıcı adı</DataTableHead>
            <DataTableHead>Ad soyad</DataTableHead>
            <DataTableHead hideBelow="md">E-posta</DataTableHead>
            <DataTableHead>Erişim</DataTableHead>
            <DataTableHead>Durum</DataTableHead>
            <DataTableActionsHead />
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          {visible.length === 0 ? (
            <DataTableEmpty
              colSpan={6}
              title={users.length === 0 ? "Henüz kullanıcı yok" : "Süzgece uyan kullanıcı yok"}
              description={users.length === 0 ? undefined : "Arama veya süzgeçleri değiştirin."}
              icon={<ENTITY_ICONS.user />}
            />
          ) : (
            visible.map((user) => (
              <DataTableRow key={user.id}>
                <DataTableCell primary>{user.username}</DataTableCell>
                <DataTableCell>
                  {user.name}
                  {user.staffId && staffNames.get(user.staffId) ? (
                    <span className="block text-xs text-muted-foreground">Personel: {staffNames.get(user.staffId)}</span>
                  ) : null}
                </DataTableCell>
                <DataTableCell hideBelow="md">{user.email}</DataTableCell>
                <DataTableCell>
                  <Badge variant={isAdmin(user) ? "warning" : "outline"}>
                    {isAdmin(user) ? <ENTITY_ICONS.admin aria-hidden="true" /> : null}
                    {accessSummary(user.role, user.memberships)}
                  </Badge>
                </DataTableCell>
                <DataTableCell>
                  <Badge variant={isDeletedAccount(user) ? "destructive" : user.isActive ? "success" : "secondary"}>
                    {isDeletedAccount(user) ? "Silinmiş" : user.isActive ? "Aktif" : "Pasif"}
                  </Badge>
                </DataTableCell>
                <DataTableActions>
                  {canEdit && !isDeletedAccount(user) ? (
                    <>
                      <ActionIconButton
                        action="edit"
                        label={`${user.username} kullanıcısını düzenle`}
                        onClick={() => setDialog({ kind: "edit", user })}
                      />
                      <ActionIconButton
                        action="resetPassword"
                        label={`${user.username} parolasını sıfırla`}
                        onClick={() => setDialog({ kind: "password", user })}
                      />
                      <ActionIconButton
                        action={user.isActive ? "deactivate" : "activate"}
                        label={`${user.username} ${user.isActive ? "pasifleştir" : "etkinleştir"}`}
                        disabled={pending || (user.id === selfId && user.isActive)}
                        onClick={() => (user.isActive ? setDialog({ kind: "toggle", user }) : setActive(user, true))}
                      />
                    </>
                  ) : null}
                  {canDelete && user.id !== selfId && !isDeletedAccount(user) ? (
                    <ActionIconButton
                      action="delete"
                      label={`${user.username} kullanıcısını sil`}
                      disabled={pending}
                      onClick={() => setDialog({ kind: "delete", user })}
                    />
                  ) : null}
                  <ActionIconButton
                    action="view"
                    label={`${user.username} ayrıntıları ve izinleri`}
                    href={`/admin/users/${user.id}`}
                  />
                </DataTableActions>
              </DataTableRow>
            ))
          )}
        </DataTableBody>
      </DataTable>

      <Dialog open={dialog?.kind === "create"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Yeni kullanıcı</DialogTitle>
            <DialogDescription>Kullanıcı adı ve parola ile yeni bir hesap oluşturun.</DialogDescription>
          </DialogHeader>
          <CreateUserForm onDone={done} staffOptions={staffOptions} />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog?.kind === "edit"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Kullanıcıyı düzenle</DialogTitle>
            <DialogDescription>{dialog?.kind === "edit" ? dialog.user.username : ""}</DialogDescription>
          </DialogHeader>
          {dialog?.kind === "edit" ? <EditUserForm key={dialog.user.id} user={dialog.user} onDone={done} staffOptions={staffOptions} /> : null}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog?.kind === "password"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Parolayı sıfırla</DialogTitle>
            <DialogDescription>
              {dialog?.kind === "password" ? `${dialog.user.username} için yeni parola belirleyin; açık oturumları kapatılır.` : ""}
            </DialogDescription>
          </DialogHeader>
          {dialog?.kind === "password" ? <ResetPasswordForm key={dialog.user.id} userId={dialog.user.id} onDone={done} /> : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog?.kind === "toggle"}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Kullanıcı pasifleştirilsin mi?"
        description="Kullanıcı pasifleştirilecek ve tüm oturumları kapatılacak."
        confirmText="Pasifleştir"
        variant="warning"
        loading={pending}
        onConfirm={() => dialog?.kind === "toggle" && setActive(dialog.user, false)}
      />

      <DeleteUserDialog
        user={dialog?.kind === "delete" ? dialog.user : null}
        onClose={() => setDialog(null)}
        onDeleted={(message) => {
          setAnnouncement(message);
          router.refresh();
        }}
      />
    </div>
  );
}
