const lingoDb = require('./games/lingo-db');

console.log(`Lingo SQLite veritabanı hazır: ${lingoDb.DB_PATH}`);
console.log('Kelime yönetimi: http://localhost:3000/lingo-kelimeler');
