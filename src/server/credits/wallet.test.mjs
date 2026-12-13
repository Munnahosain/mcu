// Run: node --test src/server/credits/wallet.test.mjs  (Node 22.18+ reads the .ts files directly)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as logic from './wallet-logic.ts';
import { MemoryWalletStore, updateWallet } from './wallet-store.ts';
import { customCreditPrice, isValidCreditAmount, planPrice } from './pricing.ts';

const { DAY_MS, CYCLE_MS, GRACE_MS } = logic;
const T0 = Date.UTC(2027, 0, 1);
const free = { slug: 'free', planId: null, monthlyCredits: 20, rolloverCap: 0, metadataLimit: 500 };
const creator = { slug: 'creator', planId: 'c', monthlyCredits: 500, rolloverCap: 500, metadataLimit: null };
const pro = { slug: 'pro', planId: 'p', monthlyCredits: 2000, rolloverCap: 2000, metadataLimit: null };
const newWallet = (legacy = { monthly: 20, bonus: 0, used: 0 }) =>
  logic.createWallet({ userId: 'u', spec: free, paidUntil: null, legacy }, T0);
const keys = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const remaining = (w, at) => logic.balanceOf(w, at).remaining;

test('one credit per item, same item free for 24 hours', () => {
  const w = newWallet();
  assert.equal(logic.chargeDownload(w, ['a', 'b', 'a'], 1, 'x', T0).charged, 2);
  assert.equal(logic.chargeDownload(w, ['a'], 1, 'x', T0 + DAY_MS - 1).charged, 0);
  assert.equal(logic.chargeDownload(w, ['a'], 1, 'x', T0 + DAY_MS).charged, 1);
  assert.equal(remaining(w, T0 + DAY_MS), 17);
});

test('a ZIP that cannot be paid in full is not charged at all', () => {
  const w = newWallet();
  assert.throws(() => logic.chargeDownload(w, keys('z', 21), 1, 'x', T0), logic.InsufficientCreditsError);
  assert.equal(remaining(w, T0), 20);
  assert.equal(w.downloads.length, 0);
});

test('credits expiring soonest are used first', () => {
  const w = newWallet();
  logic.grantCredits(w, { source: 'topup', amount: 100, validMs: 365 * DAY_MS, reason: 't' }, T0);
  logic.chargeDownload(w, keys('a', 25), 1, 'x', T0);
  assert.deepEqual(logic.balanceOf(w, T0), { monthly: 0, bonus: 95, remaining: 95, used: 25 });
});

test('free plan refills every 30 days without rollover, after months away too', () => {
  const w = newWallet();
  logic.chargeDownload(w, keys('a', 5), 1, 'x', T0);
  w.metadataUsed = 500;
  logic.syncWallet(w, free, T0 + CYCLE_MS);
  assert.equal(remaining(w, T0 + CYCLE_MS), 20);
  assert.equal(w.metadataUsed, 0);
  logic.syncWallet(w, free, T0 + 13 * CYCLE_MS + 5);
  assert.equal(remaining(w, T0 + 13 * CYCLE_MS + 5), 20);
});

test('12 month plan grants exactly 12 cycles, then grace, then free', () => {
  const w = newWallet();
  const events = logic.activatePlan(w, { spec: creator, months: 12, days: 365 }, T0);
  for (let day = 1; day <= 400; day++) events.push(...logic.syncWallet(w, free, T0 + day * DAY_MS));
  const paidGrants = events.filter((e) => e.type === 'monthly_grant' && e.amount === 500);
  assert.equal(paidGrants.length, 12);
  assert.equal(w.plan.slug, 'free');
  assert.equal(remaining(w, T0 + 400 * DAY_MS), 20);
});

test('paid credits survive the grace days only', () => {
  const w = newWallet();
  logic.activatePlan(w, { spec: creator, months: 1, days: 30 }, T0);
  logic.syncWallet(w, free, T0 + 30 * DAY_MS + GRACE_MS - 1);
  assert.equal(w.plan.slug, 'creator');
  assert.equal(remaining(w, T0 + 30 * DAY_MS + GRACE_MS - 1), 520); // 500 + the 20 free credits carried into the plan
  logic.syncWallet(w, free, T0 + 30 * DAY_MS + GRACE_MS);
  assert.equal(w.plan.slug, 'free');
  assert.equal(remaining(w, T0 + 30 * DAY_MS + GRACE_MS), 20);
});

test('rollover lasts one cycle and is capped', () => {
  const w = newWallet({ monthly: 0, bonus: 0, used: 0 });
  logic.activatePlan(w, { spec: creator, months: 3, days: 90 }, T0);
  logic.syncWallet(w, free, T0 + CYCLE_MS);
  assert.equal(remaining(w, T0 + CYCLE_MS), 1000);
  logic.syncWallet(w, free, T0 + 2 * CYCLE_MS);
  assert.equal(remaining(w, T0 + 2 * CYCLE_MS), 1000);
});

