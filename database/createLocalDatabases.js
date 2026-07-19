require('dotenv').config();
const { Client } = require('pg');

async function createDatabase(client, name) {
  const result = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (result.rowCount === 0) {
    if (name === 'griv') await client.query('CREATE DATABASE "griv"');
    if (name === 'griv_test') await client.query('CREATE DATABASE "griv_test"');
  }
}

async function main() {
  const adminUrl = new URL(process.env.DATABASE_URL);
  adminUrl.pathname = '/postgres';
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  await createDatabase(client, 'griv');
  await createDatabase(client, 'griv_test');
  await client.end();
  console.warn('Development and test databases are ready.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
