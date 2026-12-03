import type { NodeSettings } from "../../node-editor-data.ts";

export function isSecretArn(value: unknown): value is string {
  return typeof value === "string" &&
    /^arn:aws(?:-cn|-us-gov)?:secretsmanager:[a-z0-9-]+:\d{12}:secret:[A-Za-z0-9/_+=.@-]{1,512}$/.test(value);
}

export function secretReference(settings: NodeSettings): "invalid" | "missing" | { arn: string } {
  if (settings.mode !== "existing" || !settings.providerRef) return "missing";
  return isSecretArn(settings.providerRef) ? { arn: settings.providerRef } : "invalid";
}

export function secretReferenceInput(value: string): string {
  const reference = value.trim();
  return isSecretArn(reference) ? reference : "";
}

export type SettingValue = string | number | boolean;
export type EnvironmentOverride = { environment: string; value: SettingValue };

export function savedOverrides(settings: NodeSettings): EnvironmentOverride[] {
  const { overrides } = settings;
  if (!Array.isArray(overrides)) return [];
  return overrides.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    if (typeof item.environment !== "string") return [];
    const value = item.value;
    return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
      ? [{ environment: item.environment, value }] : [];
  });
}

export function projectSettingDesign(settings: NodeSettings, environment?: string) {
  const overrides = savedOverrides(settings);
  const active = overrides.find((entry) => entry.environment === environment);
  return {
    overrides,
    defaultValue: settings.value,
    environmentValue: active ? active.value : settings.value,
    environmentOverride: Boolean(active),
  };
}
