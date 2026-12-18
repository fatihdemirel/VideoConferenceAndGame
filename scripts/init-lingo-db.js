const lingoDb = require('../server/games/lingo-db');

const counts = lingoDb.wordCounts();
console.log(`Lingo SQLite veritabanı hazır: ${lingoDb.DB_PATH}`);
console.log(`Kelime sayıları: 4=${counts[4]} 5=${counts[5]} 6=${counts[6]} 7=${counts[7]} 8=${counts[8]} toplam=${counts.total}`);
console.log('Kelime yönetimi: http://localhost:3000/lingo-kelimeler');
