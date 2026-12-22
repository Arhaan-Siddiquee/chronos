import { test } from "node:test";
import assert from "node:assert/strict";
import { charge, chargeOnce } from "./checkout";
const cart = { balance: 100, seen: [] };
const payment = { id: "P1", amount: 10 };
test("A single charge deducts ten", () =>
  assert.equal(charge(cart, payment).balance, 90));
test("A retry should not debit twice", () =>
  assert.equal(charge(charge(cart, payment), payment).balance, 90));
test("A guarded retry preserves the balance", () =>
  assert.equal(chargeOnce(chargeOnce(cart, payment), payment).balance, 90));
