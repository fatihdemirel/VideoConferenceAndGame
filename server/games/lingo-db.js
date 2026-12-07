const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DB_PATH = process.env.LINGO_DB_PATH || path.join(DATA_DIR, 'lingo.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

let Database;
try {
  Database = require('better-sqlite3');
} catch (error) {
  throw new Error("better-sqlite3 paketi bulunamadı. Önce 'npm install' çalıştırın.");
}

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS lingo_words (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT NOT NULL,
    length INTEGER NOT NULL CHECK (length BETWEEN 4 AND 8),
    normalized_word TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_lingo_words_length ON lingo_words(length);
`);

function normalizeWord(value) {
  return String(value || '').trim().toLocaleUpperCase('tr-TR');
}

function validateWord(value, expectedLength = null) {
  const word = normalizeWord(value);
  const length = [...word].length;
  if (!word) return { error: 'Kelime boş olamaz.' };
  if (!/^[A-ZÇĞİÖŞÜ]+$/u.test(word)) return { error: 'Kelime yalnızca Türkçe harflerden oluşmalıdır.' };
  if (length < 4 || length > 8) return { error: 'Kelime 4 ile 8 harf arasında olmalıdır.' };
  if (expectedLength && length !== Number(expectedLength)) return { error: `Kelime tam olarak ${expectedLength} harf olmalıdır.` };
  return { word, length };
}

const insertWord = db.prepare('INSERT INTO lingo_words (word, length, normalized_word) VALUES (?, ?, ?)');
const findWord = db.prepare('SELECT id FROM lingo_words WHERE normalized_word = ?');
const removeWordStatement = db.prepare('DELETE FROM lingo_words WHERE id = ?');

function seedWords(wordsByLength) {
  const seed = db.transaction((source) => {
    Object.entries(source || {}).forEach(([length, words]) => {
      (words || []).forEach((value) => {
        const result = validateWord(value, Number(length));
        if (result.error || findWord.get(result.word)) return;
        insertWord.run(result.word, result.length, result.word);
      });
    });
  });
  seed(wordsByLength);
}

function listWords({ length, search } = {}) {
  let sql = 'SELECT id, word, length, created_at FROM lingo_words WHERE 1 = 1';
  const params = [];
  if ([4, 5, 6, 7, 8].includes(Number(length))) {
    sql += ' AND length = ?';
    params.push(Number(length));
  }
  if (typeof search === 'string' && search.trim()) {
    sql += ' AND normalized_word LIKE ?';
    params.push(`%${normalizeWord(search)}%`);
  }
  sql += ' ORDER BY length ASC, normalized_word ASC';
  return db.prepare(sql).all(...params);
}

function addWord(value) {
  const result = validateWord(value);
  if (result.error) return { ok: false, error: result.error };
  if (findWord.get(result.word)) return { ok: false, error: 'Bu kelime zaten kayıtlı.' };
  const inserted = insertWord.run(result.word, result.length, result.word);
  return { ok: true, word: { id: Number(inserted.lastInsertRowid), word: result.word, length: result.length } };
}

function removeWord(id) {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return false;
  return removeWordStatement.run(numericId).changes > 0;
}

function getWordsByLength(length) {
  const numericLength = Number(length);
  if (![4, 5, 6, 7, 8].includes(numericLength)) return [];
  return db.prepare('SELECT normalized_word AS word FROM lingo_words WHERE length = ? ORDER BY normalized_word').all(numericLength).map((row) => row.word);
}

module.exports = { DB_PATH, normalizeWord, validateWord, seedWords, listWords, addWord, removeWord, getWordsByLength };
