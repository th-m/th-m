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
    useDay: day !== "?" && day !== "*",
    useWeekday: weekday !== "?" && weekday !== "*",
  };
}

function zonedFormat(timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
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

export function nextScheduledRuns(raw: string, zone: string, from: number, count = 5): { runs: number[]; error?: string } {
  const error = validateSchedule(raw, zone);
  if (error) return { runs: [], error };
  const schedule = parseSchedule(raw);
  const format = zonedFormat(zone || "UTC");
  const runs: number[] = [];
  const minuteMs = 60_000;
  if (schedule.kind === "rate") {
    for (let step = 1; step <= count; step++) runs.push(from + step * schedule.minutes * minuteMs);
    return { runs };
  }

  // Step minute offsets that are valid in the selected zone and cap preview work at a 40-day window.
  const wallTimeMatches = new Set<string>();
  let start = Math.floor(from / minuteMs) + 1;
  const last = start + 40 * 1440;
  const minutes = Array.from(schedule.minute).sort((a, b) => a - b);
  while (start < last && runs.length < count) {
    const instant = start * minuteMs;
    const parts = Object.fromEntries(format.formatToParts(instant).map(part => [part.type, part.value]));
    const minute = Number(parts.minute);
    const increment = minutes.find(value => value > minute);
    const onDay = schedule.day.has(Number(parts.day));
    const onWeekday = schedule.weekday.has(weekdays[parts.weekday.toUpperCase()]);
    const dateMatch = schedule.useDay && schedule.useWeekday ? onDay || onWeekday : onDay && onWeekday;
    if (schedule.minute.has(minute) && dateMatch && schedule.month.has(Number(parts.month))
      && schedule.year.has(Number(parts.year)) && schedule.hour.has(Number(parts.hour))) {
      const key = [parts.year, parts.month, parts.day, parts.hour, parts.minute].join("-");
      if (!wallTimeMatches.has(key)) runs.push(instant);
      wallTimeMatches.add(key);
    }
    start += increment !== undefined ? increment - minute : 60 - minute + minutes[0];
  }
  return { runs };
}
