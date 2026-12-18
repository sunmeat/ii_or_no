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
  return {id:'audius:'+t.id,kind:'human',title:t.title,artist:t.user.name,source:'Audius · опубликовано '+new Date(uploaded).getUTCFullYear()+' (эвристика происхождения)',sourceUrl:link.href,license:t.license||'Audius Open Music License',audio:BASE+'/tracks/'+encodeURIComponent(t.id)+'/stream?app_name=AIOrHuman'};
}
module.exports=async function(req,res){
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed'})}
  const key=process.env.AUDIUS_API_KEY;
  const q=QUERIES.slice().sort(()=>Math.random()-.5).slice(0,4);
  const results=await Promise.allSettled(q.map(async query=>{
    const url=new URL(BASE+'/tracks/search');
    url.search=new URLSearchParams({query,sort_method:'popular',limit:'100',offset:String(pick([0,50,100,150])),app_name:'AIOrHuman'});
    const response=await fetch(url,{headers:key?{'x-api-key':key}:{},signal:AbortSignal.timeout(7000)});
    if(!response.ok)throw Error('Audius HTTP '+response.status);
    const json=await response.json();
    return Array.isArray(json.data)?json.data.map(normalize).filter(Boolean):[];
  }));
  const unique=new Map();
  for(const result of results)if(result.status==='fulfilled')for(const track of result.value)unique.set(track.id,track);
  if(results.every(x=>x.status==='rejected'))return res.status(502).json({error:'Audius unavailable'});
  res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
  return res.status(200).json([...unique.values()].sort(()=>Math.random()-.5).slice(0,60));
};
