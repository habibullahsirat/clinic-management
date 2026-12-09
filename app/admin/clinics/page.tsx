import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Search,
} from "lucide-react";
import {
  listClinics,
  clinicPageSize,
  type ClinicListFilters,
} from "@/lib/clinics/data";
import type { ClinicListItem } from "@/types/clinic";
import { requirePlatformAdminPage } from "@/lib/auth/page-authorization";

export const metadata: Metadata = {
  title: "Clinics",
  description: "Manage MediFlow clinics and initial owner invitations.",
};

type SearchParams = Promise<{ q?: string; status?: string; page?: string }>;

function parseFilters(searchParams: Awaited<SearchParams>): ClinicListFilters {
  const pageValue = searchParams.page ?? "1";
  const page = /^\d+$/.test(pageValue)
    ? Math.max(1, Math.min(Number(pageValue), 1_000_000))
    : 1;
  const status =
    searchParams.status === "active" || searchParams.status === "inactive"
      ? searchParams.status
      : "all";
  return { page, status, search: searchParams.q?.trim().slice(0, 100) ?? "" };
}

function OwnerState({
  owner,
  invitation,
}: {
  owner: ClinicListItem["owner"];
  invitation: ClinicListItem["invitation"];
}) {
  if (owner)
    return (
      <div>
        <p className="text-sm font-medium text-slate-800">{owner.name}</p>
        <p className="mt-0.5 text-xs text-slate-500">
          Owner · {owner.status.toLowerCase()}
        </p>
      </div>
    );
  if (invitation)
    return (
      <div>
        <p className="text-sm font-medium text-slate-800">
          Invitation {invitation.status.toLowerCase()}
        </p>
        <p className="mt-0.5 break-all text-xs text-slate-500">
          {invitation.email} · email {invitation.deliveryStatus.toLowerCase()}
        </p>
      </div>
    );
  return <span className="text-sm text-slate-500">No owner assigned</span>;
}

