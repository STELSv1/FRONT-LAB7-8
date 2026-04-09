const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');

const app = express();
const PORT = 3000;

// ── Папки для зберігання ──────────────────────────────────────────────────────
const DATA_FILE = path.join(__dirname, 'data', 'inventory.json');
const PHOTOS_DIR = path.join(__dirname, 'data', 'photos');

fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
fs.mkdirSync(PHOTOS_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]');

// ── Helpers ───────────────────────────────────────────────────────────────────
const readDB = () => JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
const writeDB = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

// ── Multer (завантаження фото) ────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: PHOTOS_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${req.params?.id || randomUUID()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── ROUTES ────────────────────────────────────────────────────────────────────

// GET /inventory — всі позиції
app.get('/inventory', (req, res) => {
  res.json(readDB());
});

// GET /inventory/:id — одна позиція
app.get('/inventory/:id', (req, res) => {
  const item = readDB().find(i => i.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Не знайдено' });
  res.json(item);
});

// GET /inventory/:id/photo — фото позиції
app.get('/inventory/:id/photo', (req, res) => {
  const item = readDB().find(i => i.id === req.params.id);
  if (!item || !item.photo) {
    return res.status(404).json({ message: 'Фото не знайдено' });
  }
  const photoPath = path.join(PHOTOS_DIR, item.photo);
  if (!fs.existsSync(photoPath)) {
    return res.status(404).json({ message: 'Файл фото не знайдено' });
  }
  res.sendFile(photoPath);
});

// POST /register — створення нової позиції (multipart/form-data)
app.post('/register', upload.single('photo'), (req, res) => {
  const { inventory_name, description } = req.body;
  if (!inventory_name || !inventory_name.trim()) {
    return res.status(400).json({ message: "Поле 'inventory_name' обов'язкове" });
  }
  const db = readDB();
  const newItem = {
    id: randomUUID(),
    inventory_name: inventory_name.trim(),
    description: description?.trim() || '',
    photo: req.file ? req.file.filename : null,
    createdAt: new Date().toISOString(),
  };
  db.push(newItem);
  writeDB(db);
  res.status(201).json(newItem);
});

// PUT /inventory/:id — оновлення тексту (JSON)
app.put('/inventory/:id', (req, res) => {
  const db = readDB();
  const idx = db.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: 'Не знайдено' });
  const { inventory_name, description } = req.body;
  if (inventory_name) db[idx].inventory_name = inventory_name.trim();
  if (description !== undefined) db[idx].description = description.trim();
  db[idx].updatedAt = new Date().toISOString();
  writeDB(db);
  res.json(db[idx]);
});

// PUT /inventory/:id/photo — оновлення фото (multipart/form-data)
app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => {
  const db = readDB();
  const idx = db.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: 'Не знайдено' });
  if (!req.file) return res.status(400).json({ message: 'Файл не передано' });

  // Видаляємо старе фото якщо є
  if (db[idx].photo) {
    const old = path.join(PHOTOS_DIR, db[idx].photo);
    if (fs.existsSync(old)) fs.unlinkSync(old);
  }

  db[idx].photo = req.file.filename;
  db[idx].updatedAt = new Date().toISOString();
  writeDB(db);
  res.json(db[idx]);
});

// DELETE /inventory/:id — видалення
app.delete('/inventory/:id', (req, res) => {
  const db = readDB();
  const idx = db.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: 'Не знайдено' });

  // Видаляємо фото
  if (db[idx].photo) {
    const photoPath = path.join(PHOTOS_DIR, db[idx].photo);
    if (fs.existsSync(photoPath)) fs.unlinkSync(photoPath);
  }

  db.splice(idx, 1);
  writeDB(db);
  res.json({ message: 'Видалено успішно' });
});

// ── Старт ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅ Сервер запущено: http://localhost:${PORT}`);
  console.log(`   GET  /inventory`);
  console.log(`   GET  /inventory/:id`);
  console.log(`   GET  /inventory/:id/photo`);
  console.log(`   POST /register`);
  console.log(`   PUT  /inventory/:id`);
  console.log(`   PUT  /inventory/:id/photo`);
  console.log(`   DELETE /inventory/:id\n`);
});
