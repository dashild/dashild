import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { ThemeScript } from "../src/theme-script.js";

test("ThemeScript cannot break out of its inline script element", () => {
  const html = renderToStaticMarkup(
    <ThemeScript
      defaultMode="system"
      cookieName={'x</script><script>alert("xss")</script>'}
    />,
  );

  assert.equal(html.match(/<\/script>/g)?.length, 1);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /\\u003c\/script\\u003e/);
});

test("ThemeScript still serializes normal theme options", () => {
  const html = renderToStaticMarkup(
    <ThemeScript defaultMode="light" cookieName="dashild_theme" />,
  );
  assert.match(html, /var d="light"/);
  assert.match(html, /var n="dashild_theme"/);
});
