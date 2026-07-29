import { createClient } from '@libsql/client';
const client = createClient({ url: 'file:local.db' });

async function check() {
  const threads = await client.execute('SELECT * FROM threads');
  console.log('THREADS:');
  console.table(threads.rows);

  const principles = await client.execute('SELECT * FROM principles');
  console.log('PRINCIPLES:');
  console.table(principles.rows);
}

check().catch(console.error);
