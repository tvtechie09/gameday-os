import Link from "next/link";

const demoSections = [
  { title: "Venue overview", detail: "A complete tournament-day snapshot, field status, announcements, venue map and arrival routes.", href: "/demo/crossroads/today" },
  { title: "Tournament command", detail: "Review games across fields, delayed games, and field readiness.", href: "/venue/crossroads/tournament" },
  { title: "Operations center", detail: "Explore maintenance, incidents, assets and venue operations.", href: "/demo/crossroads/operations" },
  { title: "Staff workspace", detail: "See role-specific task and incident views using fictional staff roles.", href: "/demo/crossroads/staff" },
  { title: "TV and venue displays", detail: "Preview schedule and scoreboards, venue announcements, and sponsor rotation.", href: "/demo/crossroads/tv" },
  { title: "Media engine", detail: "Explore mock venue channels, media routing and score overlays.", href: "/demo/crossroads/media" },
  { title: "Family experience", detail: "Find a game, locate the field, and discover venue services.", href: "/venue/crossroads/family" },
  { title: "Leadership dashboard", detail: "Review a fictional executive-level view of venue operations and assets.", href: "/demo/crossroads/gm" },
] as const;

export default function VenueDemoPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <section className="rounded-2xl bg-[var(--black-soft)] p-6 text-white sm:p-10">
        <p className="text-sm font-black uppercase tracking-[0.16em] text-emerald-200">Townstand Venue · Guided demo</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-black tracking-tight sm:text-5xl">The connected venue operating experience</h1>
        <p className="mt-4 max-w-3xl text-lg leading-8 text-white/80">
          Explore the full venue product through the existing Crossroads demonstration. See the tournament, operations, staff, media and family views from one starting point.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link className="inline-flex min-h-12 items-center rounded-lg bg-white px-5 font-black text-black" href="/demo/crossroads/presentation">Start the guided tour</Link>
          <Link className="inline-flex min-h-12 items-center rounded-lg border border-white/50 px-5 font-black text-white" href="/demo/crossroads/today">Open venue overview</Link>
        </div>
      </section>
      <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold leading-6 text-amber-950" role="note">
        Fictional demonstration data. These existing application views are a preview, not a signed-in live venue. No real schedule, alerts, devices, hardware or integrations are connected.
      </p>
      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Venue demo features">
        {demoSections.map(section => (
          <Link className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm transition hover:border-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" href={section.href} key={section.href}>
            <h2 className="text-xl font-black">{section.title}</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{section.detail}</p>
            <span className="mt-4 inline-block text-sm font-bold text-emerald-700">Open demo view</span>
          </Link>
        ))}
      </section>
      <section className="mt-8 rounded-xl border border-[var(--line)] bg-white p-5">
        <h2 className="text-xl font-black">More sports and actual sign-in</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link className="ui-button ui-button-secondary" href="/demo/manhattan-patriots/gameday">Football concept</Link>
          <Link className="ui-button ui-button-secondary" href="/demo/nlsa/today">Soccer concept</Link>
          <Link className="ui-button ui-button-secondary" href="/login">Authorized operator sign-in</Link>
        </div>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Production staff controls still require the existing authenticated role and venue permissions. The demo never grants access to them.</p>
      </section>
    </main>
  );
}
