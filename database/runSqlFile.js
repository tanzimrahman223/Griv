const fs = require('fs/promises');
const path = require('path');
const pool = require('../config/database');

async function runSqlFile(relativePath) {
  const sql = await fs.readFile(path.join(__dirname, relativePath), 'utf8');
  await pool.query(sql);
}

module.exports = runSqlFile;
