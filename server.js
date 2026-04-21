require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mysql = require('mysql2/promise');
const path = require('path');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const iconv = require('iconv-lite');

const requiredEnvVars = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const missingVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
if (missingVars.length > 0) {
  console.error(`❌ Ошибка: отсутствуют обязательные переменные окружения: ${missingVars.join(', ')}`);
  process.exit(1);
}
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  console.error('❌ В продакшене необходимо задать SESSION_SECRET в .env');
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = process.env.NODE_ENV === 'production' ? '0.0.0.0' : 'localhost';

// 🔹 Пути обновлены под папку public/
const publicDir = path.join(__dirname, 'public');
const uploadDir = path.join(publicDir, 'uploads');

if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, unique + ext);
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

function fixEncoding(str) {
  if (!str) return '';
  try {
    const buf = Buffer.from(str, 'latin1');
    const utf8 = iconv.decode(buf, 'utf8');
    if (utf8 && !utf8.includes('')) return utf8;
  } catch (e) {}
  return str;
}

(async () => {
  try {
    const connection = await pool.getConnection();
    await connection.execute(`CREATE TABLE IF NOT EXISTS categories ( id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(255) NOT NULL ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await connection.execute(`CREATE TABLE IF NOT EXISTS products ( id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(255) NOT NULL, price DECIMAL(10,2) NOT NULL, unit VARCHAR(50) NOT NULL, markup DECIMAL(5,2) DEFAULT 1.0, category_id INT NULL, slug VARCHAR(255) NULL, FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await connection.execute(`CREATE TABLE IF NOT EXISTS product_images ( id INT PRIMARY KEY AUTO_INCREMENT, product_id INT NOT NULL, image_url VARCHAR(500) NOT NULL, filename VARCHAR(255), alt_text VARCHAR(255), is_main BOOLEAN DEFAULT FALSE, sort_order INT DEFAULT 0, mime_type VARCHAR(100), file_size INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE, INDEX idx_product_id (product_id) ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    connection.release();
    console.log('✅ Таблицы MySQL проверены/созданы');
  } catch (err) {
    console.error('❌ Ошибка инициализации таблиц:', err.message);
    process.exit(1);
  }
})();

app.use(cors());
app.use(express.json());

// 🔹 Статика теперь раздаётся ТОЛЬКО из public/
app.use(express.static(publicDir));
app.use('/uploads', express.static(uploadDir));
app.use('/calcs', express.static(path.join(publicDir, 'calcs'), { 
  setHeaders: (res, filePath) => { if (filePath.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript'); } 
}));

app.use(session({ 
  secret: process.env.SESSION_SECRET || 'printing-secret-key', 
  resave: false, 
  saveUninitialized: false, 
  cookie: { maxAge: 24 * 60 * 60 * 1000 } 
}));

const isAdmin = (req, res, next) => {
  if (req.session && req.session.role === 'admin') next();
  else res.status(403).send('Доступ запрещен');
};

app.post('/api/login', async (req, res) => {
  const { login, password } = req.body;
  if (login === 'admin' && password === '1234') { req.session.role = 'admin'; return res.json({ role: 'admin' }); }
  if (login === 'user' && password === '111') { req.session.role = 'user'; return res.json({ role: 'user' }); }
  res.status(401).send('Неверный логин или пароль');
});

app.get('/api/me', (req, res) => res.json({ role: req.session.role || null }));
app.get('/api/logout', (req, res) => { req.session.destroy(); res.redirect('/'); });

// ... (CRUD категории/товары без изменений) ...
app.get('/api/categories', async (req, res) => {
  try { const [rows] = await pool.query('SELECT * FROM categories ORDER BY id'); res.json(rows); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/api/categories', isAdmin, async (req, res) => {
  const { name } = req.body;
  try { const [result] = await pool.query('INSERT INTO categories (name) VALUES (?)', [name]); res.json({ id: result.insertId }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.put('/api/categories/:id', isAdmin, async (req, res) => {
  const { name } = req.body;
  try { await pool.query('UPDATE categories SET name = ? WHERE id = ?', [name, req.params.id]); res.json({ changes: 1 }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/api/categories/:id', isAdmin, async (req, res) => {
  try { await pool.query('DELETE FROM categories WHERE id = ?', [req.params.id]); res.json({ changes: 1 }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.get('/api/products', async (req, res) => {
  try { const [rows] = await pool.query('SELECT * FROM products ORDER BY id DESC'); res.json(rows); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.post('/api/products', isAdmin, async (req, res) => {
  const { name, price, unit, markup, category_id, slug } = req.body;
  try { const [result] = await pool.query(`INSERT INTO products (name, price, unit, markup, category_id, slug) VALUES (?, ?, ?, ?, ?, ?)`, [name, price, unit, markup, category_id, slug]); res.json({ id: result.insertId }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.put('/api/products/:id', isAdmin, async (req, res) => {
  const { name, price, unit, markup, category_id, slug } = req.body;
  try { await pool.query(`UPDATE products SET name = ?, price = ?, unit = ?, markup = ?, category_id = ?, slug = ? WHERE id = ?`, [name, price, unit, markup, category_id, slug, req.params.id]); res.json({ changes: 1 }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});
app.delete('/api/products/:id', isAdmin, async (req, res) => {
  try { await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]); res.json({ changes: 1 }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/products/:id/images', async (req, res) => {
  try { const [rows] = await pool.query('SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order, id', [req.params.id]); res.json(rows); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/products/:id/images', isAdmin, upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Файл не загружен' });
  const { id } = req.params;
  const originalname = fixEncoding(req.file.originalname);
  const { filename, mimetype, size } = req.file;
  const imageUrl = `/uploads/${filename}`;
  try {
    const [existing] = await pool.query('SELECT COUNT(*) as cnt FROM product_images WHERE product_id = ?', [id]);
    const isMain = existing[0].cnt === 0;
    const sortOrder = existing[0].cnt;
    const [result] = await pool.query(`INSERT INTO product_images (product_id, image_url, filename, mime_type, file_size, is_main, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)`, [id, imageUrl, originalname, mimetype, size, isMain, sortOrder]);
    res.json({ id: result.insertId, imageUrl });
  } catch (err) {
    if (req.file && req.file.path) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/images/:id', isAdmin, async (req, res) => {
  try {
    const [image] = await pool.query('SELECT product_id, image_url FROM product_images WHERE id = ?', [req.params.id]);
    if (image.length === 0) return res.status(404).json({ error: 'Изображение не найдено' });
    
    // 🔹 Исправлен путь к файлу для удаления
    const fileName = path.basename(image[0].image_url);
    const filePath = path.join(uploadDir, fileName);
    
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    await pool.query('DELETE FROM product_images WHERE id = ?', [req.params.id]);
    const [remaining] = await pool.query('SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order LIMIT 1', [image[0].product_id]);
    if (remaining.length) await pool.query('UPDATE product_images SET is_main = TRUE WHERE id = ?', [remaining[0].id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put('/api/images/:id', isAdmin, async (req, res) => {
  const { is_main, sort_order, alt_text, filename } = req.body;
  try {
    if (is_main === true) {
      const [img] = await pool.query('SELECT product_id FROM product_images WHERE id = ?', [req.params.id]);
      if (img.length) await pool.query('UPDATE product_images SET is_main = FALSE WHERE product_id = ?', [img[0].product_id]);
    }
    const updates = []; const values = []; 
    if (is_main !== undefined) { updates.push('is_main = ?'); values.push(is_main); }
    if (sort_order !== undefined) { updates.push('sort_order = ?'); values.push(sort_order); }
    if (alt_text !== undefined) { updates.push('alt_text = ?'); values.push(alt_text); }
    if (filename !== undefined) { updates.push('filename = ?'); values.push(fixEncoding(filename)); }
    if (updates.length === 0) return res.status(400).json({ error: 'Нет данных для обновления' });
    values.push(req.params.id);
    await pool.query(`UPDATE product_images SET ${updates.join(', ')} WHERE id = ?`, values);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/sql', isAdmin, async (req, res) => {
  const { query } = req.body;
  if (!query) return res.status(400).json({ success: false, error: 'Запрос пуст' });
  try {
    const [results] = await pool.query(query);
    res.json({ success: true, data: results });
  } catch (err) {
    console.error('❌ Ошибка SQL запроса:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 🔹 Пути к HTML-файлам обновлены на public/
app.get('/admin', isAdmin, (req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
app.get('/', (req, res) => res.sendFile(path.join(publicDir, 'index.html')));

app.listen(PORT, HOST, () => {
  console.log(`🚀 Сервер запущен на http://${HOST}:${PORT}`);
});