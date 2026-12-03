type Schedule =
  | { kind: "rate"; minutes: number }
  | { kind: "cron"; minute: Set<number>; hour: Set<number>; day: Set<number>; month: Set<number>; weekday: Set<number>; year: Set<number>; useDay: boolean; useWeekday: boolean };

const weekdays: Record<string, number> = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
const months: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };

function field(part: string, limits: readonly [number, number], aliases: Record<string, number> = {},
  normalize = (value: number) => value): Set<number> {
  const [low, high] = limits;
  const values = new Set<number>();
  for (const clause of part.split(",")) {
    const [range, stepRaw, extra] = clause.toUpperCase().split("/");
    const step = stepRaw === undefined ? 1 : Number(stepRaw);
    if (extra !== undefined || !Number.isInteger(step) || step < 1) throw new Error("Invalid cron interval.");
    const [first, last, rest] = range.split("-");
    const number = (value: string): number => Object.hasOwn(aliases, value) ? aliases[value] : /^\d+$/.test(value) ? Number(value) : NaN;
    const start = first === "*" || first === "?" ? low : number(first);
    const end = last !== undefined ? number(last) : first === "*" || first === "?" || stepRaw !== undefined ? high : start;
    if (rest !== undefined || start < low || end > high || !Number.isInteger(start) || !Number.isInteger(end) || start > end) {
      throw new Error(`Invalid cron field ${part}.`);
    }
    for (let value = start; value <= end; value += step) values.add(normalize(value));
  }
  return values;
}

function parseSchedule(raw: string): Schedule {
  const rate = /^rate\((\d+) (minute|hour|day)(s?)\)$/i.exec(raw.trim());
  if (rate) {
    const value = Number(rate[1]);
    if (!Number.isSafeInteger(value) || value < 1 || Boolean(rate[3]) === (value === 1)) {
      throw new Error("Use rate(1 minute) or a plural unit for larger rates.");
    }
    const unit = rate[2].toLowerCase();
    const minutes = value * (unit === "day" ? 1440 : unit === "hour" ? 60 : 1);
    if (minutes > 525_600) throw new Error("Use a rate interval of at most one year.");
    return { kind: "rate", minutes };
  }

  const aws = /^cron\(([^()]+)\)$/i.exec(raw.trim());
  const parts = (aws?.[1] ?? raw).trim().split(/\s+/);
  if (parts.length !== (aws ? 6 : 5)) {
    throw new Error("Enter a 5-field cron, cron(minute hour day month weekday year), or rate(5 minutes).");
  }
  const [minute, hour, day, month, weekday, year = "*"] = parts;
  if (aws && (day === "?") === (weekday === "?")) {
    throw new Error("Choose ? for either the day of month or the weekday in cron(...).");
  }
  if (!aws && parts.some(part => part.includes("?"))) throw new Error("Use ? only in an AWS cron day field.");
  if (parts.some((part, index) => part.includes("?") && !([2, 4].includes(index) && part === "?"))) {
    throw new Error("Use ? as a complete day or weekday field.");
  }
  const awsWeekdays = Object.fromEntries(Object.entries(weekdays).map(([day, offset]) => [day, offset + 1]));
  return {
    kind: "cron",
    minute: field(minute, [0, 59]),
    hour: field(hour, [0, 23]),
    day: field(day, [1, 31]),
    month: field(month, [1, 12], months),
    weekday: aws ? field(weekday, [1, 7], awsWeekdays, n => n - 1) : field(weekday, [0, 7], weekdays, n => n % 7),
    year: field(year, [1970, 2199]),
    useDay: day !== "?" && !day.startsWith("*"),
    useWeekday: weekday !== "?" && !weekday.startsWith("*"),
  };
}

function zonedFormat(timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function validateSchedule(raw: string, zone: string): string | undefined {
  try {
    zonedFormat(zone || "UTC");
    parseSchedule(raw);
  } catch (error) {
    return error instanceof RangeError ? "Choose a valid IANA time zone, such as America/Los_Angeles."
      : error instanceof Error ? error.message : "Enter a supported schedule.";
  }
}

const minuteMs = 60_000;

function civilTime(format: Intl.DateTimeFormat, minute: number): number {
  const parts = Object.fromEntries(format.formatToParts(minute * minuteMs).map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

export function nextScheduledRuns(raw: string, zone: string, from: number, count = 5): { runs: number[]; error?: string } {
  const error = validateSchedule(raw, zone);
  if (error) return { runs: [], error };
  const schedule = parseSchedule(raw);
  const format = zonedFormat(zone || "UTC");
  const runs: number[] = [];
  if (schedule.kind === "rate") {
    for (let step = 1; step <= count; step++) runs.push(from + step * schedule.minutes * minuteMs);
    return { runs };
  }

  const nextMinute = Math.floor(from / minuteMs) + 1;
  const lastMinute = nextMinute + 40 * 1440;
  // Start early enough to recognize a repeated local time whose first occurrence already passed.
  const firstHour = Math.floor((nextMinute - 24 * 60) / 60) * 60;
  const seen = new Set<number>();
  let wallAtHour = civilTime(format, firstHour);
  for (let hour = firstHour; hour < lastMinute && runs.length < count; hour += 60) {
    const wallAtNextHour = civilTime(format, hour + 60);
    const inTransition = wallAtNextHour - wallAtHour !== 60 * minuteMs;
    for (let elapsed = 0; elapsed < 60 && hour + elapsed < lastMinute && runs.length < count; elapsed++) {
      const minute = hour + elapsed;
      const wall = inTransition ? civilTime(format, minute) : wallAtHour + elapsed * minuteMs;
      const civil = new Date(wall);
      if (!schedule.minute.has(civil.getUTCMinutes()) || !schedule.hour.has(civil.getUTCHours())
        || !schedule.month.has(civil.getUTCMonth() + 1) || !schedule.year.has(civil.getUTCFullYear())) continue;
      const onDay = schedule.day.has(civil.getUTCDate());
      const onWeekday = schedule.weekday.has(civil.getUTCDay());
      const dateMatch = schedule.useDay && schedule.useWeekday ? onDay || onWeekday : onDay && onWeekday;
      if (!dateMatch || seen.has(wall)) continue;
      seen.add(wall);
      if (minute >= nextMinute) runs.push(minute * minuteMs);
    }
    wallAtHour = wallAtNextHour;
  }
  return { runs };
}
