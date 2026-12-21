"use client";
import { useState } from "react";
import Image from "next/image";
import { MAX_PHOTO_BYTES, EQUIPMENT_CATEGORIES, type ReviewedFinding, type EquipmentCategory } from "@/lib/equipment-evidence";
import type { OnboardingField } from "@/lib/venue-onboarding";
import type { Evidence } from "@/lib/services/onboarding-evidence";
import { captureAction, photoAction, recognizeAction, reviewAction, deleteAction } from "./actions";

const control = "min-h-11 w-full rounded border border-[var(--line)] px-3 py-2";
const button = "min-h-11 rounded border border-[var(--line)] px-3 py-2 font-semibold disabled:opacity-50";
type DraftFinding = Omit<ReviewedFinding, "decision"> & { decision: ReviewedFinding["decision"] | "pending" };
const blank = (): DraftFinding => ({ category: "unknown", manufacturer: null, model: null, count: null, visibleLabel: null, confidence: "low", question: null, decision: "pending" });
async function compress(file: File): Promise<Blob> {
  if (file.size > 20_000_000) throw new Error("Photo exceeds 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Unable to prepare photo.");
    for (const size of [1280, 900, 640]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.78));
      if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
    }
    throw new Error("Photo too large. Take a closer image of the equipment.");
  } finally { URL.revokeObjectURL(url); }
}
export function EquipmentForm({ org, fields, initial, ai }: { org: string; fields: OnboardingField[]; initial: Evidence[]; ai: boolean }) {
  const [records, setRecords] = useState(initial);
  const [queue, setQueue] = useState<{ id: string; blob: Blob; field: string }[]>([]);
  const [field, setField] = useState("");
  const [equipmentOnly, setEquipmentOnly] = useState(false);
  const [allowAI, setAllowAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Evidence | null>(null);
  const [photo, setPhoto] = useState("");
  const [review, setReview] = useState<DraftFinding[]>([]);
  const update = (rec: Evidence) => setRecords(old => [rec, ...old.filter(r => r.id !== rec.id)]);
  async function enqueue(files: FileList | null) {
    if (!files || !equipmentOnly) return;
    setBusy(true); setMessage("");
    try {
      const items: { id: string; blob: Blob; field: string }[] = [];
      for (const file of Array.from(files).slice(0, Math.max(0, 30 - queue.length - records.length))) {
        items.push({ id: crypto.randomUUID(), blob: await compress(file), field });
      }
      setQueue(old => [...old, ...items]);
      setMessage(items.length ? "Photos prepared. Upload when connected." : "No additional photo slots.");
    } catch { setMessage("Unable to prepare one or more photos. Try a JPEG or take a new photo."); }
    finally { setBusy(false); }
  }
  async function upload() {
    setBusy(true);
    let count = 0;
    for (const item of queue) {
      try {
        const body = new FormData();
        body.append("photo", item.blob, "equipment.jpg"); body.append("fieldId", item.field); body.append("equipmentOnly", "yes");
        const result = await captureAction(body, org);
        update(result.record);
        setQueue(old => old.filter(q => q.id !== item.id));
        count++;
        if (result.duplicate) setMessage("Repeated photo matched existing evidence.");
      } catch { setMessage("Upload interrupted. Remaining photos are queued for retry; keep this page open."); setBusy(false); return; }
    }
    setMessage(count + " photo(s) processed."); setBusy(false);
  }
  async function open(rec: Evidence) {
    setBusy(true); setPhoto(""); setSelected(rec);
    setReview(rec.review.length ? rec.review : rec.findings.map(f => ({ ...f, decision: "pending" })));
    try { setPhoto(await photoAction(rec.id, org)); } catch { setMessage("Photo unavailable or expired."); }
    finally { setBusy(false); }
  }
  async function analyze() {
    if (!selected) return;
    setBusy(true);
    try { const rec = await recognizeAction(selected.id, selected.revision, org, allowAI); update(rec); setSelected(rec); setReview(rec.findings.map(f => ({ ...f, decision: "pending" }))); setMessage(rec.state === "suggested" ? "Suggestions ready for manual verification." : "Recognition unavailable. Manual entry remains available."); }
    catch { setMessage("Recognition could not run. Refresh if the record has changed."); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!selected || review.some(f => f.decision === "pending")) return;
    setBusy(true);
    try { const rec = await reviewAction(selected.id, selected.revision, review, org); update(rec); setSelected(rec); setMessage("Operator review saved; no asset or integration was activated."); }
    catch { setMessage("Could not save review. Reload and retry."); }
    finally { setBusy(false); }
  }
  async function remove(rec: Evidence) {
    if (!window.confirm("Delete this private evidence photo and its review?")) return;
    setBusy(true);
    try { await deleteAction(rec.id, org); setRecords(old => old.filter(r => r.id !== rec.id)); if (selected?.id === rec.id) { setSelected(null); setPhoto(""); setReview([]); } setMessage("Evidence deleted."); }
    catch { setMessage("Unable to delete evidence."); }
    finally { setBusy(false); }
  }
  function edit(index: number, patch: Partial<DraftFinding>) { setReview(old => old.map((f,i) => i === index ? { ...f, ...patch } : f)); }
  return <div className="mt-6 grid gap-4">
    <fieldset disabled={busy} className="grid gap-3 rounded-xl border p-4">
      <label>Location<select className={control} value={field} onChange={e => setField(e.target.value)}><option value="">Shared / venue area</option>{fields.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <label className="flex gap-2"><input type="checkbox" checked={equipmentOnly} onChange={e => setEquipmentOnly(e.target.checked)} />I have permission to photograph this equipment. No people, children, credentials or private security details are visible.</label>
      <label className="grid gap-1">Take equipment photo<input type="file" accept="image/*" capture="environment" disabled={!equipmentOnly} onChange={e => { void enqueue(e.target.files); e.target.value = ""; }} /></label>
      <label className="grid gap-1">Choose photos<input type="file" accept="image/*" multiple disabled={!equipmentOnly} onChange={e => { void enqueue(e.target.files); e.target.value = ""; }} /></label>
      <p className="text-sm">{queue.length} queued. Keep this page open if offline; retry upload when connected.</p>
      <button className={button} disabled={!queue.length || !equipmentOnly} onClick={upload}>Upload queued photos</button>
      {queue.length > 0 && <button className={button} onClick={() => setQueue([])}>Discard queued photos</button>}
    </fieldset>
    <p aria-live="polite" className="text-sm">{message}</p>
    <h2 className="text-xl font-bold">Private evidence ({records.length}/30)</h2>
    {records.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
      <span>{fields.find(f => f.id === r.fieldId)?.name ?? "Shared / unassigned"} · {r.state.replaceAll("_", " ")} · {r.review.length} reviewed</span>
      <div className="flex gap-2"><button className={button} disabled={busy} onClick={() => open(r)}>Review</button><button className={button} disabled={busy} onClick={() => remove(r)}>Delete</button></div>
    </div>)}
    {selected && <fieldset disabled={busy} className="grid gap-3 rounded-xl border p-4">
      <h2 className="text-lg font-bold">Verify equipment</h2>
      {photo && <Image unoptimized src={photo} width={1280} height={1280} alt="Private equipment evidence" className="max-h-72 w-full object-contain" />}
      {ai ? <><label className="flex gap-2"><input type="checkbox" checked={allowAI} onChange={e => setAllowAI(e.target.checked)} />I authorize sending this equipment-only photo to the configured recognition provider.</label><button className={button} disabled={!allowAI || !photo || !["not_requested", "failed"].includes(selected.state)} onClick={analyze}>Suggest equipment with AI</button></> : <p className="text-sm">AI provider not enabled. Identify equipment manually.</p>}
      <p className="text-sm">Verify every suggestion. A confirmed observation is not proof of operation, ownership or integration eligibility.</p>
      {review.map((r,i) => <div key={i} className="grid gap-2 rounded-lg border p-3">
        <label>Category<select className={control} value={r.category} onChange={e => edit(i,{category:e.target.value as EquipmentCategory})}>{EQUIPMENT_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Manufacturer<input className={control} maxLength={120} value={r.manufacturer ?? ""} onChange={e => edit(i,{manufacturer:e.target.value || null})} /></label>
        <label>Model<input className={control} maxLength={120} value={r.model ?? ""} onChange={e => edit(i,{model:e.target.value || null})} /></label>
        <label>Visible count<input className={control} type="number" min={1} max={100} value={r.count ?? ""} onChange={e => edit(i,{count:e.target.value ? Number(e.target.value):null})} /></label>
        <label>Visible label<input className={control} maxLength={200} value={r.visibleLabel ?? ""} onChange={e => edit(i,{visibleLabel:e.target.value || null})} /></label>
        <p className="text-sm">Suggestion confidence: {r.confidence}{r.question ? " · " + r.question : ""}</p>
        <label>Decision<select className={control} value={r.decision} onChange={e => edit(i,{decision:e.target.value as DraftFinding["decision"]})}><option value="pending">Choose decision</option><option value="confirmed">Confirm</option><option value="rejected">Reject</option></select></label>
      </div>)}
      <button className={button} disabled={review.length >= 12} onClick={() => setReview(old => [...old, blank()])}>Add manual finding</button>
      <button className={button} disabled={review.some(f => f.decision === "pending")} onClick={save}>Save verified review</button>
    </fieldset>}
  </div>;
}
