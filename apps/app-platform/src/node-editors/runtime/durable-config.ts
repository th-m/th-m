export const durableExecutionLimit = 31_622_400;
export const durableRetentionLimit = 90;
export const defaultDurableRetention = 14;

export type DurableConfig = {
  ExecutionTimeout: number;
  RetentionPeriodInDays?: number;
  KMSKeyArn?: string;
};

const kmsKeyArn = /^arn:aws(?:-[a-z0-9-]+)?:kms:[a-z0-9-]+:\d{12}:key\/(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|mrk-[0-9a-f]{32})$/i;
const keys = ["ExecutionTimeout", "RetentionPeriodInDays", "KMSKeyArn"];

export function durablePropertyError(key: string, value: unknown): string | undefined {
  if (key === "KMSKeyArn") {
    return typeof value !== "string" || !kmsKeyArn.test(value)
      ? "Enter a customer managed KMS key ARN for durable execution data." : undefined;
  }
  if (key !== "ExecutionTimeout" && key !== "RetentionPeriodInDays") return `Unsupported DurableConfig property ${key}.`;
  const limit = key === "ExecutionTimeout" ? durableExecutionLimit : durableRetentionLimit;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > limit) {
    return key === "ExecutionTimeout"
      ? `Enter a durable execution timeout from 1 to ${limit.toLocaleString("en-US")} seconds.`
      : `Enter a history retention period from 1 to ${limit} days.`;
  }
}

export function validateDurableConfig(raw: unknown): string | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "Configure the Lambda durable execution timeout.";
  if (!Object.hasOwn(raw, "ExecutionTimeout")) return "Configure the Lambda durable execution timeout.";
  for (const [key, value] of Object.entries(raw)) {
    const issue = durablePropertyError(key, value);
    if (issue) return issue;
  }
}

export function durableSettings(raw: unknown): DurableConfig | undefined {
  if (validateDurableConfig(raw)) return;
  const value = raw as DurableConfig;
  return {
    ExecutionTimeout: value.ExecutionTimeout,
    ...(value.RetentionPeriodInDays !== undefined && { RetentionPeriodInDays: value.RetentionPeriodInDays }),
    ...(value.KMSKeyArn !== undefined && { KMSKeyArn: value.KMSKeyArn }),
  };
}

export function isDurableConfigProperty(key: string): key is keyof DurableConfig {
  return keys.includes(key);
}
