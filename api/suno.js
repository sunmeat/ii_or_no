const ROOT='https://huggingface.co/datasets/Kukedlc/suno-ai-music-dataset';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parseCSV(text){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted}
  else if(c===','&&!quoted){row.push(field);field=''}
  else if(c==='\n'&&!quoted){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field=''}
  else field+=c;
 }
 if(row.length||field){row.push(field.replace(/\r$/,''));rows.push(row)}
 const header=rows.shift()||[];
 return rows.filter(r=>r.length===header.length).map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]])));
}
function select(rows){
 const unique=new Map();
 for(const r of rows){
  if(!UUID.test(r.id)||r.file_name!=='audio/'+r.id+'.mp3'||r.status!=='complete'||!Number.isFinite(Number(r.duration))||Number(r.duration)<30||/^true$/i.test(r.is_trashed)||!r.title)continue;
  if(!unique.has(r.title))unique.set(r.title,{id:'suno:'+r.id,kind:'ai',title:r.title,artist:'Kukito (Kukedlc)',source:'Suno '+(r.major_model_version||'')+' · Hugging Face · фрагмент до 30 секунд',sourceUrl:ROOT,license:'CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/',audio:ROOT+'/resolve/main/audio/'+r.id+'.mp3',instrumental:/^true$/i.test(r.is_instrumental)});
 }
 const tracks=[...unique.values()];
 for(let i=tracks.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[tracks[i],tracks[j]]=[tracks[j],tracks[i]]}
 return tracks.slice(0,60);
}
module.exports=async function(req,res){
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed'})}
 try{
  const r=await fetch(ROOT+'/raw/main/metadata.csv',{signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Catalog HTTP '+r.status);
  const tracks=select(parseCSV(await r.text()));
  if(!tracks.length)throw Error('Empty catalog');
  res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
  return res.status(200).json(tracks);
 }catch(err){return res.status(502).json({error:'Suno dataset unavailable'})}
};
