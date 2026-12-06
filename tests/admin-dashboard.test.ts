import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { SWRConfig } from "swr";
import { DashboardOverview } from "@/components/admin/dashboard-overview";

test("dashboard renders zero-valued platform metrics for an empty database", () => {
  const markup = renderToStaticMarkup(
    createElement(
      SWRConfig,
      { value: { provider: () => new Map() } },
      createElement(DashboardOverview, {
        user: {
          id: "507f1f77bcf86cd799439011",
          firstName: "Platform",
          lastName: "Admin",
          email: "admin@example.test",
          platformRole: "PLATFORM_ADMIN",
        },
        initialSummary: {
          users: { total: 0, active: 0 },
          clinics: { total: 0, active: 0 },
          memberships: { total: 0, active: 0 },
          platformAdministrators: 0,
        },
        formattedDate: "Monday, January 1, 2026",
        dateTime: "2026-01-01",
      }),
    ),
  );

  assert.match(markup, /Registered users/);
  assert.match(markup, /Clinics/);
  assert.match(markup, /Memberships/);
  assert.match(markup, /Platform administrators/);
  assert.ok((markup.match(/>0<\/p>/g) ?? []).length >= 4);
});
