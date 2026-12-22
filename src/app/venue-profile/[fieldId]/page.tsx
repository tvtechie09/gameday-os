import { notFound } from "next/navigation";
import { getPublishedFieldProfile } from "@/lib/services/onboarding-publication";
export const dynamic="force-dynamic";
export default async function PublicFieldProfile({params}:{params:Promise<{fieldId:string}>}){
 const {fieldId}=await params;
 const field=await getPublishedFieldProfile(fieldId).catch(()=>null);
 if(!field)notFound();
 return <main className="mx-auto max-w-lg px-4 py-10"><p className="text-sm font-bold text-[var(--muted)]">Townstand</p><h1 className="mt-3 text-3xl font-bold">{field.fieldName}</h1><p className="mt-2 capitalize">{field.sport}</p><section className="mt-6 rounded-lg border p-5"><h2 className="text-xl font-bold">{field.venueName}</h2><p className="mt-2">{field.address}</p><p className="mt-3 text-sm">Venue time zone: {field.timezone}</p></section><p className="mt-5 text-sm">Follow posted venue instructions for field access and game information.</p></main>;
}
