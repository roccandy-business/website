export type PasskeyMode = "off" | "enrol" | "required";

export function passkeyMode(): PasskeyMode {
  const mode = process.env.ADMIN_PASSKEY_MODE ?? "off";
  if (mode === "off" || mode === "enrol" || mode === "required") return mode;
  throw new Error("Invalid admin passkey configuration");
}
