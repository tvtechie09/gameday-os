"use client";

import { useReducer, useState } from "react";
import { CrossroadsGameCard, CrossroadsEquipmentGrid, CrossroadsReadinessChecklist } from "@/components/crossroads/crossroads-ui";
import { getJpCommandCenter, initialJpDemoState, jpDemoReducer, jpDemoGames, jpDestinationAvailable, jpGameCard, jpEquipment, jpDemoGameId } from "@/lib/demo/jp-sports";
import { jpSponsorForField, jpSponsorInventoryExamples, jpPackageNames } from "@/lib/demo/jp-sponsors";
import type { ReactNode } from "react";

const views = ["Command Center", "Tournament", "Staff & equipment", "Family", "Coach", "Gate & field", "Venue display", "Sponsorship"] as const;
type View = typeof views[number];
function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border border-[var(--line)] bg-white p-5 min-w-0"><h2 className="text-xl font-black text-[var(--foreground)]">{title}</h2><div className="mt-4">{children}</div></section>;
}
function Metric({ label, value }: { label:string; value:number }) {
  return <div className="rounded-lg border border-[var(--line)] bg-white p-4"><p className="text-sm font-bold text-[var(--muted)]">{label}</p><p className="mt-2 text-3xl font-black">{value}</p></div>;
}

function SponsorPlacement({ fieldId, placement, dark = false, testId }: { fieldId: string; placement: string; dark?: boolean; testId?: string }) {
  const sponsor = jpSponsorForField(fieldId);
  if (!sponsor) return null;
  return <aside data-testid={testId} aria-label="Fictional sponsor placement" className={`mt-3 rounded-lg border px-3 py-3 ${dark ? "border-white/20 bg-white/10 text-white" : "border-emerald-200 bg-emerald-50 text-emerald-950"}`}><p className="text-[10px] font-black uppercase tracking-[.12em]">Sample sponsor · {placement}</p><p className="mt-1 break-words text-sm font-black">{sponsor}</p><p className="mt-1 text-xs opacity-80">Illustrative placement · no real campaign</p></aside>;
}

function SponsorshipConcept() {
  return <div className="mt-5 grid gap-5 lg:grid-cols-2">
    <Card title="Commercial opportunity · venue and family views">
      <p className="text-sm leading-6 text-[var(--muted)]">Offer sponsors relevant, operator-approved visibility across the venue rather than just one screen. All placements here are fictional. Family and schedule information remains primary; no child profiling or ad tracking is used.</p>
      <div className="mt-4 grid gap-3">{jpSponsorInventoryExamples.map(item=><article key={item.label} className="rounded-lg bg-[var(--background)] p-3"><p className="font-black">{item.label}</p><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{item.detail}</p></article>)}</div>
      <p className="mt-4 text-sm font-black">Existing Townstand package concepts</p><ul className="mt-2 flex flex-wrap gap-2">{jpPackageNames.map(name=><li key={name} className="rounded-md border border-[var(--line)] px-2 py-1 text-xs font-bold">{name}</li>)}</ul>
      <p className="mt-3 text-sm text-[var(--muted)]">Pricing, sponsor category policy, exclusivity, approved creative, and independently measured fulfillment would be agreed before sale. No delivery metrics or revenue are claimed.</p>
    </Card>
    <Card title="Plate’D Social · future on-site TV concept">
      <div className="overflow-hidden rounded-lg border-4 border-[var(--black-soft)] bg-[var(--black-soft)] text-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><p className="text-xs font-black uppercase tracking-wider text-emerald-200">Townstand · venue TV concept</p><span className="rounded bg-amber-200 px-2 py-1 text-[10px] font-black text-amber-950">Future · not connected</span></div>
        <div className="mx-3 rounded-lg border border-dashed border-white/40 bg-black/30 p-5 text-center"><p className="text-sm font-black text-emerald-200">Game video placeholder</p><p className="mt-2 text-xl font-black">Championship Field 5</p><p className="mt-1 text-xs text-white/80">Potential MuscoVision feed · no video playing</p></div>
        <div className="px-4 py-3"><p className="text-sm font-bold">Next game · West Bolts vs. Foxes · 10:30 AM</p><SponsorPlacement fieldId="jp-field-5" placement="TV sponsor slot" dark testId="jp-tv-sponsor"/></div>
      </div>
      <p className="mt-4 text-sm leading-6">Bradley 315 has publicly described MuscoVision broadcasting on championship diamonds and video boards on Fields 5 and 6. The exact installed board/controller, extra cameras, sound systems and TV distribution are not verified.</p>
      <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-semibold leading-6 text-amber-950">Proposed only: obtain written commercial/public viewing authorization, applicable youth privacy and advertising permissions, and provider-supported feed access. A consumer access pass is not a public-display license. No re-streaming, overlays, display control or external account access is enabled.</p>
      <p className="mt-3 text-sm text-[var(--muted)]">Future integration: Playbook365 schedule—with authorized read-only access—would supply the game-to-field mapping. Venue staff approve the published schedule; the venue selects permitted TV programming and sponsor inventory. Sponsor-funded licensing could be evaluated without promising savings or revenue.</p>
    </Card>
  </div>;
}

