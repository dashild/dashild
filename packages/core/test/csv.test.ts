import assert from "node:assert/strict";
import { test } from "node:test";

import { parseCsv, toCsv } from "../src/csv.js";

test("toCsv quotes commas, quotes and newlines", () => {
  const csv = toCsv(
    ["name", "notes"],
    [
      ["Acme", "Line one\nLine two"],
      ['He said "hi"', "a,b"],
    ],
  );

  assert.equal(
    csv,
    'name,notes\nAcme,"Line one\nLine two"\n"He said ""hi""","a,b"\n',
  );
});

test("parseCsv reads quoted cells and CRLF", () => {
  const rows = parseCsv(
    '\uFEFFname,notes\r\nAcme,"Line one\nLine two"\r\n"He said ""hi""","a,b"\r\n',
  );

  assert.deepEqual(rows, [
    ["name", "notes"],
    ["Acme", "Line one\nLine two"],
    ['He said "hi"', "a,b"],
  ]);
});

test("parseCsv skips empty lines and handles trailing newlines", () => {
  assert.deepEqual(parseCsv("a,b\n1,2\n\n3,4\n"), [
    ["a", "b"],
    ["1", "2"],
    ["3", "4"],
  ]);
});

test("toCsv neutralizes spreadsheet formulas but keeps signed numbers", () => {
  const csv = toCsv(
    ["name", "value"],
    [
      ["Equals", "=1+1"],
      ["At", "@SUM(A1:A2)"],
      ["Tab", "\t=cmd"],
      ["Minus formula", "-1+1"],
      ["Plus formula", "+1+1"],
      ["Negative number", "-5"],
      ["Positive number", "+5"],
      ["Quoted formula", '=HYPERLINK("http://attacker.test","open")'],
    ],
  );

  assert.equal(
    csv,
    'name,value\n' +
      "Equals,'=1+1\n" +
      "At,'@SUM(A1:A2)\n" +
      "Tab,'\t=cmd\n" +
      "Minus formula,'-1+1\n" +
      "Plus formula,'+1+1\n" +
      "Negative number,-5\n" +
      "Positive number,+5\n" +
      'Quoted formula,"\'=HYPERLINK(""http://attacker.test"",""open"")"\n',
  );
});