test('upgrade is immediate, downgrade waits, renewal extends', () => {
  const w = newWallet();
  logic.activatePlan(w, { spec: creator, months: 1, days: 30 }, T0);
  logic.activatePlan(w, { spec: pro, months: 1, days: 30 }, T0 + DAY_MS);
  assert.equal(w.plan.slug, 'pro');
  assert.equal(remaining(w, T0 + DAY_MS), 2520);
  logic.activatePlan(w, { spec: creator, months: 1, days: 30 }, T0 + 2 * DAY_MS);
  assert.equal(w.plan.slug, 'pro');
  logic.syncWallet(w, free, T0 + 31 * DAY_MS);
  assert.equal(w.plan.slug, 'creator');

  const r = newWallet();
  logic.activatePlan(r, { spec: creator, months: 1, days: 30 }, T0);
  logic.activatePlan(r, { spec: creator, months: 1, days: 30 }, T0 + DAY_MS);
  assert.equal(r.plan.paidUntil, T0 + 60 * DAY_MS);
  assert.equal(r.plan.cyclesLeft, 1);
  logic.syncWallet(r, free, T0 + CYCLE_MS);
  assert.equal(r.plan.slug, 'creator');
});

test('the same payment or referral is never granted twice', () => {
  const w = newWallet();
  for (let i = 0; i < 2; i++) {
    logic.grantCredits(w, { source: 'topup', amount: 100, validMs: DAY_MS, reason: 't', sourceKey: 'pay:1' }, T0);
    logic.activatePlan(w, { spec: creator, months: 1, days: 30, sourceKey: 'pay:2' }, T0);
  }
  assert.equal(remaining(w, T0), 620);
});

test('free metadata stops at 500; paid is unlimited up to fair use', () => {
  const w = newWallet();
  for (let i = 0; i < 500; i++) logic.reserveMetadata(w, T0);
  assert.throws(() => logic.reserveMetadata(w, T0), logic.MetadataQuotaError);
  logic.releaseMetadata(w);
  logic.reserveMetadata(w, T0);
  logic.activatePlan(w, { spec: creator, months: 1, days: 30 }, T0 + DAY_MS);
  for (let i = 0; i < logic.FAIR_USE_PER_DAY; i++) logic.reserveMetadata(w, T0 + DAY_MS);
  assert.throws(() => logic.reserveMetadata(w, T0 + DAY_MS), /fair-use/);
});

test('old balances move over', () => {
  const w = logic.createWallet({ userId: 'u', spec: creator, paidUntil: T0 + 10 * DAY_MS, legacy: { monthly: 1500, bonus: 40, used: 7 } }, T0);
  assert.deepEqual(logic.balanceOf(w, T0), { monthly: 1500, bonus: 40, remaining: 1540, used: 7 });
});

test('50 simultaneous downloads never overspend, even across server instances', async () => {
  for (const queue of [true, false]) {
    const store = new MemoryWalletStore();
    const results = await Promise.allSettled(
      keys('k', 50).map((key) =>
        updateWallet(store, 'u', async () => newWallet(), (w) => {
          const { charged, events } = logic.chargeDownload(w, [key], 1, 'x', T0);
          return { result: charged, events };
        }, { queue }),
      ),
    );
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 20);
    assert.ok(results.filter((r) => r.status === 'rejected').every((r) => r.reason.name === 'InsufficientCreditsError'));
    assert.equal(remaining((await store.load('u')).wallet, T0), 0);
  }
});

test('custom credit and plan prices', () => {
  assert.deepEqual([100, 500, 1500, 5000].map(customCreditPrice), [60, 300, 800, 2375]);
  assert.equal(isValidCreditAmount(75), false);
  assert.equal(isValidCreditAmount(10050), false);
  const plan = { monthlyPrice: 199, halfYearlyPrice: 1079, yearlyPrice: 1990 };
  assert.deepEqual(['month', 'half_year', 'year'].map((i) => planPrice(plan, i)), [199, 1079, 1990]);
});

test('upgrading keeps the unused months of the old plan for later', () => {
  const w = newWallet();
  logic.activatePlan(w, { spec: creator, months: 12, days: 365 }, T0);
  logic.activatePlan(w, { spec: pro, months: 1, days: 30 }, T0 + DAY_MS);
  assert.equal(w.plan.slug, 'pro');
  assert.deepEqual(w.queue.map((q) => [q.spec.slug, q.months]), [['creator', 11]]);
  logic.syncWallet(w, free, T0 + 31 * DAY_MS);
  assert.equal(w.plan.slug, 'creator');
  assert.equal(w.plan.cyclesLeft, 10);
});

test('buying a cheaper plan twice keeps both purchases', () => {
  const w = newWallet();
  logic.activatePlan(w, { spec: pro, months: 1, days: 30 }, T0);
  logic.activatePlan(w, { spec: creator, months: 1, days: 30, sourceKey: 'p1' }, T0);
  logic.activatePlan(w, { spec: creator, months: 6, days: 182, sourceKey: 'p2' }, T0);
  assert.deepEqual(w.queue.map((q) => [q.spec.slug, q.months, q.days]), [['creator', 7, 212]]);
});
