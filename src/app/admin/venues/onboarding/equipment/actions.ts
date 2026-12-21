"use server";
import { captureEvidence, readEvidencePhoto, requestRecognition, reviewEvidence, deleteEvidence } from "@/lib/services/onboarding-evidence";
export async function captureAction(form: FormData, org: string) { return captureEvidence(form, org); }
export async function photoAction(id: string, org: string) { return readEvidencePhoto(id, org); }
export async function recognizeAction(id: string, revision: number, org: string, confirmed: boolean) { return requestRecognition(id, revision, org, confirmed); }
export async function reviewAction(id: string, revision: number, input: unknown, org: string) { return reviewEvidence(id, revision, input, org); }
export async function deleteAction(id: string, org: string) { return deleteEvidence(id, org); }
