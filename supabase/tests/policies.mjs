import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const db = new PGlite();
const alice = '11111111-1111-1111-1111-111111111111';
const bob = '22222222-2222-2222-2222-222222222222';
await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 insert into auth.users values ('${alice}'),('${bob}');
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
 grant usage on schema auth to authenticated,service_role;`);
await db.exec(readFileSync(new URL('../migrations/202612190001_syro.sql', import.meta.url), 'utf8'));
const reserve = "select reserve_media('a',repeat('a',64),49800000,'{}')";
await db.exec('set role service_role');
await assert.rejects(db.exec("select reserve_media('big',repeat('b',64),50000001,'{}')"),/check constraint/);
for(let i=1;i<18;i++)await db.exec("select reserve_media('t"+i+"',lpad(to_hex("+i+"),64,'0'),49800000,'{}')");
await db.exec(reserve);
await db.exec(reserve);
await assert.rejects(db.exec("select reserve_media('b',repeat('b',64),1,'{}')"), /Storage limit/);
await db.exec('update catalog set ready=true');
await db.exec(
  `set role authenticated;set test.uid='${alice}';insert into library(kind,id,value) values('playlist','a','{}')`,
);
for (const statement of [
  reserve,
  'update catalog set published=true',
  'delete from catalog',
  'select budget()',
  'select * from requests',
])
  await assert.rejects(db.exec(statement), /permission denied/);
assert.equal((await db.query('select id from catalog')).rows.length, 0);
await db.exec(`set test.uid='${bob}'`);
assert.equal((await db.query('select * from library')).rows.length, 0);
await assert.rejects(
  db.exec(`insert into library values('${alice}','stats','x','{}')`),
  /row-level security/,
);
await db.exec('set role service_role;update catalog set published=true where length(id)=1;set role authenticated');
assert.equal((await db.query('select id from catalog')).rows.length, 1);
await db.exec('set role service_role');
for (let i = 1; i <= 91; i++)
  assert.equal((await db.query(`select admit('${bob}') as allowed`)).rows[0].allowed, i <= 90);
await db.close();
console.log('RLS, draft visibility, private records, reservations, rate limits passed');
