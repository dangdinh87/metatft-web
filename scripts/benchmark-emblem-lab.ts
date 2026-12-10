import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { makeEmblemRules } from '../src/lib/emblem-lab/catalog';
import { EMBLEM_ALGORITHM_VERSION, recommendEmblemTeams, validateEmblemPlan } from '../src/lib/emblem-lab/engine';
import type { EmblemRequest, EmblemResponse } from '../src/lib/emblem-lab/types';
import { LIVE_EMBLEM_CASES } from './emblem-lab-fixtures';

const repetitions = Number(process.argv[2] ?? 21);
assert.ok(Number.isInteger(repetitions) && repetitions >= 3 && repetitions <= 200, 'Pass a repetition count from 3 to 200.');
const warmups = 3;
const rules = makeEmblemRules();
assert.ok(rules, 'Expected the reviewed Set 19 Live ruleset.');
const collectGarbage = (globalThis as { gc?: () => void }).gc;
const profiles = [
  { name: 'v1-standard', mode: 'v1', budget: 'standard', deadline: 480, target: 500 },
  { name: 'v2-standard', mode: 'v2', budget: 'standard', deadline: 2_750, target: 3_000 },
  { name: 'v2-low', mode: 'v2', budget: 'low', deadline: 2_750, target: 3_000 },
] as const;

const round = (value: number) => Number(value.toFixed(3));
const percentile = (values: number[], q: number) => [...values].sort((left, right) => left - right)[Math.ceil(values.length * q) - 1];
const heapMB = () => process.memoryUsage().heapUsed / 1_000_000;
const cpu = cpus();
const engineSources = ['catalog', 'engine', 'equipment-fit', 'placement', 'scoring', 'search', 'types', 'worker'];
const sourceHashes = () => Object.fromEntries(engineSources.map(name => [
  name, createHash('sha256').update(readFileSync(`src/lib/emblem-lab/${name}.ts`)).digest('hex'),
]));
const engineSourcesSha256 = sourceHashes();
let certifiedPlans = 0;
let certifiedProgression = 0;
const result = [];
const serialized = JSON.stringify(rules);
const ruleCloneSamples: number[] = [];
for (let index = 0; index < repetitions; index++) {
  const start = performance.now();
  const clone = structuredClone(rules);
  ruleCloneSamples.push(performance.now() - start);
  assert.equal(clone.rulesVersion, rules.rulesVersion);
}
collectGarbage?.();
const beforeHeapMB = heapMB();

