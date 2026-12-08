const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

const DATA_DIR = path.join(__dirname, 'data');
const PERSONNEL_FILE = path.join(DATA_DIR, 'personnel.csv');

// Helper to read CSV
const readCSV = (filePath) => {
  if (!fs.existsSync(filePath)) return [];
  const fileContent = fs.readFileSync(filePath, 'utf8');
  return parse(fileContent, {
    columns: true,
    skip_empty_lines: true
  });
};

// Helper to write CSV
const writeCSV = (filePath, data) => {
  const output = stringify(data, {
    header: true
  });
  fs.writeFileSync(filePath, output);
};

// --- Routes ---

// Get all personnel
app.get('/api/personnel', (req, res) => {
  try {
    const data = readCSV(PERSONNEL_FILE);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add personnel
app.post('/api/personnel', (req, res) => {
  try {
    const newItem = req.body;
    const data = readCSV(PERSONNEL_FILE);
    // Basic validation or ID generation could go here
    newItem.id = newItem.id || `p${Date.now()}`;
    data.push(newItem);
    writeCSV(PERSONNEL_FILE, data);
    res.json(newItem);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update personnel
app.put('/api/personnel/:id', (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    let data = readCSV(PERSONNEL_FILE);
    const index = data.findIndex(p => p.id === id);
    
    if (index !== -1) {
      data[index] = { ...data[index], ...updates };
      writeCSV(PERSONNEL_FILE, data);
      res.json(data[index]);
    } else {
      res.status(404).json({ error: 'Personnel not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete personnel
app.delete('/api/personnel/:id', (req, res) => {
  try {
    const { id } = req.params;
    let data = readCSV(PERSONNEL_FILE);
    const filteredData = data.filter(p => p.id !== id);
    
    if (data.length !== filteredData.length) {
      writeCSV(PERSONNEL_FILE, filteredData);
      res.json({ message: 'Deleted successfully' });
    } else {
      res.status(404).json({ error: 'Personnel not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