export function JpSportsDemo() {
  const [state, dispatch] = useReducer(jpDemoReducer, undefined, initialJpDemoState);
  const [view, setView] = useState<View>("Command Center");
  const data = getJpCommandCenter(state);
  const liveGames = jpDemoGames(state);
  const sourceGames = jpDemoGames(state, true);
  const featured = jpGameCard(liveGames.find(g=>g.id===jpDemoGameId)!);
  const moved = state.previousField !== null;
  const featuredText = `Field ${state.publishedField} · 9:30 AM`;
  const publishStatus = state.pending ? "Awaiting operator approval" : state.publishedRevision > 1 ? "Published in this browser" : "Original schedule";
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="rounded-xl bg-[var(--black-soft)] p-6 text-white sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-black uppercase tracking-[.16em] text-emerald-200">Townstand Venue · JP Sports private preview</p>
          <span className="rounded-md border border-white/30 px-3 py-1 text-xs font-bold">Bradley 315 · illustrative</span>
        </div>
        <h1 className="mt-4 max-w-4xl text-3xl font-black tracking-tight sm:text-5xl">A connected tournament-day operating experience</h1>
        <p className="mt-3 max-w-3xl text-base leading-7 text-white/80">Experience the actual Townstand Venue application using fictional baseball and softball games, one schedule revision and the same command center calculations used in the operator workspace.</p>
        <p className="mt-4 rounded-lg border border-white/20 bg-white/10 p-3 text-sm font-semibold leading-6">Private synthetic demo. Playbook365 remains the official scheduling system. Future integration only; no live schedule connection, equipment control, customer data, alerts or external messages. All changes are local to this demo session.</p>
      </header>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-white p-3">
        <span className="font-bold" aria-live="polite">Venue revision {state.publishedRevision} · {publishStatus}</span>
        <button type="button" className="ui-button ui-button-secondary min-h-11" onClick={()=>{dispatch({type:"reset"});setView("Command Center");}}>Reset demo</button>
      </div>
      <section className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Actual command center metrics">
        <Metric label="Sample games" value={data.summary.gamesScheduled}/><Metric label="Fields shown" value={data.board.length}/><Metric label="Unconfirmed officials" value={data.summary.officialsUnconfirmed}/><Metric label="Pending revision" value={state.pending ? 1 : 0}/>
      </section>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Demo role and product views">
        {views.map(v=><button key={v} type="button" aria-pressed={view===v} onClick={()=>setView(v)} className={`min-h-11 rounded-lg px-4 py-2 text-sm font-black ${view===v ? "bg-[var(--black-soft)] text-white" : "border border-[var(--line)] bg-white"}`}>{v}</button>)}
      </nav>
      {view==="Command Center" && <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Card title="Schedule source · simulated revision">
          <p className="mb-3 text-sm text-[var(--muted)]">Future read-only Playbook365 connection. No API or import has been authorized. The future sponsorship view uses only the approved venue assignment, not an unpublished source revision.</p>
          <div className="grid gap-2">{sourceGames.map(g=><div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--background)] p-3" key={g.id}><div><p className="font-black">{g.title}</p><p className="text-xs text-[var(--muted)]">{g.sportType} · {g.id.toUpperCase()}</p></div><strong>Field {g.fieldId.split("-").at(-1)}</strong></div>)}</div>
          <button type="button" className="ui-button ui-button-primary mt-4 min-h-11" disabled={state.pending} onClick={()=>dispatch({type:"receive"})}>{state.publishedField===2?"Simulate field change to Field 4":"Simulate correction to Field 2"}</button>
        </Card>
        <Card title="Venue review & approval">
          <div className="grid grid-cols-2 gap-3"><div className="rounded-lg bg-[var(--background)] p-3"><p className="text-xs font-bold uppercase text-[var(--muted)]">Published field</p><p className="text-2xl font-black">Field {state.publishedField}</p></div><div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs font-bold uppercase text-emerald-800">Source revision {state.revision}</p><p className="text-2xl font-black">Field {state.sourceField}</p></div></div>
          <p className="mt-4 text-sm font-semibold">9:30 AM start time remains unchanged. {state.pending?"Venue views retain the previous published assignment until approval.":"No pending source changes."}</p>
          <label className="mt-4 flex items-start gap-3 text-sm font-bold"><input type="checkbox" className="mt-1 size-5 accent-emerald-700" checked={state.verified} disabled={!state.pending||!jpDestinationAvailable(state)} onChange={e=>dispatch({type:"verify",checked:e.target.checked})}/>Confirm sample destination availability and official organizer approval</label>
          <button type="button" className="ui-button ui-button-primary mt-4 min-h-11" disabled={!state.pending || !state.verified} onClick={()=>dispatch({type:"publish"})}>Approve and publish to demo views</button>
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-950">SportsKey rental availability would be checked with venue staff in a real pilot. This demo uses only a fictional schedule.</p>
        </Card>
      </div>}
      {(view==="Command Center"||view==="Tournament") && <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card title="Venue field board · actual command center logic"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{data.board.map(f=><article className={`rounded-lg p-3 ${f.nextGame?.id===jpDemoGameId?"border-2 border-emerald-600 bg-emerald-50":"border border-[var(--line)] bg-[var(--background)]"}`} key={f.fieldId}><p className="font-black">{f.fieldName}</p><p className="mt-2 text-xs leading-5">{f.nextGame?f.nextGame.label:"No sample game"}</p>{f.nextGame&&<p className="mt-1 text-xs font-bold">{f.nextGame.startLabel}</p>}</article>)}</div></Card>
        <Card title="Operator attention queue"><div className="grid gap-3">{data.attention.map(i=><article key={i.id} className="rounded-lg bg-[var(--background)] p-3"><p className="text-xs font-bold uppercase text-[var(--muted)]">{i.tier} · {i.fieldName}</p><p className="mt-1 font-black">{i.title}</p><p className="mt-1 text-sm text-[var(--muted)]">{i.why}</p><p className="mt-2 text-sm font-bold">{i.action}</p></article>)}{!data.attention.length&&<p>No sample items require attention.</p>}</div></Card>
      </div>}
      {view==="Tournament"&&<section className="mt-5 grid gap-4 md:grid-cols-3" aria-label="Published game cards">{liveGames.map(g=><article className="min-w-0" key={g.id}><CrossroadsGameCard game={jpGameCard(g)}/><SponsorPlacement fieldId={g.fieldId} placement="Schedule sponsor"/></article>)}</section>}
      {view==="Staff & equipment"&&<div className="mt-5 grid gap-5 lg:grid-cols-2"><Card title="Field readiness checklist"><CrossroadsReadinessChecklist game={featured}/><p className="mt-4 text-sm text-[var(--muted)]">Readiness is illustrated, not verified with real personnel or devices.</p></Card><Card title="Equipment and integration inventory"><CrossroadsEquipmentGrid equipment={jpEquipment}/><p className="mt-4 text-sm text-[var(--muted)]">No gear is enrolled or connected. Actual hardware and signage inventory requires venue authorization.</p></Card></div>}
      {(view==="Family"||view==="Coach"||view==="Gate & field")&&<div className="mt-5 grid gap-5 lg:grid-cols-2"><Card title={view==="Family"?"Where are we playing?":view==="Coach"?"Next game briefing":"Arrival and former-field instructions"}><div className="rounded-lg bg-emerald-50 p-5"><p className="text-sm font-black text-emerald-900">{moved?"Updated venue assignment":"Current venue assignment"}</p><p data-testid="jp-published-assignment" className="mt-1 text-3xl font-black">{featuredText}</p></div><div className="mt-4"><CrossroadsGameCard game={featured}/></div><SponsorPlacement fieldId={featured.fieldId} placement={view==="Gate & field"?"Field sign sponsor":"Schedule sponsor"} testId="jp-published-sponsor"/>{view==="Gate & field"&&moved&&<p className="mt-4 rounded-lg bg-amber-50 p-4 font-black text-amber-950">Field {state.previousField} sign: Game moved. Direct visitors to Field {state.publishedField}.</p>}{view==="Coach"&&<p className="mt-4 text-sm font-bold">Meet at Field {state.publishedField}. Warm-up and start time are unchanged.</p>}</Card><Card title="Illustrative field layout"><div className="grid grid-cols-3 gap-3">{data.board.map(f=><div className={`rounded-lg p-3 text-center font-black ${f.nextGame?.id===jpDemoGameId?"bg-emerald-700 text-white":moved&&f.fieldId===`jp-field-${state.previousField}`?"bg-amber-100 text-amber-950":"bg-[var(--background)]"}`} key={f.fieldId}>{f.fieldName}{f.nextGame?.id===jpDemoGameId&&<p className="text-xs">Game here</p>}{moved&&f.fieldId===`jp-field-${state.previousField}`&&<p className="text-xs">Moved</p>}</div>)}</div><p className="mt-4 text-sm text-[var(--muted)]">Illustrative six-field layout, not a map of Bradley 315. No facility directions or real notifications are issued.</p><p className="mt-3 text-xs font-black uppercase tracking-wider text-[var(--muted)]">Sample field sponsorship inventory</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{data.board.map(f=><div key={f.fieldId} className="min-w-0 rounded-lg border border-[var(--line)] p-3"><p className="text-sm font-bold">{f.fieldName}</p><SponsorPlacement fieldId={f.fieldId} placement="Field sponsor"/></div>)}</div></Card></div>}
      {view==="Venue display"&&<section className="mt-5 rounded-xl bg-[var(--black-soft)] p-5 text-white sm:p-8"><p className="text-xs font-bold uppercase tracking-[.17em] text-emerald-200">Townstand · example venue board</p><h2 className="mt-2 text-3xl font-black">Next games</h2><div className="mt-4 grid gap-3">{liveGames.map(g=><div className="grid gap-2 border-t border-white/20 py-4" key={g.id}><div className="flex flex-wrap items-center justify-between gap-4"><div className="min-w-0"><p className="text-xl font-black">{g.title}</p><p className="text-sm text-white/70">{jpGameCard(g).startTime} · {g.sportType}</p></div><strong className="text-2xl text-emerald-200">Field {g.fieldId.split("-").at(-1)}</strong></div><SponsorPlacement fieldId={g.fieldId} placement="Venue board sponsor" dark/></div>)}</div><p className="mt-3 text-sm text-white/70">Revision {state.publishedRevision} · preview only, no actual display connected</p></section>}
      {view==="Sponsorship"&&<SponsorshipConcept/>}
      <div className="mt-5"><Card title="Demo audit trail"><ol className="grid gap-2">{state.log.map((entry,i)=><li className="rounded-md bg-[var(--background)] px-3 py-2 text-sm" key={i}>{entry}</li>)}</ol></Card></div>
      <p className="mt-5 text-sm font-bold text-[var(--muted)]">Townstand supports existing tournament workflows. Future Playbook365 and SportsKey integration discussions require authorized access; the official schedule remains separate.</p>
    </main>
  );
}
