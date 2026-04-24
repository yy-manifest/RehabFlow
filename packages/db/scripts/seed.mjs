/**
 * RehabFlow Seed Runner
 * Loads synthetic test data. WARNING: Only for development.
 */
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow';

async function seed() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log('✅ Connected to PostgreSQL');

    const seedsDir = path.resolve(__dirname, '../seeds');
    const files = fs.readdirSync(seedsDir).filter(f => f.endsWith('.sql')).sort();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(seedsDir, file), 'utf8');
      console.log(`🌱 Seeding: ${file}`);

      try {
        await client.query(sql);
        console.log(`✅ Seeded: ${file}`);
      } catch (err) {
        console.error(`❌ Seed failed: ${file}`);
        console.error(err.message);
        // Continue with next seed file
      }
    }

    console.log('\n🎉 Seeding complete.');
  } catch (err) {
    console.error('❌ Seed failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

seed();
