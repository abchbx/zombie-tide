'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ROOT = 'D:/Personal/game';
const PHASE = path.join(ROOT, '.planning/phases/01-random-city-core');
const PROJECT = path.join(ROOT, 'feicheng-shichao');
const read = name => JSON.parse(fs.readFileSync(path.join(PHASE, name), 'utf8'));
const sc = value => value && (value.structuredContent || (value.response && value.response.result && value.response.result.structuredContent) || null);
const hashFile = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const source = fs.readFileSync(path.join(PROJECT, 'game.js'), 'utf8');
const sourceSha256 = crypto.createHash('sha256').update(source, 'utf8').digest('hex').toUpperCase();
const artifacts = {};
for (const [name, relative] of Object.entries({ dist: 'dist/index.html', primary: 'export/phase1-city-core.html', skeleton: 'export/phase1-skeleton.html' })) {
  const file = path.join(PROJECT, relative);
  const text = fs.readFileSync(file, 'utf8');
  artifacts[name] = { file, bytes: Buffer.byteLength(text), sha256: hashFile(file), containsSource: text.includes(source) };
}
const redFacing = read('01-review-facing-red.json');
const redMobile = read('01-review-mobile-red.json');
const facing = read('01-review-facing-results.json');
const mobile = read('01-review-mobile-results.json');
const all = read('01-kernel-test-results.json');
const primary = read('01-export-test-results.json');
const skeleton = read('01-export-skeleton-test-results.json');
const touch = read('01-g10-export-touch-results.json');
const build = sc(read('01-final-build.json'));
const exportResult = sc(read('01-final-export.json'));
const skeletonExportResult = sc(read('01-final-export-skeleton.json'));
const official = {};
for (const platform of ['web', 'wechat', 'taptap']) official[platform] = sc(read(platform === 'web' ? '01-official-playtest.json' : `01-official-playtest-${platform}.json`));
const checks = {
  sourceChangedFromReviewBaseline: sourceSha256 !== 'CB8513FD252E2D991ABB73FB21D025607547DF1AD71485E8EAE0BD80FBF5DCBB',
  redFacingReproduced: redFacing.ok === false && redFacing.spawnFacing.spawnFacingMismatches === 12,
  redMobileReproduced: redMobile.ok === false && redMobile.failures.filter(name => name.includes('WR-01')).length === 4,
  greenFacing: facing.ok === true && facing.spawnFacingSeeds === 12 && facing.spawnFacingMismatches === 0 && facing.legalFacingMappings === 8 && facing.legalFacingMismatches === 0 && facing.defaultHeadingPreserved === true,
  greenMobile: mobile.ok === true && mobile.mobileAssertions >= 38 && Object.values(mobile.mobile.viewports).every(viewport => viewport.cases.filter(item => item.name.startsWith('WR-01')).length === 2 && viewport.cases.filter(item => item.name.startsWith('WR-01')).every(item => item.pass)),
  completeRegression: all.ok === true && all.clean === true,
  replay: all.replaySeeds === 100 && all.replayTicksPerSeed === 1200 && all.replayHashDivergences === 0 && all.replayDivergences === 0 && all.backgroundCatchupTicks === 0 && all.NaNStateCount === 0,
  seeds: all.testedSeeds === 10000 && all.fallbackRate <= 0.01 && all.completedRestarts === 20,
  facingIncludedInFullRun: all.spawnFacing && all.spawnFacing.spawnFacingSeeds === 12 && all.spawnFacing.spawnFacingMismatches === 0 && all.spawnFacing.legalFacingMappings === 8 && all.spawnFacing.legalFacingMismatches === 0,
  performance: all.performance && Array.isArray(all.performance.failures) && all.performance.failures.length === 0 && all.performanceAssertions >= 16 && all.performance.instantFpsMin >= 30 && Array.isArray(all.performance.runs) && all.performance.runs.length === 3 && all.performance.warmupTicks === 300 && all.performance.sampleTicks === 600,
  primaryOffline: primary.ok === true && primary.clean === true && primary.buildCurrent === true && primary.exportCurrent === true && primary.buildExportMatch === true && primary.errors.length === 0 && primary.externalRequests.length === 0,
  skeletonOffline: skeleton.ok === true && skeleton.clean === true && skeleton.buildCurrent === true && skeleton.exportCurrent === true && skeleton.buildExportMatch === true && skeleton.errors.length === 0 && skeleton.externalRequests.length === 0,
  exportTouch: touch.ok === true,
  officialPlatforms: Object.values(official).every(item => item && item.finalPhase === 'playing' && Array.isArray(item.errors) && item.errors.length === 0),
  sameSourceEverywhere: Object.values(artifacts).every(item => item.containsSource) && artifacts.dist.sha256 === artifacts.primary.sha256 && artifacts.dist.sha256 === artifacts.skeleton.sha256,
  officialBuildExportIds: build && exportResult && skeletonExportResult && build.buildId === exportResult.buildId && build.buildId === skeletonExportResult.buildId
};
const failures = Object.entries(checks).filter(([, pass]) => !pass).map(([name]) => name);
const report = {
  schema: 1,
  generatedAt: new Date().toISOString(),
  reviewBaselineSha256: 'CB8513FD252E2D991ABB73FB21D025607547DF1AD71485E8EAE0BD80FBF5DCBB',
  sourceSha256,
  sourceBytes: Buffer.byteLength(source),
  ok: failures.length === 0,
  checks,
  failures,
  red: { facing: { ok: redFacing.ok, mismatches: redFacing.spawnFacing.spawnFacingMismatches }, mobile: { ok: redMobile.ok, failures: redMobile.failures } },
  green: { facing: { ok: facing.ok, seeds: facing.spawnFacingSeeds, mismatches: facing.spawnFacingMismatches, legalFacingMappings: facing.legalFacingMappings, legalFacingMismatches: facing.legalFacingMismatches, defaultHeadingPreserved: facing.defaultHeadingPreserved }, mobile: { ok: mobile.ok, assertions: mobile.mobileAssertions } },
  regression: { clean: all.clean, testedSeeds: all.testedSeeds, fallbackRate: all.fallbackRate, replaySeeds: all.replaySeeds, replayTicksPerSeed: all.replayTicksPerSeed, replayHashDivergences: all.replayHashDivergences, backgroundCatchupTicks: all.backgroundCatchupTicks, NaNStateCount: all.NaNStateCount, completedRestarts: all.completedRestarts, performance: { ok: checks.performance, assertions: all.performanceAssertions, failures: all.performance && all.performance.failures, fpsMin: all.performance && all.performance.fpsMin, runCount: all.performance && all.performance.runs.length, warmupTicks: all.performance && all.performance.warmupTicks, sampleTicksPerRun: all.performance && all.performance.sampleTicks, maxFrameMs: all.performance && all.performance.maxFrameMs, p95SimMs: all.performance && all.performance.p95SimMs, p95UpdateMs: all.performance && all.performance.p95UpdateMs, p95RenderMs: all.performance && all.performance.p95RenderMs, instantFpsMin: all.performance && all.performance.instantFpsMin, worstConcurrentFrames: all.performance && all.performance.worstConcurrentFrames, maxBodies: all.performance && all.performance.maxBodies, maxProjectiles: all.performance && all.performance.maxProjectiles, realCastOrPathQueries: all.performance && all.performance.realCastOrPathQueries } },
  official: { build, playtests: official, exports: { primary: exportResult, skeleton: skeletonExportResult } },
  artifacts,
  offline: { primary: { ok: primary.ok, errors: primary.errors, externalRequests: primary.externalRequests }, skeleton: { ok: skeleton.ok, errors: skeleton.errors, externalRequests: skeleton.externalRequests }, touch }
};
fs.writeFileSync(path.join(PHASE, '01-review-fix-verification.json'), JSON.stringify(report, null, 2) + '\n');
process.stdout.write(JSON.stringify({ ok: report.ok, failures, sourceSha256, sourceBytes: report.sourceBytes, buildId: build && build.buildId, checks }, null, 2) + '\n');
process.exit(report.ok ? 0 : 1);
