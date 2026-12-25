import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import type { ColumnDefinition } from "@dashild/core";

import { formatCell } from "../src/components/format-cell.js";

test("formatCell resolves localized badge labels", () => {
  const column: ColumnDefinition = {
    field: "status",
    format: "badge",
    labels: {
      PAID: { en: "Paid", es: "Pagado" },
      PENDING: "Pending",
    },
  };
  const html = renderToStaticMarkup(
    formatCell("PAID", column, "es") as React.ReactElement,
  );
  assert.match(html, /Pagado/);
  assert.doesNotMatch(html, /Paid/);

  const plain = renderToStaticMarkup(
    formatCell("PENDING", column, "es") as React.ReactElement,
  );
  assert.match(plain, /Pending/);
});

test("formatCell formats currency with formatLocale independently of language", () => {
  const column: ColumnDefinition = {
    field: "price",
    format: "currency",
    currency: "USD",
  };
  const en = renderToStaticMarkup(
    formatCell("1250", column, "en", "UTC", "en-US") as React.ReactElement,
  );
  const fr = renderToStaticMarkup(
    formatCell("1250", column, "en", "UTC", "fr-FR") as React.ReactElement,
  );
  assert.notEqual(en, fr);
});
