"use client";

import { useState } from "react";
import Link from "next/link";
import { parseOnboardingDraft, reviewIssues, onboardingSports, type OnboardingDraft } from "@/lib/venue-onboarding";
import { VENUE_TIMEZONE_OPTIONS } from "@/lib/venue-timezone";
import type { DraftSnapshot } from "@/lib/services/venue-onboarding";
import { saveOnboardingAction } from "./actions";

const control = "min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-base";
const button = "min-h-11 rounded-lg border border-[var(--line)] px-4 py-2 font-semibold disabled:opacity-50";
export function OnboardingForm({ initial }: { initial: DraftSnapshot }) {
  const [draft, setDraft] = useState(initial.draft);
  const [revision, setRevision] = useState(initial.revision);
  const [duplicates, setDuplicates] = useState(initial.duplicates);
  const [step, setStep] = useState(0);
  const [sport, setSport] = useState("baseball");
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const issues = reviewIssues(draft);
  function edit<K extends keyof OnboardingDraft>(key: K, value: OnboardingDraft[K]) {
    setDraft((old) => ({ ...old, [key]: value }));
    setDirty(true);
    setMessage("");
  }
  function addFields(names: string[]) {
    const additions = names.map((name) => name.trim()).filter(Boolean);
    if (!additions.length || draft.fields.length + additions.length > 100 || additions.some((name) => name.length > 120)) {
      setMessage("Add 1–100 field names, each no longer than 120 characters.");
      return;
    }
    edit("fields", [...draft.fields, ...additions.map((name) => ({ id: crypto.randomUUID(), name, sport, mapLabel: "" }))]);
    setBulk("");
  }
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const validated = parseOnboardingDraft(draft);
      const result = await saveOnboardingAction(validated, revision, initial.organizationId);
      if ("snapshot" in result && result.snapshot) {
        setDraft(result.snapshot.draft);
        setRevision(result.snapshot.revision);
        setDuplicates(result.snapshot.duplicates);
        setDirty(false);
        setMessage("Private draft saved.");
      } else setMessage(result.error ?? "Unable to save.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save.");
    } finally { setBusy(false); }
  }
  return (
    <div className="mt-6 grid gap-5">
      <ol aria-label="Onboarding progress" className="grid grid-cols-3 gap-2 text-sm">
        {["Venue", "Fields & map", "Review"].map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined} className={step === index ? "rounded-lg bg-[var(--accent)] p-3 font-bold text-white" : "rounded-lg border p-3"}>{label}</li>)}
      </ol>
      <fieldset disabled={busy} className="grid gap-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-6">
        {step === 0 && <>
          <label className="grid gap-1 font-semibold">Venue name<input className={control} value={draft.name} maxLength={160} onChange={e => edit("name", e.target.value)} /></label>
          <label className="grid gap-1 font-semibold">Address<input className={control} value={draft.address} maxLength={300} onChange={e => edit("address", e.target.value)} /></label>
          <label className="grid gap-1 font-semibold">Timezone<select className={control} value={draft.timezone} onChange={e => edit("timezone", e.target.value)}><option value="">Select timezone</option>{VENUE_TIMEZONE_OPTIONS.map(z => <option value={z.value} key={z.value}>{z.label}</option>)}</select></label>
          <label className="grid gap-1 font-semibold">Description (optional)<textarea className={control} value={draft.description} maxLength={1000} onChange={e => edit("description", e.target.value)} /></label>
        </>}
        {step === 1 && <>
          <label className="grid gap-1 font-semibold">Sport<select className={control} value={sport} onChange={e => setSport(e.target.value)}>{onboardingSports.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
          <label className="grid gap-1 font-semibold">Add field names, one per line<textarea className={control} rows={3} value={bulk} onChange={e => setBulk(e.target.value)} placeholder={"Field 1\nField 2"} /></label>
          <button className={button} type="button" onClick={() => addFields(bulk.split(/\r?\n/))}>Add fields</button>
          {draft.fields.map((f, index) => <div key={f.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
            <label>Field name<input className={control} value={f.name} maxLength={120} onChange={e => edit("fields", draft.fields.map((v, i) => i === index ? { ...v, name: e.target.value } : v))} /></label>
            <label>Sport<select className={control} value={f.sport} onChange={e => edit("fields", draft.fields.map((v, i) => i === index ? { ...v, sport: e.target.value } : v))}>{onboardingSports.map(s => <option key={s}>{s}</option>)}</select></label>
            <label>Map label (optional)<input className={control} value={f.mapLabel} maxLength={80} onChange={e => edit("fields", draft.fields.map((v, i) => i === index ? { ...v, mapLabel: e.target.value } : v))} /></label>
            <button className={button} type="button" onClick={() => edit("fields", draft.fields.filter(v => v.id !== f.id))}>Remove field</button>
          </div>)}
          <label className="grid gap-1 font-semibold">Optional authorized map link<input className={control} type="url" maxLength={2048} value={draft.mapUrl} onChange={e => edit("mapUrl", e.target.value)} /></label>
          <label className="grid gap-1 font-semibold">Map and accessibility notes<textarea className={control} maxLength={2000} value={draft.mapNotes} onChange={e => edit("mapNotes", e.target.value)} placeholder="Entrances, parking, common areas, accessible paths." /></label>
        </>}
        {step === 2 && <>
          <h2 className="text-xl font-bold">{draft.name || "Unnamed venue"}</h2>
          <p>{draft.address || "Address missing"} · {draft.timezone || "Timezone missing"}</p>
          <p className="text-sm">{draft.description}</p>
          <h3 className="font-semibold">{draft.fields.length} playing areas</h3>
          <ul className="grid gap-2">{draft.fields.map(f => <li className="rounded-lg border p-3" key={f.id}>{f.name || "Unnamed field"} · {f.sport}{f.mapLabel ? " · " + f.mapLabel : ""}</li>)}</ul>
          {draft.mapUrl && <p className="break-all text-sm">Map reference: {draft.mapUrl}</p>}
          {draft.mapNotes && <p className="whitespace-pre-wrap text-sm">{draft.mapNotes}</p>}
          {issues.length ? <ul className="list-disc pl-5 text-sm text-amber-800">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul> : <p className="font-semibold">Draft details ready for review.</p>}
          {dirty ? <p className="text-sm">Save the draft to refresh duplicate checks.</p> : duplicates.length > 0 ? <div role="alert" className="rounded-lg border p-3"><p className="font-bold">Possible existing venues — verify before creating:</p><ul>{duplicates.map(v => <li key={v.id}>{v.name}</li>)}</ul></div> : <p className="text-sm">No exact name or address matches in the current organization.</p>}
          <p className="text-sm text-[var(--muted)]">Saving does not publish a venue, change schedules, or activate integrations.</p>
        </>}
      </fieldset>
      {revision > 0 && !dirty && <Link className="min-h-11 rounded-lg border px-4 py-3 font-semibold" href="/admin/venues/onboarding/equipment">Continue to equipment walkthrough</Link>}
      <p aria-live="polite" className="text-sm">{message || (dirty ? "Unsaved changes" : revision ? "Saved draft" : "New draft")}</p>
      <div className="flex flex-wrap gap-2">
        {step > 0 && <button className={button} disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}
        {step < 2 && <button className={button} disabled={busy} onClick={() => setStep(step + 1)}>Continue</button>}
        <button className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 font-bold text-white disabled:opacity-50" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save private draft"}</button>
      </div>
    </div>
  );
}
