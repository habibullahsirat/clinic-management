import "server-only";

export class AppointmentInputError extends Error {
  constructor(message: string) { super(message); this.name = "AppointmentInputError"; }
}

const localDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const localTimePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

function localParts(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function timezoneOffsetMinutes(instant: Date, timezone: string): number {
  const local = localParts(instant, timezone);
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!match) throw new AppointmentInputError("The clinic timezone could not be resolved.");
  const representedUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
  return (representedUtc - Math.floor(instant.getTime() / 60_000) * 60_000) / 60_000;
}

export function validateLocalDate(value: unknown): string {
  if (typeof value !== "string") throw new AppointmentInputError("Enter a valid appointment date.");
  const match = localDatePattern.exec(value);
  if (!match) throw new AppointmentInputError("Enter a valid appointment date.");
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 2000 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AppointmentInputError("Enter a valid appointment date.");
  }
  return value;
}

export function validateLocalTime(value: unknown): string {
  if (typeof value !== "string" || !localTimePattern.test(value)) throw new AppointmentInputError("Enter a valid appointment time.");
  const minutes = Number(value.slice(3));
  if (minutes % 5 !== 0) throw new AppointmentInputError("Appointments must start and end on five-minute boundaries.");
  return value;
}

export function resolveClinicLocalTime(date: string, time: string, timezone: string): Date {
  validateLocalDate(date);
  validateLocalTime(time);
  try { new Intl.DateTimeFormat("en-US", { timeZone: timezone }); }
  catch { throw new AppointmentInputError("The clinic timezone is invalid."); }

  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const target = `${date}T${time}`;
  const localAsUtc = Date.UTC(year!, month! - 1, day!, hour!, minute!);
  const offsets = new Set<number>();
  for (let sample = localAsUtc - 14 * 60 * 60_000; sample <= localAsUtc + 14 * 60 * 60_000; sample += 30 * 60_000) {
    offsets.add(timezoneOffsetMinutes(new Date(sample), timezone));
  }
  const candidates = [...offsets]
    .map((offset) => new Date(localAsUtc - offset * 60_000))
    .filter((instant) => localParts(instant, timezone) === target);
  if (candidates.length === 0) throw new AppointmentInputError("That local time does not exist because of a daylight-saving clock change. Choose another time.");
  if (candidates.length > 1) throw new AppointmentInputError("That local time occurs twice because of a daylight-saving clock change. Choose another time.");
  return candidates[0]!;
}

export function formatClinicDateTime(instant: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(instant);
}

export function clinicLocalDate(instant: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addLocalDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year!, month! - 1, day! + days));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}
