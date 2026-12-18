// Vercel Node.js function. Key stays on the server.
const BASE='https://api.audius.co/v1';
const QUERIES=['pop','rock','indie','soul','jazz','hip hop','electronic','folk','acoustic','funk','house','r&b'];
const CUTOFF=Date.parse('2022-01-01T00:00:00Z');
const pick=a=>a[Math.floor(Math.random()*a.length)];
function normalize(t){
  if(!t||!t.id||!t.title||!t.user?.name||!t.permalink||!t.permalink.startsWith('/')||t.permalink.startsWith('//'))return null;
  const uploaded=Date.parse(t.created_at);
  if(!Number.isFinite(uploaded)||uploaded>=CUTOFF||t.duration<30||!Number.isFinite(t.duration))return null;
  if(t.is_unlisted||t.is_stream_gated||t.is_ai_generated||t.is_ai_labeled||t.has_current_user_flagged_ai||t.is_api_access_enabled===false||t.is_delete||t.is_available===false)return null;
  if(t.stream_conditions&&Object.keys(t.stream_conditions).length)return null;
  if(/\b(suno|udio|ai.generated|artificial intelligence)\b/i.test([t.title,t.description,t.tags].join(' ')))return null;
  const link=new URL(t.permalink,'https://audius.co');
  if(link.origin!=='https://audius.co')return null;
  return {id:'audius:'+t.id,kind:'human',title:t.title,artist:t.user.name,source:'Audius · опубліковано '+new Date(uploaded).getUTCFullYear()+' (походження визначено орієнтовно)',sourceUrl:link.href,license:t.license||'Audius Open Music License',audio:BASE+'/tracks/'+encodeURIComponent(t.id)+'/stream?app_name=AIOrHuman'};
}
// A bounded, deterministic search catalog: 12 queries × 4 pages, 100 items each.
const PAGES=4,LIMIT=100,TOTAL=QUERIES.length*PAGES;
module.exports=async function(req,res){
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed'})}
 const cursor=Number(req.query?.cursor??0);
 if(!Number.isInteger(cursor)||cursor<0||cursor>=TOTAL)return res.status(400).json({error:'Invalid cursor'});
 const key=process.env.AUDIUS_API_KEY;
 try{
  const url=new URL(BASE+'/tracks/search');
  url.search=new URLSearchParams({query:QUERIES[cursor%QUERIES.length],sort_method:'popular',limit:String(LIMIT),offset:String(Math.floor(cursor/QUERIES.length)*LIMIT),app_name:'AIOrHuman'});
  const response=await fetch(url,{headers:key?{'x-api-key':key}:{},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw Error('Audius HTTP '+response.status);
  const json=await response.json();
  if(!Array.isArray(json.data))throw Error('Invalid response');
  const tracks=[...new Map(json.data.map(normalize).filter(Boolean).map(t=>[t.id,t])).values()];
  res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=600');
  return res.status(200).json({tracks,nextCursor:cursor+1<TOTAL?cursor+1:null,totalPages:TOTAL});
 }catch{return res.status(502).json({error:'Audius unavailable',cursor})}
};
