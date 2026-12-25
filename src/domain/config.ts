export const product = process.env.NEXT_PUBLIC_PRODUCT_NAME || "Gate Register";
export const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com";
export const origin = (process.env.NEXT_PUBLIC_SITE_ORIGIN || "http://localhost:3000").replace(
  /\/$/,
  "",
);
export const gateUrl = (code: string) => origin + "/g/" + encodeURIComponent(code);
export const signText = "Scan when safely parked. Wait for the guard before entering.";

export function returnPath(path: unknown) {
  return typeof path === "string" &&
    /^\/(app(\/(history|vendors|settings))?|setup|join\/[a-f0-9]{64})$/.test(path)
    ? path
    : "/app";
}
