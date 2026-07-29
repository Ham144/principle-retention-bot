import { createClient } from '@libsql/client';
const client = createClient({ url: 'file:local.db' });

async function cleanup() {
  // Delete mock threads
  await client.execute(`DELETE FROM threads WHERE id IN ('deofresh', 'obsidian-pantri')`);
  console.log('Mock threads deleted.');

  // Delete unwanted principles (redundant parameter slices and fragments)
  await client.execute(`DELETE FROM principles WHERE id IN (7, 8, 9, 10, 14, 16)`);
  console.log('Mock principles deleted.');
}

cleanup().catch(console.error);
