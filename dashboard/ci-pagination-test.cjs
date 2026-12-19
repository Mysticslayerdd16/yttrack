const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const source=readFileSync('dashboard/src/App.jsx','utf8');
const limit=source.match(/const PAGE_SIZE = \d+;/)?.[0];
const fn=source.match(/async function fetchAllById\([\s\S]*?\n}\n/)?.[0];
assert.ok(limit&&fn,'Pagination implementation missing');
const rows=Array.from({length:1503},(_,i)=>({id:String(i+1).padStart(6,'0'),play_count:5}));
async function verify(cap){
 let calls=0;
 const supabase={from(){let after=null,requested=Infinity;return {
   select(){return this;},order(){return this;},limit(n){requested=n;return this;},gt(k,v){after=v;return this;},
   then(resolve){calls++;resolve({data:rows.filter(r=>after===null||r.id>after).slice(0,Math.min(cap,requested)),error:null});}
 };}};
 const fetch=runInNewContext(limit+'\n'+fn+'\nfetchAllById',{supabase});
 const result=await fetch('v2_songs');
 assert.equal(result.length,1503);
 assert.equal(new Set(result.map(r=>r.id)).size,1503);
 assert.equal(result.reduce((s,r)=>s+r.play_count,0),7515);
 assert.ok(calls>1);
}
(async()=>{await verify(1000);await verify(200);console.log('Dashboard pagination preserves all 1503 synthetic tracks beyond row caps');})().catch(e=>{console.error(e);process.exitCode=1;});
