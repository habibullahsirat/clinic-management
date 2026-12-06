"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type Hours = { dayOfWeek: number; startTime: string; endTime: string };
type DayOff = { date: string; reason?: string };

export function AvailabilityEditor({ clinicId, doctorId, initialHours, initialDaysOff }: { clinicId: string; doctorId: string; initialHours: Hours[]; initialDaysOff: DayOff[] }) {
  const [hours, setHours] = useState(initialHours);
  const [daysOff, setDaysOff] = useState(initialDaysOff);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  function toggleDay(dayOfWeek: number, enabled: boolean) {
    setHours((current) => enabled
      ? [...current, { dayOfWeek, startTime: "09:00", endTime: "17:00" }].sort((a, b) => a.dayOfWeek - b.dayOfWeek)
      : current.filter((item) => item.dayOfWeek !== dayOfWeek));
  }
  function updateHours(dayOfWeek: number, key: "startTime" | "endTime", value: string) {
    setHours((current) => current.map((item) => item.dayOfWeek === dayOfWeek ? { ...item, [key]: value } : item));
  }
  async function save() {
    setBusy(true);
    try {
      const response = await fetch(`/api/clinic/${clinicId}/doctors/${doctorId}/availability`, { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ weeklyHours: hours, unavailableDays: daysOff }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to save availability."); return; }
      toast.success("Doctor availability saved."); router.refresh();
    } catch { toast.error("Unable to save availability."); }
    finally { setBusy(false); }
  }
  function addDayOff() {
    if (!date || daysOff.some((item) => item.date === date)) return;
    setDaysOff((current) => [...current, { date, reason: reason.trim() || undefined }].sort((a, b) => a.date.localeCompare(b.date)));
    setDate(""); setReason("");
  }
  return <section className="mt-5 min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <h2 className="font-semibold text-slate-900">Doctor availability</h2><p className="mt-1 text-sm text-slate-500">Weekly hours and date-specific days off use the clinic timezone.</p>
    <div className="mt-4 space-y-2">{weekdays.map((label, dayOfWeek) => {
      const row = hours.find((item) => item.dayOfWeek === dayOfWeek);
      return <div key={label} className="grid min-w-0 grid-cols-1 items-center gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-800"><input type="checkbox" checked={Boolean(row)} onChange={(event) => toggleDay(dayOfWeek, event.target.checked)} aria-label={`${label} working day`} />{label}</label>
        {row ? <><label className="text-xs text-slate-600">Start<input aria-label={`${label} start time`} type="time" step="300" value={row.startTime} onChange={(event) => updateHours(dayOfWeek, "startTime", event.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /></label><label className="text-xs text-slate-600">End<input aria-label={`${label} end time`} type="time" step="300" value={row.endTime} onChange={(event) => updateHours(dayOfWeek, "endTime", event.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm" /></label></> : <p className="text-xs text-slate-500 sm:col-span-2">Not available</p>}
      </div>;
    })}</div>
    <div className="mt-5"><h3 className="text-sm font-semibold text-slate-900">Days off</h3><div className="mt-2 flex min-w-0 flex-col gap-2 sm:flex-row"><label className="sr-only" htmlFor="availability-date">Date off</label><input id="availability-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-slate-300 px-3 text-sm" /><label className="sr-only" htmlFor="availability-reason">Optional note</label><input id="availability-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={120} placeholder="Optional note" className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" /><button type="button" onClick={addDayOff} disabled={!date} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium disabled:opacity-50"><Plus className="size-4" /> Add day off</button></div>
      {daysOff.length ? <ul className="mt-3 divide-y divide-slate-100">{daysOff.map((item) => <li key={item.date} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{item.date}{item.reason ? ` · ${item.reason}` : ""}</span><button type="button" aria-label={`Remove day off ${item.date}`} onClick={() => setDaysOff((current) => current.filter((day) => day.date !== item.date))} className="rounded p-2 text-slate-500 hover:bg-slate-100"><Trash2 className="size-4" /></button></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No dates off configured.</p>}</div>
    <button type="button" onClick={save} disabled={busy} className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50">{busy ? <LoaderCircle className="size-4 animate-spin" /> : null}Save availability</button>
  </section>;
}
