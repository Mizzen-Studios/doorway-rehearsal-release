import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('Postgres roles enforce owner writes, capability-only guest snapshots and append-only history',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
    grant usage on schema auth to authenticated, anon;
    create function auth.uid() returns text language sql stable
    as $$ select nullif(current_setting('test.actor',true),'') $$;`);
  for(const f of (await readdir('migrations')).filter(f=>f.endsWith('.sql')).sort())
   await db.exec(await readFile('migrations/'+f,'utf8'));
  const token='1'.repeat(64), stranger='2'.repeat(64);
  const guest=async key=>(await db.query('select * from doorway_guest($1)',[key])).rows;
  const apply=async (id,rev,snapshot)=>(await db.query('select * from doorway_apply($1,$2,$3,$4)',[id,id?null:token,rev,snapshot])).rows[0];
  await db.exec("set role authenticated; set test.actor='owner';");
  const first=await apply(null,0,{plan:'before'});
  await db.exec("set test.actor='other';");
  assert.deepEqual((await db.query('select * from doorway_publications')).rows,[]);
  await assert.rejects(apply(first.venue,1,{plan:'other'}),{code:'40001'});
  await assert.rejects(apply(first.venue,1,null),{code:'40001'});
  await db.exec("set role anon; set test.actor='';");
  await assert.rejects(apply(first.venue,1,null),{code:'42501'});
  await assert.rejects(apply(first.venue,1,{plan:'anonymous'}),{code:'42501'});
  await assert.rejects(db.query('select * from doorway_publications'),{code:'42501'});
  assert.deepEqual((await db.query('select snapshot from doorway_tickets')).rows,[]);
  assert.deepEqual(await guest(stranger),[]);
  assert.deepEqual((await guest(token))[0].snapshot,{plan:'before'});
  assert.deepEqual((await db.query('select snapshot from doorway_tickets')).rows,[]);
  await db.exec("set role authenticated; set test.actor='owner';");
  const second=await apply(first.venue,1,{plan:'after'});
  assert.equal(second.revision,2);
  await assert.rejects(apply(first.venue,1,{plan:'stale'}),{code:'40001'});
  await assert.rejects(db.exec('update doorway_publications set snapshot=null'),{code:'42501'});
  await assert.rejects(db.exec('delete from doorway_publications'),{code:'42501'});
  assert.equal((await db.query('select * from doorway_publications')).rows.length,2);
  await db.exec('set role anon;');
  assert.deepEqual((await guest(token))[0].snapshot,{plan:'after'});
  await db.exec("set role authenticated; set test.actor='owner';");
  assert.equal((await apply(first.venue,2,null)).revision,3);
  assert.deepEqual((await db.query('select revision,snapshot from doorway_publications order by revision')).rows,
   [{revision:1,snapshot:{plan:'before'}},{revision:2,snapshot:{plan:'after'}},{revision:3,snapshot:null}]);
  await assert.rejects(apply(first.venue,3,{plan:'reopen'}),{code:'40001'});
  await db.exec('set role anon;');
  assert.equal((await guest(token))[0].snapshot,null);
 }finally{await db.close();}
});
