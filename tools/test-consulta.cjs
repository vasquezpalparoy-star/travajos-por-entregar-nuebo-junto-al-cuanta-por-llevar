const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const {PGlite} = require('@electric-sql/pglite');

(async () => {
 const db = new PGlite();
 const one = '10000000-0000-4000-8000-000000000001';
 const two = '20000000-0000-4000-8000-000000000002';
 const work = '30000000-0000-4000-8000-000000000003';
 const other = '40000000-0000-4000-8000-000000000004';
 await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.pedidos_pendientes(id uuid primary key,user_id uuid,estado text,total numeric,pago numeric,
      items jsonb,nombre text,telefono text,descripcion text,codigo text);
    alter table public.pedidos_pendientes enable row level security;`);
 await db.query('insert into pedidos_pendientes values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[work,one,'pendiente',30,10,JSON.stringify([
    {name:'A4',quantities:['20','30'],captura:'PRIVADO'},
    {name:'A1',quantities:['3']},{name:'Nota privada',quantities:['1']}
 ]),'Nombre privado','999999999','Nota privada','027']);
 await db.query("insert into pedidos_pendientes values($1,$2,'pendiente',300,0,'[]','Otro','999999998','Otra nota','028')",[other,two]);
 await db.exec(fs.readFileSync('database/grafiplot_consulta_trabajo.sql','utf8'));
 await db.exec(fs.readFileSync('database/grafiplot_consulta_nota_cliente.sql','utf8'));
 const own = async user => { await db.exec('reset role; set role authenticated;'); await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]); };
 const manage = async (id, action) => (await db.query('select grafiplot_consulta_gestionar($1,$2) as link',[id,action])).rows[0].link;
 const read = async key => (await db.query('select grafiplot_consulta_leer($1) as job',[key])).rows[0].job;
 const note=async(id,value)=>(await db.query('select grafiplot_consulta_nota($1,$2) as link',[id,value])).rows[0].link;
 await own(one);
 const key = await manage(work,'abrir');
 assert.match(key,/^[0-9a-f]{64}$/); assert.equal(await manage(work,'abrir'),key);
 assert.equal(await note(work,'  Recojo a las 5 p. m.  '),key);
 await assert.rejects(note(work,'x'.repeat(241)),/240/);
 await own(two);
 await assert.rejects(manage(work,'abrir'),/Trabajo no disponible/);
 await assert.rejects(manage(work,'desactivar'),/Trabajo no disponible/);
 await assert.rejects(note(work,'Nota de otro dueño'),/Trabajo no disponible/);
 const otherKey=await manage(other,'abrir'); assert.notEqual(otherKey,key);
 await db.exec("reset role; set role anon; select set_config('request.jwt.claim.sub','',false);");
 await assert.rejects(manage(work,'abrir'),/permission denied/);
 await assert.rejects(note(work,'No permitido'),/permission denied/);
 await assert.rejects(db.query('select token from grafiplot_consulta_private.enlaces'),/permission denied/);
 await assert.rejects(db.query('update pedidos_pendientes set pago=0'),/permission denied/);
 assert.equal(await read('027'),null);
 assert.equal(await read('0'.repeat(64)),null);
 const snapshot = await read(key);
 assert.deepEqual(snapshot,{estado:'Pendiente de recojo',total:30,abono:10,saldo:20,nota_cliente:'Recojo a las 5 p. m.',
    detalle:[{formato:'A1',cantidad:3},{formato:'A4',cantidad:50}]});
 assert.equal((await read(otherKey)).saldo,300);
 assert.equal(Object.prototype.hasOwnProperty.call(await read(otherKey),'nota_cliente'),false);
 const html = fs.readFileSync('consulta.html','utf8');
 const client = fs.readFileSync('consulta.js','utf8');
 async function view(token, data) {
   const dom=new JSDOM(html,{url:'https://example.test/consulta.html#'+token});
   const {document,location}=dom.window;
   const fetch=async (endpoint,options)=>{
     assert.match(endpoint,/grafiplot_consulta_leer$/);
     assert.equal(options.credentials,'omit'); assert.equal(JSON.parse(options.body).p_token,token);
     return {ok:true,json:async()=>data};
   };
   await vm.runInNewContext(client,{location,document,fetch});
   return document;
 }
 const doc=await view(key,snapshot);
 assert.equal(doc.querySelector('#saldo').textContent,'S/ 20.00');
 assert.equal(doc.querySelector('#detalle').hidden,false);
 assert.equal(doc.querySelector('#nota-texto').textContent,'Recojo a las 5 p. m.');
 assert.equal((await view(key,{...snapshot,nota_cliente:''})).querySelector('#nota-cliente').hidden,true);
 assert.equal((await view(key,{...snapshot,nota_cliente:'<img src=x>'})).querySelector('#nota-texto').querySelector('img'),null);
 assert.equal(doc.querySelectorAll('button,input,form,[contenteditable]').length,0);
 assert.equal((await view(key,null)).querySelector('#detalle').hidden,true);
 assert.match((await view('027',null)).querySelector('#mensaje').textContent,/no está disponible/);
 await db.exec('reset role;');
 await db.query("update pedidos_pendientes set pago=total,estado='recogido' where id=$1",[work]);
 await db.exec("set role anon;");
 assert.equal((await read(key)).estado,'Recogido'); assert.equal((await read(key)).saldo,0);
 await own(one); await note(work,'');
 assert.equal(Object.prototype.hasOwnProperty.call(await read(key),'nota_cliente'),false);
 await manage(work,'desactivar');
 await db.exec("reset role; set role anon;");
 assert.equal(await read(key),null); assert.equal((await read(otherKey)).saldo,300);
 await own(one); const rotated=await manage(work,'abrir'); assert.notEqual(rotated,key);
 await db.exec('reset role;');
 await db.query('delete from pedidos_pendientes where id=$1',[work]);
 assert.equal(await read(rotated),null);
 await db.close();
 console.log('PASS: acceso solo por enlace, aislamiento por dueño, saldos, recojo, revocación y vista de solo lectura.');
})().catch(e=>{ console.error(e); process.exit(1); });
