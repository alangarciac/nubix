const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.static(__dirname));

app.get('/api/windguru', async (req, res) => {
  const spotId = String(req.query.spotId || '').trim();
  const model = String(req.query.model || 'gfs').trim();
  const vars = String(req.query.vars || 'TMP,RH,LCLD,MCLD,HCLD,APCP1,APCP').trim();
  const tz = String(req.query.tz || '-3').trim();

  if (!spotId) {
    res.status(400).send('Missing required query parameter: spotId');
    return;
  }

  const upstreamParams = new URLSearchParams({
    s: spotId,
    m: model,
    v: vars,
    tz
  });

  try {
    const upstreamRes = await fetch(`https://micro.windguru.cz/?${upstreamParams.toString()}`, {
      headers: {
        'User-Agent': 'clima-windguru-proxy/1.0'
      }
    });

    if (!upstreamRes.ok) {
      const body = await upstreamRes.text();
      res.status(upstreamRes.status).send(body || 'Windguru upstream error');
      return;
    }

    const text = await upstreamRes.text();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(text);
  } catch (error) {
    res.status(502).send('Failed to fetch Windguru data');
  }
});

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
