"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import {
  DATA_TABLE_CELL_LINK,
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableGroupRow,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ACTION_ICONS, ENTITY_ICONS } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import type { LeaderTeamCard } from "../leader-queries";
import { REVIEW_ROUTES } from "../routes";
import { formatDate } from "./leader-ui";

/** "Takımlarım": ekip bazında gruplanmış üye tablosu ve üye arama (eski `leader/team`). */
export function TeamMemberList({ teams }: { teams: LeaderTeamCard[] }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase("tr-TR");

  const groups = teams.map((team) => ({
    team,
    members: team.members.filter(
      (m) => !needle || m.fullName.toLocaleLowerCase("tr-TR").includes(needle) || m.sicilNo.toLocaleLowerCase("tr-TR").includes(needle),
    ),
  }));
  const total = groups.reduce((sum, group) => sum + group.members.length, 0);

  return (
    <DataTable
      label="Takım üyeleri"
      minWidth={560}
      stickyFirst
      toolbar={
        <DataTableToolbar title="Takımlarım" icon={<ENTITY_ICONS.team />} count={total}>
          <div className="relative w-full sm:w-64">
            <ACTION_ICONS.search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <Input
              type="search"
              aria-label="Üye ara"
              placeholder="Üye ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </DataTableToolbar>
      }
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>Ad soyad</DataTableHead>
          <DataTableHead>Sicil</DataTableHead>
          <DataTableHead hideBelow="sm">Görev</DataTableHead>
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {groups.map(({ team, members }) => (
          <Fragment key={team.id}>
            <DataTableGroupRow
              colSpan={4}
              icon={<span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: team.color }} />}
              title={team.name}
              count={`${team.members.length} üye`}
              aside={
                team.eventName
                  ? `${team.eventName}${team.eventStartsAt ? ` · ${formatDate(team.eventStartsAt)}` : ""}`
                  : "Genel ekip"
              }
            />
            {members.length === 0 ? (
              <DataTableEmpty colSpan={4} title={needle ? "Aramayla eşleşen üye yok." : "Bu ekipte üye yok."} />
            ) : (
              members.map((m) => (
                <DataTableRow key={`${team.id}-${m.staffId}`}>
                  <DataTableCell primary>
                    <Link href={REVIEW_ROUTES.member(m.staffId)} className={DATA_TABLE_CELL_LINK}>
                      {m.fullName}
                    </Link>
                  </DataTableCell>
                  <DataTableCell muted>{m.sicilNo}</DataTableCell>
                  <DataTableCell muted hideBelow="sm">
                    {m.role ?? "—"}
                  </DataTableCell>
                </DataTableRow>
              ))
            )}
          </Fragment>
        ))}
      </DataTableBody>
    </DataTable>
  );
}
