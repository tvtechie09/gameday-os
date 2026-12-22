import type { Field } from "../types.ts";
import type { GameRecord } from "../game-engine/game-service.ts";
import type { SessionOfficial } from "../services/officials.ts";
import type { CrossroadsGame, CrossroadsEquipmentEndpoint } from "./crossroads.ts";
import { buildFieldBoard, buildAttentionQueue, summarize, timeLabel } from "../services/command-center-core.ts";

export const jpDemoTimeZone = "America/Chicago";
export const jpDemoNow = Date.parse("2027-04-10T14:00:00Z");
export const jpDemoGameId = "jp-demo-101";
const demoVenueId = "jp-demo-venue";
const timestamp = "2027-04-10T14:00:00Z";

export function jpDemoAvailable(nodeEnv: string | undefined, vercelEnv: string | undefined): boolean {
  return vercelEnv === "preview" || (nodeEnv === "development" && !vercelEnv);
}

function field(id: number): Field {
  return { id: `jp-field-${id}`, organizationId: "jp-demo-org", venueId: demoVenueId,
    zoneId: null, parentFieldId: null, name: `Field ${id}`, sportType: "baseball",
    surfaceCode: String(id), layoutRole: "standalone", mapLabel: null, mapX: null, mapY: null,
    status: "open", qrPath: "", resources: [], updatedAt: timestamp };
}

function game(id: string, fieldNo: number, homeTeam: string, awayTeam: string, startTime: string, endTime: string, sportType: "baseball" | "softball" = "baseball"): GameRecord {
  return { id, organizationId: "jp-demo-org", fieldId: `jp-field-${fieldNo}`, playSurfaceId: null,
    tournamentId: "jp-demo-event", title: `${homeTeam} vs. ${awayTeam}`, sportType, homeTeam, awayTeam,
    startTime, endTime, status: "scheduled", lifecycleStatus: "scheduled", homeScore: 0, awayScore: 0,
    isDemo: true, inning: 1, inningHalf: "top", balls: 0, strikes: 0, outs: 0, gameStatus: "scheduled",
    primaryLinkLabel: null, primaryLinkUrl: null, secondaryLinkLabel: null, secondaryLinkUrl: null,
    externalSource: "fictional_sample", externalSourceId: id, externalSourceUrl: null, notes: "Sample only", updatedAt: timestamp };
}
const fields: Field[] = Array.from({ length: 6 }, (_, i) => field(i + 1));
const games = [
  game(jpDemoGameId, 2, "River Hawks", "Lake Lions", "2027-04-10T14:30:00Z", "2027-04-10T16:00:00Z"),
  game("jp-demo-102", 3, "Oak Stars", "Prairie Cubs", "2027-04-10T15:00:00Z", "2027-04-10T16:30:00Z"),
  game("jp-demo-103", 5, "West Bolts", "Foxes", "2027-04-10T15:30:00Z", "2027-04-10T17:00:00Z", "softball"),
] as const;

const officials: SessionOfficial[] = games.slice(0, 2).map(g => ({
  id: `official-${g.id}`, sessionId: g.id, officialName: "Sample official", officialEmail: null,
  officialPhone: null, role: "umpire", status: "confirmed", confirmToken: "",
}));

export type JpDemoState = {
  sourceField: 2 | 4; publishedField: 2 | 4; previousField: 2 | 4 | null;
  pending: boolean; verified: boolean; revision: number; publishedRevision: number; log: string[];
};
export type JpAction = { type: "receive" } | {type:"verify"; checked:boolean} | {type:"publish"} | {type:"reset"};
export const initialJpDemoState = (): JpDemoState => ({
  sourceField: 2, publishedField: 2, previousField: null, pending: false, verified: false,
  revision: 1, publishedRevision: 1, log: ["Original fictional schedule loaded."],
});

export function jpDemoGames(state: JpDemoState, source = false): GameRecord[] {
  const destination = source ? state.sourceField : state.publishedField;
  return games.map(g => g.id === jpDemoGameId ? {...g, fieldId: `jp-field-${destination}`} : {...g});
}

export function jpDestinationAvailable(state: JpDemoState): boolean {
  const target = jpDemoGames(state, true).find(g => g.id === jpDemoGameId)!;
  const start = Date.parse(target.startTime), end = Date.parse(target.endTime!);
  return fields.some(f => f.id === target.fieldId && f.status === "open") &&
    jpDemoGames(state).every(g => g.id === target.id || g.fieldId !== target.fieldId ||
      Date.parse(g.endTime!) <= start || Date.parse(g.startTime) >= end);
}

export function jpDemoReducer(state: JpDemoState, action: JpAction): JpDemoState {
  switch (action.type) {
    case "receive": {
      if (state.pending) return state;
      const sourceField = state.publishedField === 2 ? 4 : 2;
      return { ...state, sourceField, pending: true, verified: false, revision: state.revision + 1,
        log: [...state.log, `Simulated source revision ${state.revision + 1}: game JP-DEMO-101 goes to Field ${sourceField}.`] };
    }
    case "verify":
      return state.pending && jpDestinationAvailable(state) ? {...state, verified: action.checked} : state;
    case "publish":
      if (!state.pending || !state.verified || !jpDestinationAvailable(state)) return state;
      return {...state, previousField: state.publishedField, publishedField: state.sourceField,
        pending: false, verified: false, publishedRevision: state.revision,
        log: [...state.log,`Demo operator approved revision ${state.revision}; venue views now show Field ${state.sourceField}.`]};
    case "reset": return initialJpDemoState();
  }
}

export function getJpCommandCenter(state: JpDemoState) {
  const publishedGames = jpDemoGames(state);
  const inputs = { fields, games: publishedGames, officials, assets: [], weather: null, now: jpDemoNow };
  return {
    board: buildFieldBoard(fields, publishedGames, officials, jpDemoNow, jpDemoTimeZone),
    summary: summarize(inputs),
    attention: buildAttentionQueue({ ...inputs, workOrders: [], audioProfiles: [], timeZone: jpDemoTimeZone }),
  };
}

export function jpGameCard(game: GameRecord): CrossroadsGame {
  return {
    id: game.id, fieldId: game.fieldId, surfaceId: game.fieldId, surfaceCode: `Field ${game.fieldId.split("-").at(-1)}`,
    title: game.title, startTime: timeLabel(game.startTime, jpDemoTimeZone), homeTeam: game.homeTeam,
    awayTeam: game.awayTeam, homeScore: game.homeScore, awayScore: game.awayScore, inning: "Pre-game",
    status: "scheduled", behindMinutes: 0, readiness: { teamsArrived: false, umpireArrived: false, scorekeeperReady: false, scoreboardReady: false, fieldReady: true }
  };
}

export const jpEquipment: CrossroadsEquipmentEndpoint[] = [
  {id:"jp-display-placeholder",fieldId:"jp-field-4",type:"scoreboard",label:"Illustrative display",providerKey:"future_provider",status:"not_configured"},
  {id:"jp-network-placeholder",fieldId:"jp-field-4",type:"network",label:"Illustrative network",providerKey:"future_provider",status:"not_configured"},
  {id:"jp-audio-placeholder",fieldId:"jp-field-4",type:"speaker",label:"Illustrative announcements",providerKey:"future_provider",status:"not_configured"},
];
