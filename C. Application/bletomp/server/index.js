const express = require('express');
const bodyParser = require('body-parser');

const app = express();
app.use(bodyParser.json({ limit: '5mb' }));

app.post('/sync', (req, res) => {
  const data = req.body;
  console.log('Received sync payload:', Array.isArray(data) ? `array(${data.length})` : typeof data);
  // In a real server you'd validate and persist to DB here.
  // For demo respond with success and count
  const count = Array.isArray(data) ? data.length : 1;
  res.json({ ok: true, received: count });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`BLE sync server listening on http://localhost:${PORT}`));