export default async function ClinicsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePlatformAdminPage();
  const filters = parseFilters(await searchParams);
  const result = await listClinics(filters);
  const queryString = new URLSearchParams({
    ...(filters.search ? { q: filters.search } : {}),
    ...(filters.status !== "all" ? { status: filters.status } : {}),
  });
  const pageCount = Math.max(1, result.totalPages);
  const previousUrl = new URLSearchParams(queryString);
  previousUrl.set("page", String(Math.max(1, filters.page - 1)));
  const nextUrl = new URLSearchParams(queryString);
  nextUrl.set("page", String(Math.min(pageCount, filters.page + 1)));

  return (
    <main className="mx-auto w-full max-w-[min(100%,100rem)] min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-teal-800">
            Platform management
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
            Clinics
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Provision clinic workspaces, review their status, and invite their
            initial owner.
          </p>
        </div>
        <Link
          href="/admin/clinics/new"
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <CirclePlus aria-hidden="true" className="size-4" /> Add clinic
        </Link>
      </header>

      <form
        action="/admin/clinics"
        className="mt-7 grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:p-4"
      >
        <label className="relative block min-w-0">
          <span className="sr-only">Search clinics by name or slug</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          />
          <input
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filters.search}
            placeholder="Search name or slug"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
          />
        </label>
        <label className="block">
          <span className="sr-only">Filter by status</span>
          <select
            name="status"
            defaultValue={filters.status}
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <button
          type="submit"
          className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Apply filters
        </button>
      </form>

      <section aria-label="Clinic results" className="mt-5">
        <div className="mb-3 flex items-center justify-between gap-3 text-sm text-slate-500">
          <p>
            {result.total} {result.total === 1 ? "clinic" : "clinics"}
          </p>
          {result.total > 0 ? (
            <p>
              Page {result.page} of {pageCount}
            </p>
          ) : null}
        </div>
        {result.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800">
              <Building2 aria-hidden="true" className="size-6" />
            </span>
            <h3 className="mt-4 font-semibold text-slate-900">
              {filters.search || filters.status !== "all"
                ? "No clinics match these filters"
                : "No clinics yet"}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
              {filters.search || filters.status !== "all"
                ? "Adjust the search or status filter to see other clinics."
                : "Create a clinic workspace and invite its initial owner to get started."}
            </p>
            {!filters.search && filters.status === "all" ? (
              <Link
                href="/admin/clinics/new"
                className="mt-5 inline-flex h-10 items-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900"
              >
                Create first clinic
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:block">
              <div className="grid grid-cols-[minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(12rem,1fr)_7rem_8rem] gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Clinic</span>
                <span>Contact</span>
                <span>Owner</span>
                <span>Status</span>
                <span>Created</span>
              </div>
              {result.items.map((clinic) => (
                <Link
                  key={clinic.id}
                  href={`/admin/clinics/${clinic.id}`}
                  className="grid grid-cols-[minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(12rem,1fr)_7rem_8rem] items-center gap-4 border-b border-slate-100 px-5 py-4 last:border-0 hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-700"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {clinic.name}
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-500">
                      /{clinic.slug}
                    </span>
                  </span>
                  <span className="truncate text-sm text-slate-600">
                    {clinic.email}
                  </span>
                  <OwnerState
                    owner={clinic.owner}
                    invitation={clinic.invitation}
                  />
                  <span
                    className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${clinic.isActive ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200" : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200"}`}
                  >
                    {clinic.isActive ? "Active" : "Inactive"}
                  </span>
                  <time
                    className="text-sm text-slate-600"
                    dateTime={clinic.createdAt}
                  >
                    {clinic.createdAt
                      ? new Date(clinic.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "—"}
                  </time>
                </Link>
              ))}
            </div>
            <div className="space-y-3 xl:hidden">
              {result.items.map((clinic) => (
                <Link
                  key={clinic.id}
                  href={`/admin/clinics/${clinic.id}`}
                  className="block min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-teal-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-semibold text-slate-900">
                        {clinic.name}
                      </span>
                      <span className="mt-1 block break-all text-xs text-slate-500">
                        /{clinic.slug}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${clinic.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
                    >
                      {clinic.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="mt-3 break-all text-sm text-slate-600">
                    {clinic.email}
                  </p>
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <OwnerState
                      owner={clinic.owner}
                      invitation={clinic.invitation}
                    />
                  </div>
                  <time
                    className="mt-3 block text-xs text-slate-500"
                    dateTime={clinic.createdAt}
                  >
                    Created{" "}
                    {clinic.createdAt
                      ? new Date(clinic.createdAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "—"}
                  </time>
                </Link>
              ))}
            </div>
            {result.totalPages > 1 ? (
              <nav
                aria-label="Clinic pages"
                className="mt-5 flex items-center justify-between gap-3"
              >
                <Link
                  aria-disabled={filters.page <= 1}
                  tabIndex={filters.page <= 1 ? -1 : undefined}
                  href={`/admin/clinics?${previousUrl}`}
                  className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 ${filters.page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-slate-50"}`}
                >
                  <ChevronLeft aria-hidden="true" className="size-4" /> Previous
                </Link>
                <span className="text-sm tabular-nums text-slate-500">
                  {Math.min(
                    (filters.page - 1) * clinicPageSize + 1,
                    result.total,
                  )}
                  –{Math.min(filters.page * clinicPageSize, result.total)} of{" "}
                  {result.total}
                </span>
                <Link
                  aria-disabled={filters.page >= result.totalPages}
                  tabIndex={filters.page >= result.totalPages ? -1 : undefined}
                  href={`/admin/clinics?${nextUrl}`}
                  className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 ${filters.page >= result.totalPages ? "pointer-events-none opacity-50" : "hover:bg-slate-50"}`}
                >
                  Next <ChevronRight aria-hidden="true" className="size-4" />
                </Link>
              </nav>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
