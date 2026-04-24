/**
 * RehabFlow DB Reset — Drop all and re-migrate + seed
 * WARNING: Destroys all data. Development only.
 */
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://rehabflow:rehabflow_dev@localhost:5432/rehabflow';

async function reset() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log('🔴 Dropping all tables...');

    await client.query(`
      DO $$ DECLARE r RECORD;
      BEGIN
        FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
          EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
        END LOOP;
      END $$;
    `);

    // Drop custom types
    await client.query(`
      DO $$ DECLARE r RECORD;
      BEGIN
        FOR r IN (SELECT typname FROM pg_type WHERE typtype = 'e' AND typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')) LOOP
          EXECUTE 'DROP TYPE IF EXISTS ' || quote_ident(r.typname) || ' CASCADE';
        END LOOP;
      END $$;
    `);

    console.log('✅ All tables and types dropped');
    await client.end();

    // Re-migrate
    console.log('\n🔄 Running migrations...');
    execSync('node scripts/migrate.mjs', { cwd: path.resolve(__dirname, '..'), stdio: 'inherit' });

    // Re-seed
    console.log('\n🌱 Running seeds...');
    execSync('node scripts/seed.mjs', { cwd: path.resolve(__dirname, '..'), stdio: 'inherit' });

    console.log('\n🎉 Database reset complete.');
  } catch (err) {
    console.error('❌ Reset failed:', err.message);
    process.exit(1);
  }
}

reset();
