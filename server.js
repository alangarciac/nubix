'use strict';

const express = require('express');
const path = require('path');
const windguru = require('./services/windguru');
const {
  createMetNoService,
  MissingContactError,
  InvalidCoordinatesError
} = require('./services/metno');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const metno = createMetNoService();

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/api/windguru', async (req, res) => {
  const spotId = String(req.query.spotId || '').trim();
  const tz = String(req.query.tz || '-3').trim();

  if (!spotId) {
    res.status(400).send('Missing required query parameter: spotId');
    return;
  }

  try {
    const text = await windguru.getForecastText(spotId, tz);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(text);
  } catch (err) {
    res.status(502).send(err.message || 'Failed to fetch Windguru data');
  }
});

app.get('/api/forecast', async (req, res) => {
  const spotId = String(req.query.spotId || '').trim();
  const tz = String(req.query.tz || '-3').trim();

  if (!spotId) {
    res.status(400).send('Missing required query parameter: spotId');
    return;
  }

  try {
    const hourly = await windguru.getHourlyForecast(spotId, tz);
    res.json({ source: 'windguru', spotId, tz, hourly });
  } catch (err) {
    res.status(502).send(err.message || 'Failed to fetch Windguru data');
  }
});

app.get('/api/metno', async (req, res) => {
  try {
    res.json(await metno.getForecast(req.query.lat, req.query.lon));
  } catch (err) {
    if (err instanceof InvalidCoordinatesError) {
      res.status(400).send(err.message);
    } else if (err instanceof MissingContactError) {
      res.status(503).send(err.message);
    } else {
      res.status(502).send(err.message || 'Failed to fetch MET Norway data');
    }
  }
});

app.use(express.static(__dirname));

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const server = app.listen(PORT, () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nEl puerto ${PORT} ya está en uso.`);
    console.error('Cierra el otro proceso o usa: kill $(lsof -t -i:' + PORT + ')\n');
  } else {
    console.error('Error del servidor:', err.message);
  }
  process.exit(1);
});
