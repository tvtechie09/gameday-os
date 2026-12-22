// This branch is a single-audience external demo preview, not a general
// operator sandbox. Keep protected Vercel Authentication on in addition to
// the path boundary. No secrets, identity grants or database changes.
export const jpReviewRef = "review/jp-sports-native-demo";

export function isJpIsolatedPreview(vercelEnv: string | undefined, gitRef: string | undefined, vercel: string | undefined): boolean {
  return vercelEnv === "preview" && (gitRef === jpReviewRef || (vercel === "1" && !gitRef));
}

export function jpDemoAvailable(nodeEnv: string | undefined, vercelEnv: string | undefined, gitRef?: string, vercel?: string): boolean {
  if (vercelEnv === "production") return false;
  if (isJpIsolatedPreview(vercelEnv, gitRef, vercel)) return true;
  // Local CI can test the production-mode artifact without connecting a
  // hosted project. This does not provide an exception on Vercel.
  if (vercelEnv === "preview" && !gitRef && vercel !== "1") return true;
  return nodeEnv === "development" && !vercelEnv && vercel !== "1";
}

export function jpPreviewPathAllowed(path: string): boolean {
  return path === "/demo/jp-sports" || path === "/demo/jp-sports/" || path.startsWith("/_next/static/");
}
