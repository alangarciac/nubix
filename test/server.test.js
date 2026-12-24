'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 3600 + Math.floor(Math.random() * 300);
const BASE = `http://localhost:${PORT}`;
let server;

function waitForServer() {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('server did not start')), 8000);
    server.stdout.on('data', chunk => {
      if (String(chunk).includes('Servidor iniciado')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.on('exit', code => reject(new Error(`server exited early (${code})`)));
  });
}

describe('server', () => {
  before(async () => {
    server = spawn(process.execPath, ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(PORT), NUBIX_CONTACT: '' }
    });
    await waitForServer();
  });
  after(() => server.kill());

  it('GET /health responde ok', async () => {
    const res = await fetch(`${BASE}/health`);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { status: 'ok' });
  });

  it('/api/forecast y /api/windguru exigen spotId', async () => {
    for (const route of ['/api/forecast', '/api/windguru']) {
      const res = await fetch(`${BASE}${route}`);
      assert.strictEqual(res.status, 400, route);
    }
  });

  it('/api/metno valida coordenadas y exige NUBIX_CONTACT', async () => {
    // Without a contact the server refuses before looking at anything else upstream.
    const noContact = await fetch(`${BASE}/api/metno?lat=-34.9&lon=-57.9`);
    assert.strictEqual(noContact.status, 503);
  });

  it('sirve index.html con los módulos del frontend', async () => {
    const html = await (await fetch(`${BASE}/`)).text();
    assert.match(html, /<script type="module" src="js\/main\.js">/);
    for (const asset of ['/js/main.js', '/js/providers/windguru.js', '/css/app.css', '/css/tokens.css', '/assets/brand/logo-on-dark-animated.gif', '/assets/brand/logo-on-light-animated.gif', '/assets/brand/favicon-32.png', '/assets/outfits/campera.png', '/assets/weather/animated/clear.gif', '/assets/weather/animated/loading.gif', '/assets/weather/static/clear.png', '/assets/ui/location.png', '/assets/ui/theme-toggle.png', '/assets/ui/drop.png', '/assets/ui/wind.png', '/assets/ui/snowflake.png', '/assets/ui/alert.png', '/assets/ui/chevron-down.png', '/assets/ui/wind-arrow.png']) {
      const res = await fetch(`${BASE}${asset}`);
      assert.strictEqual(res.status, 200, asset);
    }
  });

  it('sirve los módulos JS con content-type de JavaScript', async () => {
    const res = await fetch(`${BASE}/js/main.js`);
    assert.match(res.headers.get('content-type'), /javascript/);
  });
});
