#!/usr/bin/env node
'use strict';
/**
 * Phase 5 delivery verification harness.
 *
 * Planning-owned verification code (Phase 5 produces no game implementation). It runs the
 * assertions the Phase 5 plans schedule, and it is the ONLY place those thresholds live:
 *   --gate   <upstream-gate.json>            Phase 3/4 upstream gate (D-20) — hard stop
 *   --size   <export.json>                   exported HTML < 25165824 bytes + sha256 match (D-13)
 *   --clean  <report.json>[ --clean ...]     per-segment clean formula (D-05)
 *   --order  <a.json,b.json,...>             D-17 execution order by mtime
 *   --trace  <VERIFICATION.md> --roots <dir> every referenced evidence path exists (D-18)
 *   --offline <export.html> --report <out>   file:// + setOffline(true) + zero external refs (D-14/D-16)
 *
 * Exit codes: 0 = pass, 2 = blocked/failed assertion, 3 = harness could not evaluate.
 * Nothing here is executed by planning; the plans run it at execution time.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');

const BLOCK_EXIT = 2;
const UNAVAILABLE_EXIT = 3;

const BLOCKED_TEXT = 'BLOCKED: assertion failed — record it as a blocker in 05-VERIFICATION.md, do not write a pass verdict, '
    + 'and report to the orchestrator.';

const GATE_BLOCKED_TEXT = 'BLOCKED: Phase 5 upstream gate closed — evidence/upstream-gate.json missing, or phases.03/phases.04 '
    + 'not both "complete". No build, playtest or export may run; write status blocked in 05-VERIFICATION.md and report '
    + 'to the orchestrator. Do not record any pass verdict.';

const PLAINTEXT_URL = /^https?:\/\//i;
const INTERNAL_SCHEME = /^(file|data|blob|about):/i;
const PLAYWRIGHT_CANDIDATES = [
    'C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core',
    'C:/Users/Administrator/.dsh/profiles/desktop/node_modules/@zseven-w/dsh-game-studio/node_modules/playwright-core',
    'playwright-core',
];

function pass(msg) { console.log(`PASS: ${msg}`); }
function fail(msg, text) { console.error(`FAIL: ${msg}\n${text || BLOCKED_TEXT}`); process.exit(BLOCK_EXIT); }
function unavailable(msg) { console.error(`UNAVAILABLE: ${msg}`); process.exit(UNAVAILABLE_EXIT); }

function readJson(p) {
    let raw;
    try { raw = fs.readFileSync(p, 'utf8'); } catch (err) { unavailable(`${p} unreadable: ${err.message}`); }
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    try { return JSON.parse(raw); } catch (err) { unavailable(`${p} is not JSON: ${err.message}`); }
}
function sha256(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }

function parseArgs(argv) {
    const out = { clean: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--clean') { out.clean.push(argv[++i]); continue; }
        if (a.startsWith('--')) { out[a.slice(2)] = argv[++i]; continue; }
    }
    return out;
}

// ── D-20 upstream gate ────────────────────────────────────────────────────────────────────────────
function modeGate(gatePath) {
    if (!gatePath || !fs.existsSync(gatePath)) fail(`upstream gate file absent: ${gatePath}`, GATE_BLOCKED_TEXT);
    const g = readJson(gatePath);
    const problems = [];
    if (g.gate !== 'open') problems.push(`gate=${JSON.stringify(g.gate)}`);
    for (const id of ['03', '04']) {
        const ph = g.phases && g.phases[id];
        if (!ph) { problems.push(`phases.${id} missing`); continue; }
        if (ph.status !== 'complete') problems.push(`phases.${id}.status=${JSON.stringify(ph.status)}`);
        for (const key of ['summary', 'verification']) {
            const ref = ph[key];
            if (typeof ref !== 'string' || ref === '' || !fs.existsSync(ref)) {
                problems.push(`phases.${id}.${key} not on disk: ${JSON.stringify(ref)}`);
            }
        }
    }
    if (problems.length) fail(`upstream gate closed — ${problems.join('; ')}`, GATE_BLOCKED_TEXT);
    pass(`upstream gate open (phase 03 + 04 complete, evidence on disk) — ${gatePath}`);
}

// ── D-13 export size ──────────────────────────────────────────────────────────────────────────────
function modeSize(exportJsonPath) {
    const j = readJson(exportJsonPath);
    const file = j.export_path;
    if (!file) unavailable(`${exportJsonPath} has no export_path`);
    if (!fs.existsSync(file)) fail(`export file missing: ${file}`);
    const bytes = fs.statSync(file).size;
    const actual = sha256(file);
    if (!(bytes < 25165824)) fail(`export ${file} is ${bytes} bytes, not < 25165824 (24 MiB)`);
    if (j.byte_size !== undefined && Number(j.byte_size) !== bytes) fail(`byte_size mismatch: recorded ${j.byte_size} actual ${bytes}`);
    if (j.sha256 && String(j.sha256).toLowerCase() !== actual) fail(`sha256 mismatch: recorded ${j.sha256} actual ${actual}`);
    if (j.build_record) {
        const b = readJson(j.build_record);
        if (!b.source_sha256 || !j.source_sha256) unavailable(`${exportJsonPath}/build record lacks source_sha256 — cannot prove same-build`);
        if (String(b.source_sha256).toLowerCase() !== String(j.source_sha256).toLowerCase()) {
            fail(`export not from the recorded build: export source_sha256=${j.source_sha256} build source_sha256=${b.source_sha256}`);
        }
        if (j.build_id && b.build_id && String(j.build_id) !== String(b.build_id)) {
            fail(`build id mismatch: export ${j.build_id} vs build record ${b.build_id}`);
        }
        pass(`export is same-source as ${j.build_record} (source_sha256=${j.source_sha256}, build_id=${j.build_id || b.build_id})`);
    }
    pass(`${file}: ${bytes} bytes (< 25165824), sha256=${actual}`);
}

// ── D-05 clean formula ────────────────────────────────────────────────────────────────────────────
function countOf(value) {
    if (typeof value === 'number') return value;
    if (Array.isArray(value)) return value.length;
    return undefined;
}
function cleanReasons(r) {
    const reasons = [];
    const errors = countOf(r.errors);
    if (errors !== 0) reasons.push(`errors=${errors}`);
    const external = r.externalRequests !== undefined ? countOf(r.externalRequests) : countOf(r.requests);
    if (external !== 0) reasons.push(`externalRequests=${external}`);
    const offScreen = countOf(r.heroOffScreen);
    if (offScreen !== 0) reasons.push(`heroOffScreen=${offScreen}`);
    const phases = Array.isArray(r.phases)
        ? r.phases.map((p) => (p && typeof p === 'object' ? p.phase : p))
        : [];
    if (!phases.includes('playing')) reasons.push('no playing phase');
    if (r.fps && typeof r.fps.min === 'number' && !(r.fps.min >= 30)) reasons.push(`fps.min=${r.fps.min}`);
    return reasons;
}
function reportsOf(json) {
    for (const key of ['segments', 'runs', 'records', 'playtests']) {
        if (Array.isArray(json[key]) && json[key].length > 0) return json[key];
    }
    return [json];
}
function modeClean(paths) {
    if (!paths.length) unavailable('--clean needs at least one report path');
    let total = 0;
    for (const p of paths) {
        const json = readJson(p);
        const reports = reportsOf(json);
        reports.forEach((r, idx) => {
            total += 1;
            const reasons = cleanReasons(r || {});
            const label = r && (r.segment || r.name || r.platform) ? `${r.segment || r.name || r.platform}#${idx}` : `#${idx}`;
            if (reasons.length) fail(`${p} ${label} not clean — ${reasons.join('; ')}`);
        });
    }
    pass(`${total} report(s) clean: errors=0, externalRequests=0, heroOffScreen=0, playing seen, fps.min>=30 or fps absent`);
}

// ── D-17 ordering ────────────────────────────────────────────────────────────────────────────────
function modeOrder(list) {
    const paths = String(list || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (paths.length < 2) unavailable('--order needs a comma-separated list of at least two files');
    const stamps = [];
    for (const p of paths) {
        if (!fs.existsSync(p)) fail(`ordered evidence missing: ${p}`);
        stamps.push({ p, t: fs.statSync(p).mtimeMs });
    }
    for (let i = 1; i < stamps.length; i++) {
        if (stamps[i].t < stamps[i - 1].t) {
            fail(`D-17 order broken: ${stamps[i].p} (${new Date(stamps[i].t).toISOString()}) predates ${stamps[i - 1].p} (${new Date(stamps[i - 1].t).toISOString()})`);
        }
    }
    pass(`D-17 order intact across ${stamps.length} evidence files`);
}

// ── D-18 traceability ────────────────────────────────────────────────────────────────────────────
function modeTrace(mdPath) {
    if (!mdPath || !fs.existsSync(mdPath)) unavailable(`verification document missing: ${mdPath}`);
    const text = fs.readFileSync(mdPath, 'utf8');
    const refs = new Set();
    for (const m of text.matchAll(/(?:\.planning\/phases\/05-delivery\/)?evidence\/[A-Za-z0-9_\-./*]+/g)) {
        const ref = m[0];
        if (ref.includes('*')) continue;
        refs.add(ref.startsWith('.planning/') ? ref : path.posix.join('.planning/phases/05-delivery', ref));
    }
    if (refs.size === 0) fail(`${mdPath} references no evidence files — a pass verdict must be traceable`);
    const missing = [...refs].filter((r) => !fs.existsSync(r));
    if (missing.length) fail(`referenced evidence absent: ${missing.join(', ')}`);
    pass(`${refs.size} referenced evidence file(s) all exist`);
}

// ── D-14/D-16 offline file:// ────────────────────────────────────────────────────────────────────
function loadPlaywright() {
    for (const candidate of PLAYWRIGHT_CANDIDATES) {
        try { return require(candidate); } catch (err) { /* try next */ }
    }
    unavailable('playwright-core not resolvable from the installed studio profile — install nothing, fix the path list');
}

