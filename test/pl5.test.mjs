import test from "node:test";
import assert from "node:assert/strict";
import { isValidISODate, parseUpstream, toCsv, selectRows } from "../lib/pl5.mjs";

test("accepts valid Gregorian dates, including leap days", () => {
  assert.equal(isValidISODate("2024-02-29"), true);
  assert.equal(isValidISODate("2000-02-29"), true);
  assert.equal(isValidISODate("2026-12-02"), true);
});

test("rejects impossible dates and invalid month/day ranges", () => {
  for (const value of [
    "2026-02-29",
    "2026-02-30",
    "2026-02-31",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "2026-04-00",
    "26-04-01",
    "2026/04/01",
  ]) assert.equal(isValidISODate(value), false, value);
});

test("parser counts impossible calendar dates as bad rows", () => {
  const parsed = parseUpstream([
    "2026001 2026-02-28 1 2 3 4 5",
    "2026002 2026-02-31 1 2 3 4 5",
  ].join("\n"));
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.bad, 1);
  assert.deepEqual(parsed.rows[0], {
    period: "2026001",
    date: "2026-02-28",
    winningNumber: "12345",
  });
});

test("parser retains duplicate-period and out-of-order diagnostics", () => {
  const parsed = parseUpstream([
    "2026002 2026-01-02 1 2 3 4 5",
    "2026002 2026-01-03 1 2 3 4 5",
    "2026001 2026-01-01 5 4 3 2 1",
  ].join("\n"));
  assert.equal(parsed.dupes, 1);
  assert.equal(parsed.outOfOrder, 1);
});

test("CSV serialization and row selection remain deterministic", () => {
  const rows = [
    { period: "2026001", date: "2026-01-01", winningNumber: "01234" },
    { period: "2026002", date: "2026-01-02", winningNumber: "56789" },
  ];
  assert.equal(
    toCsv(rows),
    "period,date,winningNumber\r\n2026001,2026-01-01,01234\r\n2026002,2026-01-02,56789\r\n",
  );
  assert.deepEqual(selectRows(rows, { limit: 1, order: "desc" }), [rows[1]]);
});
