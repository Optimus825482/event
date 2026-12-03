"use client";

import { Check, ClipboardList, FolderOpen, Layers, Sofa, UserCog } from "lucide-react";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Button } from "@/components/ui/button";
import { TAB_ACTIVE, TAB_BAR, TAB_BASE, TAB_IDLE } from "@/components/ui/tab-styles";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { TeamOrganizationData } from "../queries";
import { AssignmentsStep } from "./assignments-step";
import { ExtraStaffStep } from "./extra-staff-step";
import { GroupsStep } from "./groups-step";
import { HistoryControls } from "./history-controls";
import { LocaStep } from "./loca-step";
import {
  createOrganizationStore,
  OrganizationStoreContext,
  resolveWizardStep,
  useOrganization,
  WIZARD_STEPS,
  wizardStepSlug,
  type WizardStepId,
} from "./store";
import { SummaryStep } from "./summary-step";
import { TeamsStep } from "./teams-step";
import { TemplatePanel } from "./template-panel";
import { TutorialDialog } from "./tutorial-dialog";

const STEP_ICONS: Record<WizardStepId, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  groups: Layers,
  loca: Sofa,
  teams: ENTITY_ICONS.team,
  assignments: UserCog,
  extra: ENTITY_ICONS.walkIn,
  summary: ClipboardList,
};

/** Ekip organizasyonu sihirbazı: her adım ayrı bileşen, taslak tek Zustand deposunda. */
export function TeamOrganizationWizard({ data, initialStepSlug }: { data: TeamOrganizationData; initialStepSlug?: string }) {
  const [store] = useState(() => createOrganizationStore(data.organization, resolveWizardStep(initialStepSlug)));

  // Kayıt / şablon uygulama sonrası `router.refresh()` yeni sunucu verisi getirir: taslak yenilenir.
  useEffect(() => {
    store.getState().reset(data.organization);
  }, [store, data.organization]);

  return (
    <OrganizationStoreContext.Provider value={store}>
      <WizardBody data={data} />
    </OrganizationStoreContext.Provider>
  );
}

function Stepper({ current, onSelect }: { current: WizardStepId; onSelect: (id: WizardStepId) => void }) {
  const index = WIZARD_STEPS.findIndex((s) => s.id === current);
  const nav = useRef<HTMLElement>(null);
  // Dar ekranda adımlar yatay kaydırılır (sayfa değil); etkin adım görünür tutulur.
  useEffect(() => {
    const box = nav.current;
    const el = box?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!box || !el) return;
    const offset = el.getBoundingClientRect().left - box.getBoundingClientRect().left;
    box.scrollLeft += offset - (box.clientWidth - el.offsetWidth) / 2;
  }, [current]);
  return (
    <nav ref={nav} aria-label="Sihirbaz adımları" className="overflow-x-auto">
      <ol className={cn(TAB_BAR, "mx-auto flex w-max max-w-none overflow-visible")}>
        {WIZARD_STEPS.map((s, i) => {
          const active = i === index;
          const done = i < index;
          const Icon = STEP_ICONS[s.id];
          return (
            <li key={s.id} className="flex">
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                aria-current={active ? "step" : undefined}
                title={s.description}
                className={cn(
                  TAB_BASE,
                  active ? TAB_ACTIVE.blue : done ? "border-transparent bg-green-700 text-white shadow-control hover:bg-green-600" : TAB_IDLE,
                )}
              >
                {done ? <Check aria-hidden /> : <Icon aria-hidden />}
                <span>
                  {i + 1}. {s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function WizardBody({ data }: { data: TeamOrganizationData }) {
  const step = useOrganization((s) => s.step);
  const setStep = useOrganization((s) => s.setStep);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const readOnly = !data.permissions.edit;
  const index = WIZARD_STEPS.findIndex((s) => s.id === step);
  const eventId = data.organization.event.id;
  const current = WIZARD_STEPS[index];

  // Adımı URL'de tutar. `router.replace` yerine `replaceState`: sunucu yeniden çalışırsa
  // `data.organization` kimliği değişip taslak sıfırlanırdı; adres çubuğu yine geçmişe eklemeden güncellenir.
  const changeStep = useCallback(
    (next: WizardStepId) => {
      setStep(next);
      const params = new URLSearchParams(searchParams.toString());
      params.set("adim", wizardStepSlug(next));
      window.history.replaceState(window.history.state, "", `${pathname}?${params.toString()}`);
    },
    [pathname, searchParams, setStep],
  );

  return (
    <div className="space-y-6">
      <Stepper current={step} onSelect={changeStep} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-white">{current?.title}</h2>
        <div className="flex flex-wrap gap-2">
          {readOnly ? null : <HistoryControls />}
          <TutorialDialog />
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="neutral" size="sm">
                <FolderOpen aria-hidden className="size-4" />
                Şablonlar
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Organizasyon şablonları</DialogTitle>
                <DialogDescription>Kayıtlı bir şablonu uygulayın ya da son kaydedilmiş durumu şablon yapın.</DialogDescription>
              </DialogHeader>
              <TemplatePanel
                eventId={eventId}
                templates={data.templates}
                canApply={data.permissions.edit}
                canCreate={data.permissions.createTemplate}
                canDelete={data.permissions.deleteTemplate}
              />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {step === "groups" ? <GroupsStep readOnly={readOnly} plan={data.plan} /> : null}
      {step === "loca" ? <LocaStep rows={data.organization.locaStaffing} eventId={eventId} canEdit={!readOnly} /> : null}
      {step === "teams" ? <TeamsStep readOnly={readOnly} /> : null}
      {step === "assignments" ? <AssignmentsStep readOnly={readOnly} /> : null}
      {step === "extra" ? <ExtraStaffStep readOnly={readOnly} /> : null}
      {step === "summary" ? <SummaryStep eventId={eventId} readOnly={readOnly} sectionHeads={data.organization.sectionHeads} /> : null}

      <div className="flex justify-between">
        <ActionButton
          action="back"
          disabled={index <= 0}
          onClick={() => {
            const prev = WIZARD_STEPS[index - 1];
            if (prev) changeStep(prev.id);
          }}
        >
          Geri
        </ActionButton>
        <ActionButton
          action="next"
          disabled={index >= WIZARD_STEPS.length - 1}
          onClick={() => {
            const next = WIZARD_STEPS[index + 1];
            if (next) changeStep(next.id);
          }}
        />
      </div>
    </div>
  );
}