for (const fixture of LIVE_EMBLEM_CASES) {
  for (const profile of profiles) {
    const request: EmblemRequest = { includeProgression: false, ...fixture.request, mode: profile.mode, budget: profile.budget };
    const durations: number[] = [];
    const visitCounts: number[] = [];
    const budgetCodes = new Map<string, number>();
    let timedOut = 0;
    let hitVisitCap = 0;
    let lastResult: EmblemResponse | undefined;
    let largestHeapMB = 0;
    const signatures = new Set<string>();
    for (let repetition = -warmups; repetition < repetitions; repetition++) {
      const start = performance.now();
      const response = recommendEmblemTeams(rules, request, { now: () => performance.now(), deadlineMs: start + profile.deadline });
      const duration = performance.now() - start;
      assert.ok(response.plans.length > 0, JSON.stringify({ fixture: fixture.name, profile: profile.name, response }));
      assert.ok(response.budget.visited <= response.budget.maximum);
      for (const plan of response.plans) assert.deepEqual(validateEmblemPlan(rules, request, plan), [], plan.id);
      for (const step of response.progression) assert.deepEqual(validateEmblemPlan(rules, { ...request, level: step.level }, step.plan), [], step.plan.id);
      if (repetition < 0) continue;
      durations.push(duration);
      visitCounts.push(response.budget.visited);
      if (response.budget.timedOut) timedOut++;
      if (response.budget.exhausted && !response.budget.timedOut) hitVisitCap++;
      largestHeapMB = Math.max(largestHeapMB, heapMB());
      signatures.add(JSON.stringify([response.plans.map(plan => plan.id), response.strategies, response.progression.map(step => step.plan.id)]));
      for (const { code } of response.issues) budgetCodes.set(code, (budgetCodes.get(code) ?? 0) + 1);
      certifiedPlans += response.plans.length;
      certifiedProgression += response.progression.length;
      lastResult = response;
    }
    assert.ok(lastResult);
    const best = lastResult.plans[0];
    const labelByUnit = new Map(rules.units.map(unit => [unit.id, unit.name]));
    const labelByEmblem = new Map(rules.emblems.map(emblem => [emblem.id, emblem.name]));
    const row = {
      case: fixture.name,
      profile: profile.name,
      level: request.level,
      emblemCount: request.emblemIds.length,
      includeProgression: request.includeProgression,
      repetitions,
      workerDeadlineMs: profile.deadline,
      targetP95Ms: profile.target,
      timingsMs: { p50: round(percentile(durations, 0.5)), p95: round(percentile(durations, 0.95)), max: round(Math.max(...durations)) },
      targetMet: percentile(durations, 0.95) < profile.target,
      visits: { min: Math.min(...visitCounts), max: Math.max(...visitCounts), budget: lastResult.budget.maximum },
      budgetStops: { timedOut, hitVisitCap },
      issues: Object.fromEntries(budgetCodes),
      deterministicSignatures: signatures.size,
      largestObservedHeapMB: round(largestHeapMB),
      result: {
        candidatePlans: lastResult.plans.length,
        strategies: Object.keys(lastResult.strategies),
        progressionLevels: lastResult.progression.map(step => step.level),
        best: {
          id: best.id, score: best.score.total, provenance: best.provenance.kind,
          carry: best.carryId ? labelByUnit.get(best.carryId) : undefined,
          tank: best.tankId ? labelByUnit.get(best.tankId) : undefined,
          units: best.units.map(unit => ({ id: unit.unitId, name: labelByUnit.get(unit.unitId), emblems: unit.emblemIds.map(id => labelByEmblem.get(id)) })),
          activeTraits: best.traits.filter(trait => trait.active > 0),
          unused: best.unusedEmblems,
        },
      },
      durationsMs: durations.map(round),
    };
    result.push(row);
    console.log(`${row.case} ${row.profile}  p50 ${row.timingsMs.p50} ms  p95 ${row.timingsMs.p95} ms  max ${row.timingsMs.max} ms`);
  }
}

collectGarbage?.();
const afterHeapMB = heapMB();
const targetMet = result.every(row => row.targetMet);
assert.deepEqual(sourceHashes(), engineSourcesSha256, 'An engine source changed during the benchmark. Run again after changes settle.');
const report = {
  environment: { utc: new Date().toISOString(), node: process.version, os: platform(), release: release(),
    cpu: cpu[0]?.model, logicalThreads: cpu.length, totalRAMGB: round(totalmem() / 1_000_000_000) },
  algorithmVersion: EMBLEM_ALGORITHM_VERSION,
  engineSourcesSha256,
  scope: { setNumber: rules.setNumber, patch: rules.patch, rulesVersion: rules.rulesVersion },
  catalog: { units: rules.units.length, traits: rules.traits.length, emblems: rules.emblems.length, items: rules.items.length, seeds: rules.seeds.length,
    rankedSeeds: rules.seeds.filter(seed => seed.kind === 'ranked').length },
  warmups,
  repetitions,
  intervals: 'Engine main call elapsed in Node.js. Separate structuredClone probe, without thread startup, browser rendering, input or networking.',
  inputSnapshot: {
    sizeBytes: Buffer.byteLength(serialized),
    cloneMs: { p50: round(percentile(ruleCloneSamples, 0.5)), p95: round(percentile(ruleCloneSamples, 0.95)) },
  },
  heap: { collected: Boolean(collectGarbage), beforeMB: round(beforeHeapMB), afterMB: round(afterHeapMB), note: 'Retained measurement rows are included in final process heap.' },
  certifiedPlans,
  certifiedProgression,
  targetMet,
  cases: result,
};
mkdirSync('.cache/emblem-lab', { recursive: true });
writeFileSync('.cache/emblem-lab/benchmark-results.json', JSON.stringify(report, null, 2) + '\n');
console.log(`Validated ${certifiedPlans} plans and ${certifiedProgression} progression steps across ${result.length * repetitions} timed calls.`);
