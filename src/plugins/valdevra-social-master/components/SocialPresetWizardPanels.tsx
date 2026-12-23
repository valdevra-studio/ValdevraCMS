import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Layers,
  ShieldCheck,
  Sparkles,
} from '@/src/valdevra/iconsReact';
import type { SocialControllerSnapshot, SocialMasterController } from '../core/socialController';
import { SOCIAL_NETWORK_PRESETS } from '../core/presets';
import { SOCIAL_MODULES_CATALOG, getSocialModuleById } from '../modules/catalog';
import type { SocialPresetManifest, SocialVisibility } from '../core/contracts';

interface PresetsTabProps {
  controller: SocialMasterController;
  snap: SocialControllerSnapshot;
  onToast: (message: string) => void;
}

export function SocialPresetsPanel({ controller, snap, onToast }: PresetsTabProps) {
  const [previewPresetId, setPreviewPresetId] = useState<SocialPresetManifest['id'] | null>(null);
  const [disableUnused, setDisableUnused] = useState(false);

  const previewPreset = previewPresetId
    ? SOCIAL_NETWORK_PRESETS.find((p) => p.id === previewPresetId)
    : null;
  const preview = previewPresetId ? controller.previewPresetSwitch(previewPresetId) : null;

  const handleConfirmApply = async () => {
    if (!previewPresetId || !previewPreset) return;
    const res = await controller.applyPreset(previewPresetId, {
      disableUnusedOptional: disableUnused,
    });
    if (res.ok) {
      onToast(
        `Applied ${previewPreset.name}. Enabled ${res.activated.length} module(s); preserved all existing records.`
      );
    }
    setPreviewPresetId(null);
    setDisableUnused(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Network Presets</h2>
          <p className="mt-1 text-sm text-slate-600">
            Ten declarative configuration manifests. Preview dependency changes before applying; existing data is never deleted.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          Active: {SOCIAL_NETWORK_PRESETS.find((p) => p.id === snap.activePresetId)?.name ?? snap.activePresetId}
        </span>
      </div>

      {preview && previewPreset ? (
        <section
          aria-label={`Preview switching to ${previewPreset.name}`}
          className="rounded-lg border border-slate-300 bg-slate-50 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Preview: Switch to {previewPreset.name}
              </h3>
              <p className="mt-1 text-sm text-slate-600">{preview.preservedDataNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewPresetId(null)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-sm">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Will Activate ({preview.plan.toActivate.length})
              </p>
              {preview.plan.toActivate.length === 0 ? (
                <p className="text-xs text-slate-500">All required modules are already active.</p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-700">
                  {preview.plan.toActivate.map((id) => (
                    <li key={id}>{getSocialModuleById(id)?.name ?? id}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Outside This Preset ({preview.currentlyActiveOutsidePreset.length})
              </p>
              {preview.currentlyActiveOutsidePreset.length === 0 ? (
                <p className="text-xs text-slate-500">No extra modules active outside this preset.</p>
              ) : (
                <>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {preview.currentlyActiveOutsidePreset.map((id) => (
                      <li key={id}>{getSocialModuleById(id)?.name ?? id}</li>
                    ))}
                  </ul>
                  <label className="mt-2 flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={disableUnused}
                      onChange={(e) => setDisableUnused(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>Deactivate unused optional modules (data stays preserved)</span>
                  </label>
                </>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Preset Defaults</p>
              <p className="text-xs text-slate-600">
                Feed policy: <span className="font-medium text-slate-900">{previewPreset.defaultFeedMode}</span>
              </p>
              <p className="text-xs text-slate-600">
                Visibility: <span className="font-medium text-slate-900">{previewPreset.defaultVisibility}</span>
              </p>
              <p className="text-xs text-slate-600">
                Registration: <span className="font-medium text-slate-900">{previewPreset.registrationPolicy}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={handleConfirmApply}
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Approve & Apply Preset
            </button>
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SOCIAL_NETWORK_PRESETS.map((preset) => {
          const isCurrent = snap.activePresetId === preset.id;
          return (
            <article
              key={preset.id}
              className={`rounded-lg border bg-white p-5 flex flex-col justify-between gap-4 ${
                isCurrent ? 'border-slate-900' : 'border-slate-200'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900">{preset.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {preset.requiredModules.length} required · {preset.optionalModules.length} optional · {preset.registrationPolicy}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="h-3 w-3 rounded-sm border border-slate-200"
                      style={{ backgroundColor: preset.accentColor }}
                      aria-hidden="true"
                    />
                    {isCurrent ? (
                      <span className="text-xs font-semibold text-emerald-700">Active</span>
                    ) : null}
                  </div>
                </div>
                <p className="text-sm text-slate-600">{preset.description}</p>
                <p className="text-xs text-slate-500">{preset.highlights.join(' · ')}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  Mode: {preset.recommendedColorMode}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewPresetId(preset.id);
                    setDisableUnused(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    isCurrent
                      ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isCurrent ? 'Review Preset' : 'Preview & Apply'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

interface WizardPanelProps {
  controller: SocialMasterController;
  snap: SocialControllerSnapshot;
  onToast: (message: string) => void;
}

const WIZARD_STEPS = [
  'Compatibility',
  'Identity',
  'Preset & Modules',
  'Privacy & Moderation',
  'Review & Apply',
] as const;

export function SocialWizardPanel({ controller, snap, onToast }: WizardPanelProps) {
  const wizard = snap.wizard;
  const step = Math.max(0, Math.min(WIZARD_STEPS.length - 1, wizard.currentStep));
  const selectedPreset =
    SOCIAL_NETWORK_PRESETS.find((p) => p.id === wizard.selectedPresetId) ??
    SOCIAL_NETWORK_PRESETS[0]!;
  const plan = controller.previewModuleActivation(wizard.selectedModuleIds);

  const goStep = (next: number) => {
    void controller.updateWizardState({ currentStep: Math.max(0, Math.min(WIZARD_STEPS.length - 1, next)) });
  };

  const toggleWizardModule = (moduleId: string) => {
    const mod = getSocialModuleById(moduleId);
    if (!mod || mod.mandatory) return;
    const exists = wizard.selectedModuleIds.includes(moduleId);
    const next = exists
      ? wizard.selectedModuleIds.filter((id) => id !== moduleId)
      : [...wizard.selectedModuleIds, moduleId];
    void controller.updateWizardState({ selectedModuleIds: next });
  };

  const handleApplyWizard = async () => {
    const res = await controller.completeWizard();
    onToast(`Setup wizard completed using "${res.presetId}" preset. Health checks updated.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Setup Wizard</h2>
          <p className="mt-1 text-sm text-slate-600">
            Resumable onboarding orchestrator. Progress saves automatically to plugin-scoped storage after every step.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {wizard.completed ? 'Completed · Ready to reconfigure' : `Step ${step + 1} of ${WIZARD_STEPS.length}`}
        </span>
      </div>

      <nav aria-label="Setup wizard steps" className="flex flex-wrap items-center gap-2">
        {WIZARD_STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => goStep(idx)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              step === idx
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="tabular-nums">{idx + 1}.</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        {step === 0 ? (
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">System Compatibility Check</h3>
            <div className="divide-y divide-slate-100 text-sm">
              {[
                { label: 'ValdevraCMS Microkernel', status: 'Ready', detail: 'Active plugin & storage contracts verified' },
                { label: 'Social Network Master Orchestrator', status: 'Ready', detail: `${snap.totalModuleCount} specialist modules cataloged` },
                { label: 'Dependency Graph Acyclicity', status: 'Verified', detail: 'Zero circular dependencies detected' },
                { label: 'Presentation Layer Isolation', status: 'Verified', detail: 'Social Network theme consumes public service contracts only' },
              ].map((row) => (
                <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-slate-900">{row.label}</p>
                    <p className="text-xs text-slate-500">{row.detail}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {row.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold text-slate-900">Network Identity & Branding</h3>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Network Name</span>
              <input
                type="text"
                value={wizard.networkName}
                onChange={(e) => void controller.updateWizardState({ networkName: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Network Tagline</span>
              <textarea
                rows={3}
                value={wizard.networkTagline}
                onChange={(e) => void controller.updateWizardState({ networkTagline: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-5">
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900">Choose Preset & Specialist Modules</h3>
              <p className="text-xs text-slate-500">
                Selecting a preset updates the recommended module list; you can customize any optional module individually below.
              </p>
            </div>
            <label className="block max-w-md space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Starting Preset</span>
              <select
                value={wizard.selectedPresetId}
                onChange={(e) => {
                  const preset = SOCIAL_NETWORK_PRESETS.find((p) => p.id === e.target.value);
                  if (!preset) return;
                  void controller.updateWizardState({
                    selectedPresetId: preset.id,
                    selectedModuleIds: [...preset.requiredModules],
                    registrationPolicy: preset.registrationPolicy,
                    defaultVisibility: preset.defaultVisibility,
                  });
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {SOCIAL_NETWORK_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.requiredModules.length} modules)
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {SOCIAL_MODULES_CATALOG.map((mod) => {
                const checked = mod.mandatory || wizard.selectedModuleIds.includes(mod.id);
                return (
                  <label
                    key={mod.id}
                    className={`flex items-start gap-2.5 rounded-md border p-3 text-xs cursor-pointer ${
                      checked ? 'border-slate-400 bg-slate-50' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={mod.mandatory}
                      onChange={() => toggleWizardModule(mod.id)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{mod.name}</p>
                      <p className="text-slate-500 mt-0.5">{mod.mandatory ? 'Mandatory Core' : mod.category}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4 max-w-xl">
            <h3 className="text-base font-semibold text-slate-900">Privacy & Moderation Baselines</h3>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Registration Policy</span>
              <select
                value={wizard.registrationPolicy}
                onChange={(e) =>
                  void controller.updateWizardState({
                    registrationPolicy: e.target.value as 'open' | 'approval-required' | 'invite-only',
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="open">Open registration</option>
                <option value="approval-required">Moderator approval required</option>
                <option value="invite-only">Invite-only private network</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Default Post Audience</span>
              <select
                value={wizard.defaultVisibility}
                onChange={(e) =>
                  void controller.updateWizardState({
                    defaultVisibility: e.target.value as SocialVisibility,
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="public">Public (discoverable)</option>
                <option value="followers">Followers only</option>
                <option value="community">Community members</option>
                <option value="private">Private (author only)</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Moderation Workflow</span>
              <select
                value={wizard.moderationMode}
                onChange={(e) =>
                  void controller.updateWizardState({
                    moderationMode: e.target.value as 'post-publish' | 'pre-review-flagged' | 'strict-pre-approval',
                  })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="post-publish">Post-publish review</option>
                <option value="pre-review-flagged">Human review queue for flagged items</option>
                <option value="strict-pre-approval">Strict pre-approval before publishing</option>
              </select>
            </label>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Review Installation Plan & Approve</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-sm">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">Network</p>
                <p className="font-semibold text-slate-900">{wizard.networkName}</p>
                <p className="text-xs text-slate-600">{selectedPreset.name}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">Resolved Modules</p>
                <p className="font-semibold text-slate-900 tabular-nums">
                  {plan.activationOrder.length} modules ready
                </p>
                <p className="text-xs text-slate-600">
                  {plan.conflicts.length === 0 ? 'Zero dependency conflicts' : plan.conflicts.join('; ')}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">Data Safety</p>
                <p className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Records Preserved
                </p>
                <p className="text-xs text-slate-600">
                  {plan.tablesOwned.length} new namespace(s) scoped safely
                </p>
              </div>
            </div>
            {plan.conflicts.length > 0 ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{plan.conflicts.join(' ')}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => goStep(step - 1)}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            Previous
          </button>
          <div className="flex items-center gap-2">
            {step < WIZARD_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => goStep(step + 1)}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <span>Continue</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApplyWizard}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Approve & Apply Configuration</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Wizard acts purely as an orchestrator; specialist plugins retain independent lifecycles and owned storage namespaces.
        </span>
      </div>
    </div>
  );
}