async function modeOffline(htmlPath, reportPath) {
    if (!htmlPath || !fs.existsSync(htmlPath)) unavailable(`exported HTML missing: ${htmlPath}`);
    const { chromium } = loadPlaywright();
    const absoluteHtml = path.resolve(htmlPath);
    const fileUrl = url.pathToFileURL(absoluteHtml).href;

    const externalRequests = [];
    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 960, height: 540 }, offline: true });
        await context.setOffline(true);
        context.on('request', (req) => {
            const u = req.url();
            if (!INTERNAL_SCHEME.test(u)) externalRequests.push({ url: u, resourceType: req.resourceType() });
        });
        context.on('requestfailed', (req) => {
            const u = req.url();
            if (!INTERNAL_SCHEME.test(u)) failedRequests.push({ url: u, error: (req.failure() || {}).errorText });
        });
        const page = await context.newPage();
        page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
        page.on('pageerror', (err) => pageErrors.push(String(err)));
        await page.goto(fileUrl, { waitUntil: 'load', timeout: 60000 });
        await page.waitForTimeout(3000);

        const html = fs.readFileSync(absoluteHtml, 'utf8');
        const attrRefs = [];
        for (const m of html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
            if (PLAINTEXT_URL.test(m[1].trim())) attrRefs.push(m[1].trim());
        }
        const plaintextUrls = [];
        for (const m of html.matchAll(/https?:\/\/[^\s"'<>\\)]{4,200}/g)) {
            plaintextUrls.push(m[0]);
        }

        const report = {
            schema: 'phase5-offline-run/1',
            checked_at: new Date().toISOString(),
            html_path: absoluteHtml,
            file_url: fileUrl,
            bytes: fs.statSync(absoluteHtml).size,
            sha256: sha256(absoluteHtml),
            offline_enforced: true,
            externalRequests,
            failedRequests,
            attr_external_refs: attrRefs,
            plaintext_urls: plaintextUrls,
            consoleErrors,
            pageErrors,
            segments: [],
            full_clear_covered: false,
        };
        if (reportPath) {
            fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
            fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
        }
        const problems = [];
        if (externalRequests.length) problems.push(`${externalRequests.length} external request(s)`);
        if (attrRefs.length) problems.push(`${attrRefs.length} src/href external ref(s)`);
        if (consoleErrors.length) problems.push(`${consoleErrors.length} console error(s)`);
        if (pageErrors.length) problems.push(`${pageErrors.length} page error(s)`);
        if (problems.length) fail(`offline file:// run failed — ${problems.join('; ')}`);
        pass(`offline file:// ${absoluteHtml}: 0 external requests, 0 external src/href refs, 0 console/page errors`);
    } finally {
        await browser.close();
    }
}

async function main() {
    const a = parseArgs(process.argv.slice(2));
    if (a.gate) return modeGate(a.gate);
    if (a.size) return modeSize(a.size);
    if (a.clean.length) return modeClean(a.clean);
    if (a.order) return modeOrder(a.order);
    if (a.trace) return modeTrace(a.trace);
    if (a.offline) return modeOffline(a.offline, a.report);
    unavailable('no mode given — use --gate, --size, --clean, --order, --trace or --offline');
}

main().catch((err) => { console.error(`UNAVAILABLE: ${err && err.stack ? err.stack : err}`); process.exit(UNAVAILABLE_EXIT); });
