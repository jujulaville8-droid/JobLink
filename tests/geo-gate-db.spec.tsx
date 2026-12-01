// @vitest-environment node
import { afterAll, beforeAll, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
const db = new PGlite()
const old = '11111111-1111-4111-8111-111111111111'
const gated = '22222222-2222-4222-8222-222222222222'
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role', true) $$;
    SET test.role = 'service_role';
    CREATE TABLE users(id uuid PRIMARY KEY);
    CREATE TABLE seeker_profiles(id uuid PRIMARY KEY, user_id uuid REFERENCES users(id));
    CREATE TABLE seeker_verifications(seeker_id uuid, status text, verified_until date);
    CREATE TABLE applications(id uuid DEFAULT gen_random_uuid(), seeker_id uuid REFERENCES seeker_profiles(id));
    INSERT INTO users VALUES ('${old}'); INSERT INTO seeker_profiles VALUES ('${old}', '${old}');`)
  await db.exec(readFileSync('supabase/migrations/20261201000000_geo_gate_applications.sql', 'utf8'))
  await db.exec(`INSERT INTO users VALUES ('${gated}'); SELECT capture_geo_signup_country('${gated}', 'PK');
    INSERT INTO seeker_profiles(id,user_id,signup_country) VALUES ('${gated}','${gated}','US');`)
})
afterAll(async () => { await db.close() })
it('keeps old profiles grandfathered and preserves the first server country', async () => {
  await db.exec(`INSERT INTO applications(seeker_id) VALUES ('${old}'); SELECT capture_geo_signup_country('${gated}','US');`)
  expect((await db.query('SELECT signup_country FROM seeker_profiles WHERE id = $1', [gated])).rows[0]).toEqual({ signup_country: 'PK' })
})
it('blocks even service-role application inserts until paid or verified', async () => {
  await expect(db.exec(`INSERT INTO applications(seeker_id) VALUES ('${gated}')`)).rejects.toThrow('GEO_GATE_PAYMENT_REQUIRED')
  await db.exec(`INSERT INTO seeker_verifications VALUES ('${gated}','approved',current_date + 10);
    INSERT INTO applications(seeker_id) VALUES ('${gated}');
    UPDATE seeker_verifications SET verified_until = current_date - 10;`)
  await expect(db.exec(`INSERT INTO applications(seeker_id) VALUES ('${gated}')`)).rejects.toThrow('GEO_GATE_PAYMENT_REQUIRED')
  await db.exec(`UPDATE seeker_profiles SET geo_gate_paid_at = now(), geo_gate_payment_session_id = 'cs_live_paid' WHERE id = '${gated}';
    INSERT INTO applications(seeker_id) VALUES ('${gated}');`)
})
it('does not let browser writes change country, payment or ownership', async () => {
  await db.exec(`SET test.role = 'authenticated'`)
  for (const change of ["signup_country = 'US'", "geo_gate_paid_at = now()", `user_id = '${old}'`]) {
    await expect(db.exec(`UPDATE seeker_profiles SET ${change} WHERE id = '${gated}'`)).rejects.toThrow('server managed')
  }
  await db.exec(`SET test.role = 'service_role'`)
})
it('allows newly captured non-gated and unknown countries', async () => {
  for (const [id, country] of [
    ['33333333-3333-4333-8333-333333333333', 'AG'],
    ['44444444-4444-4444-8444-444444444444', null],
  ]) {
    await db.query('INSERT INTO users VALUES ($1)', [id])
    await db.query('SELECT capture_geo_signup_country($1, $2)', [id, country])
    await db.query('INSERT INTO seeker_profiles(id,user_id) VALUES ($1,$1)', [id])
    await db.query('INSERT INTO applications(seeker_id) VALUES ($1)', [id])
  }
})
it('denies browser execution of the capture RPC and access to private captures', async () => {
  await db.exec('SET ROLE authenticated')
  await expect(db.query('SELECT capture_geo_signup_country($1, $2)', [gated, 'US'])).rejects.toThrow('permission denied')
  await expect(db.query('SELECT * FROM geo_signup_captures')).rejects.toThrow('permission denied')
  await db.exec('RESET ROLE')
})
