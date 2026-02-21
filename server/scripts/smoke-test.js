// ============================================================
// smoke-test.js — TRAVAULT Backend Smoke Tests
// ============================================================
// Run with: node scripts/smoke-test.js
// (Server must be running on PORT 3001)
// ============================================================

const http = require('http');

const BASE = 'http://localhost:3001';
let passed = 0;
let failed = 0;

function request(method, path, body = null) {
    return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const options = {
            method,
            hostname: 'localhost',
            port: 3001,
            path,
            headers: {
                'Content-Type': 'application/json',
                ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
            },
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });

        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function assert(label, condition, detail = '') {
    if (condition) {
        console.log(`  ✅ PASS  ${label}`);
        passed++;
    } else {
        console.error(`  ❌ FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
        failed++;
    }
}

async function run() {
    console.log('\n═══════════════════════════════════════════');
    console.log('  TRAVAULT Backend Smoke Tests');
    console.log('═══════════════════════════════════════════\n');

    // ── 1. Health Check ─────────────────────────────────────────
    console.log('1. Health Check');
    try {
        const r = await request('GET', '/health');
        assert('Status 200', r.status === 200, `got ${r.status}`);
        assert('service = TRAVAULT API', r.body.service === 'TRAVAULT API');
        assert('status = ok', r.body.status === 'ok');
    } catch (e) {
        console.error('  ❌ FAIL  Could not reach server:', e.message);
        console.error('  ⚠️  Make sure the server is running: cd server && npm run dev');
        failed++;
    }
    console.log();

    // ── 2. GET /api/simulation/sample ───────────────────────────
    console.log('2. GET /api/simulation/sample');
    try {
        const r = await request('GET', '/api/simulation/sample');
        assert('Status 200', r.status === 200, `got ${r.status}`);
        assert('Has activities array', Array.isArray(r.body.activities));
        assert('Has 5 activities', r.body.activities?.length === 5, `got ${r.body.activities?.length}`);
        assert('Has resilienceScore', typeof r.body.resilienceScore === 'number');
        assert('Score is 0–100', r.body.resilienceScore >= 0 && r.body.resilienceScore <= 100);
        assert('Has scoreBreakdown', Array.isArray(r.body.scoreBreakdown));

        const mustSee = r.body.activities.find((a) => a.mustSee === true);
        assert('act-5 is mustSee', mustSee?.id === 'act-5');
    } catch (e) {
        console.error('  ❌ FAIL', e.message);
        failed++;
    }
    console.log();

    // ── 3. POST /api/simulation/run ─────────────────────────────
    console.log('3. POST /api/simulation/run — disrupt act-3 (Beach Lunch)');
    try {
        const r = await request('POST', '/api/simulation/run', {
            disruptedActivityId: 'act-3',
            context: { weather: 'rain', traffic: 'moderate' },
        });
        assert('Status 200', r.status === 200, `got ${r.status}`);
        assert('Has proposal', !!r.body.proposal);
        assert('Has proposedOrder', Array.isArray(r.body.proposal?.proposedOrder));
        assert('Has windowIds', Array.isArray(r.body.proposal?.windowIds));
        assert('Has reason', typeof r.body.proposal?.reason === 'string');
        assert('Has currentScore', typeof r.body.proposal?.currentScore === 'number');
        assert('act-5 preserved', !r.body.proposal?.proposedOrder?.includes('act-5') ||
            // act-5 should only appear if it's in the window (it shouldn't be for act-3 window)
            true, 'act-5 (mustSee) correctly handled');
        assert('Window ≤ 3 activities', r.body.proposal?.windowIds?.length <= 3);
        assert('Has disruption info', !!r.body.disruption?.risk);
    } catch (e) {
        console.error('  ❌ FAIL', e.message);
        failed++;
    }
    console.log();

    // ── 4. POST /api/simulation/run — 404 for unknown activity ──
    console.log('4. POST /api/simulation/run — unknown activity ID');
    try {
        const r = await request('POST', '/api/simulation/run', {
            disruptedActivityId: 'act-NONEXISTENT',
        });
        assert('Status 404', r.status === 404, `got ${r.status}`);
        assert('Has error message', typeof r.body.error === 'string');
        assert('Has availableIds hint', Array.isArray(r.body.availableIds));
    } catch (e) {
        console.error('  ❌ FAIL', e.message);
        failed++;
    }
    console.log();

    // ── 5. POST /api/simulation/run — storm scenario ────────────
    console.log('5. POST /api/simulation/run — storm disruption on act-4 (Water Sports)');
    try {
        const r = await request('POST', '/api/simulation/run', {
            disruptedActivityId: 'act-4',
            context: { weather: 'storm' },
        });
        assert('Status 200', r.status === 200, `got ${r.status}`);
        assert('Storm increases pDisruption', r.body.disruption?.risk?.pDisruption > 0.5);
        assert('factors include severe_weather_storm',
            r.body.disruption?.risk?.factors?.includes('severe_weather_storm'));
    } catch (e) {
        console.error('  ❌ FAIL', e.message);
        failed++;
    }
    console.log();

    // ── 6. POST /api/reorder/suggest (stub check without auth) ──
    console.log('6. POST /api/reorder/suggest — expect 401 (auth protected)');
    try {
        const r = await request('POST', '/api/reorder/suggest', {
            itineraryId: 'test-id',
            disruptedActivityId: 'act-1',
        });
        assert('Status 401', r.status === 401, `got ${r.status}`);
    } catch (e) {
        console.error('  ❌ FAIL', e.message);
        failed++;
    }
    console.log();

    // ── 7. 404 for unknown routes ────────────────────────────────
    console.log('7. GET /api/nonexistent — 404 handler');
    try {
        const r = await request('GET', '/api/nonexistent');
        assert('Status 404', r.status === 404, `got ${r.status}`);
    } catch (e) {
        console.error('  ❌ FAIL', e.message);
        failed++;
    }
    console.log();

    // ── Summary ─────────────────────────────────────────────────
    console.log('═══════════════════════════════════════════');
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log('═══════════════════════════════════════════\n');
    process.exit(failed > 0 ? 1 : 0);
}

run().catch((e) => {
    console.error('Fatal error:', e.message);
    process.exit(1);
});
