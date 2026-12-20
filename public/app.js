const CATEGORIES=['Electronics','Books & stationery','Bags','Accessories','Keys','Clothing','Other'];
const ROOT='/.netlify/functions/reports';
const $=id=>document.getElementById(id);
const search=$('search-form'), form=$('report-form');
let view='browse', kind='Lost', selectedId=null, currentDetail=null, previewUrl=null, lastList='', requestNumber=0, posting=false, filters=new URLSearchParams({status:'Open'});
const node=(tag,text,cls)=>{let e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const link=(label,href,cls)=>{let a=node('a',label,cls);a.href=href;return a;};
const photoUrl=id=>ROOT+'?action=photo&id='+encodeURIComponent(id);
function image(item){if(!item.has_photo)return append(node('div',null,'photo-placeholder'),node('span','◇'),node('small','No photo available'));let i=node('img');i.src=photoUrl(item.id);i.alt='Photo of '+item.name;i.loading='lazy';return i;}
function msg(text,error=false){let e=$('message');e.textContent=text;e.className=error?'error':'notice';e.hidden=!text;}
async function api(action,params={},data){
 const u=new URL(ROOT,location.origin);u.searchParams.set('action',action);for(const [key,val] of Object.entries(params))u.searchParams.set(key,val);
 const res=await fetch(u,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
 const result=await res.json().catch(()=>({error:'Unable to connect. Try again.'}));
 if(!res.ok)throw new Error(result.error||'Request failed.');return result;
}
for(const category of CATEGORIES){$('search-category').append(node('option',category));$('report-category').append(node('option',category));}
function makeCard(item){
 const card=node('article',null,'item-card'),pic=link(null,'#item/'+item.id,'photo-wrap');
 append(pic,image(item),node('span',item.kind,'tag '+item.kind.toLowerCase()));if(item.status==='Collected')pic.append(node('span','Collected','tag collected'));
 const content=node('div',null,'card-body');
 append(content,node('p',item.category,'small-label'),node('h3',item.name),node('p',item.kind+' on '+item.event_date,'meta'),node('p',(item.kind==='Found'?'Found at: ':'Last seen at: ')+item.location,'meta'));
 if(item.kind==='Found'&&item.status==='Open')append(content,append(node('div',null,'pickup'),node('small','COLLECT FROM'),node('strong',item.collection_point)));
 if(item.status==='Collected')content.append(node('p','Already collected','pickup'));
 content.append(link('View details →','#item/'+item.id,'button tertiary'));
 return append(card,pic,content);
}
async function loadList(force=false){
 const seq=++requestNumber;
 try {
   const data=await api('list',Object.fromEntries(filters));
   if(view!=='browse'||seq!==requestNumber)return;
   const fingerprint=JSON.stringify(data);
   if(!force&&fingerprint===lastList)return;
   lastList=fingerprint;
   for(const k of ['lost','found','collected'])$(k+'-count').textContent=data.stats[k];
   $('results').textContent=data.reports.length+(data.reports.length===200?'+':'')+' results';
   const cards=$('cards');cards.replaceChildren();
   if(!data.reports.length)cards.append(append(node('div',null,'empty'),node('span','⌕','empty-symbol'),node('h3',data.stats.total?'No matching items':'No reports yet'),node('p',data.stats.total?'Try changing your search or filters.':'Be the first to report something lost or found.'),link('Report a found item','#found','button secondary')));
   else for(const item of data.reports)cards.append(makeCard(item));
   cards.setAttribute('aria-busy','false');
 }catch(e){if(view==='browse'&&seq===requestNumber){$('cards').setAttribute('aria-busy','false');if(!lastList)$('cards').replaceChildren(append(node('div',null,'empty'),node('h3','Unable to load reports'),node('p',e.message))); else msg(e.message,true);}}
}
search.addEventListener('submit',e=>{e.preventDefault();filters=new URLSearchParams(new FormData(search));loadList(true);});
search.addEventListener('reset',()=>{setTimeout(()=>{filters=new URLSearchParams(new FormData(search));loadList(true);},0);});
function resetPhoto(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').hidden=true;$('preview-image').removeAttribute('src');$('file-name').textContent='';}
$('photo').addEventListener('change',()=>{resetPhoto();const file=$('photo').files[0];if(file){previewUrl=URL.createObjectURL(file);$('preview-image').src=previewUrl;$('preview').hidden=false;$('file-name').textContent=file.name;}});
async function compress(file){
 if(!file)return null;if(file.size>15*1024*1024)throw new Error('Choose a photo smaller than 15 MB.');
 const u=URL.createObjectURL(file);
 try {const pic=new Image();pic.src=u;await pic.decode();if(!pic.naturalWidth||!pic.naturalHeight)throw new Error('Invalid image.');
 const canvas=document.createElement('canvas'), scale=Math.min(1,1200/Math.max(pic.naturalWidth,pic.naturalHeight));canvas.width=Math.max(1,Math.round(pic.naturalWidth*scale));canvas.height=Math.max(1,Math.round(pic.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(pic,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',.72).split(',')[1];
 }finally{URL.revokeObjectURL(u);}
}
function showForm(newKind){
 view='report';kind=newKind;selectedId=null;for(const id of ['browse-view','detail-view'])$(id).hidden=true;$('report-view').hidden=false;
 form.reset();resetPhoto();$('form-error').hidden=true;const found=kind==='Found';$('report-tag').textContent=kind;$('report-tag').className='tag '+kind.toLowerCase();$('report-heading').textContent='Report a '+kind.toLowerCase()+' item';$('report-instructions').textContent=found?'Upload the item photo and tell students where they can collect it.':'Share where the item was last seen. An old photo is helpful if you have one.';$('date-label').textContent=found?'Date found':'Date lost';$('location-label').textContent=found?'Location found':'Last seen location';$('photo-optional').textContent=found?'':'(optional)';$('photo').required=found;$('collection-section').hidden=!found;form.elements.collection_point.required=found;const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());form.elements.event_date.max=today;form.elements.event_date.value=today;$('publish').textContent='Publish '+kind.toLowerCase()+' report';
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(posting)return;posting=true;const button=$('publish'),error=$('form-error');button.disabled=true;button.textContent='Publishing…';error.hidden=true;
 try{const fields=Object.fromEntries(new FormData(form));fields.kind=kind;fields.privacy_ack=form.elements.privacy_ack.checked;fields.photo=await compress($('photo').files[0]);const result=await api('create',{},fields);location.hash='item/'+result.id;msg('Report published successfully.');}
 catch(e){error.textContent=e.message;error.hidden=false;}
 finally{posting=false;button.disabled=false;button.textContent='Publish '+kind.toLowerCase()+' report';}
});
function staffForm(item,action,label){
 const f=node('form'), input=node('input');input.type='password';input.required=true;input.autocomplete='current-password';const button=node('button',label,'button '+(action==='remove'?'danger':'primary'));button.type='submit';append(f,append(node('label','Staff password'),input),button);
 f.addEventListener('submit',async e=>{e.preventDefault();if(action==='remove'&&!confirm('Permanently remove this report?'))return;button.disabled=true;
 try{await api(action,{id:item.id},{pin:input.value});input.value='';if(action==='remove'){location.hash='browse';msg('Report removed.');}else{await loadDetail(true);msg('Report marked as collected.');}}
 catch(e){msg(e.message,true);}finally{button.disabled=false;}});return f;
}
function renderDetail(item){
 const photo=append(node('section',null,'panel detail-photo'),image(item));const content=node('section',null,'panel detail-content');
 append(content,append(node('div',null,'actions'),node('span',item.kind,'tag '+item.kind.toLowerCase()),node('span',item.status,'muted')),node('p',item.category,'small-label'),node('h1',item.name));
 const dl=node('dl');append(dl,node('dt',item.kind==='Found'?'Date found':'Date lost'),node('dd',item.event_date),node('dt',item.kind==='Found'?'Found at':'Last seen at'),node('dd',item.location));append(content,dl,node('h3','Description'),node('p',item.description||'No additional description.','description'));
 if(item.status==='Collected')content.append(append(node('div',null,'pickup'),node('strong','Already collected')));
 else if(item.kind==='Found')content.append(append(node('div',null,'pickup big'),node('small','COLLECT YOUR ITEM FROM'),node('strong',item.collection_point),node('p','Visit this campus collection point and verify ownership with staff.')));
 else {const a=link('Search found items','#browse','button secondary');a.addEventListener('click',()=>{search.elements.kind.value='Found';search.elements.q.value=item.name;filters=new URLSearchParams(new FormData(search));});content.append(append(node('div',null,'pickup big lost-pickup'),node('strong','Still missing'),node('p','Check found reports for this item.'),a));}
 const details=node('details',null,'staff');details.append(node('summary','Campus staff controls'));if(item.status==='Open')details.append(staffForm(item,'collect','Mark collected'));details.append(staffForm(item,'remove','Remove report'));content.append(details);
 $('detail-content').replaceChildren(append(node('div',null,'detail-grid'),photo,content));
}
async function loadDetail(force=false){
 const id=selectedId;try{const item=await api('detail',{id});if(view!=='detail'||id!==selectedId)return;if(!force&&JSON.stringify(item)===currentDetail)return;if(!force&&$('detail-content').querySelector('details[open]'))return;currentDetail=JSON.stringify(item);renderDetail(item);}catch(e){if(view==='detail'&&id===selectedId){$('detail-content').replaceChildren(append(node('section',null,'panel'),node('h1',e.message),link('Browse items','#browse','button secondary')));}}
}
function route(){
 const hash=location.hash.slice(1);requestNumber++;msg('');
 if(hash==='lost'||hash==='found'){showForm(hash==='lost'?'Lost':'Found');}
 else if(/^item\/\d+$/.test(hash)){view='detail';selectedId=hash.split('/')[1];currentDetail=null;$('browse-view').hidden=true;$('report-view').hidden=true;$('detail-view').hidden=false;$('detail-content').textContent='Loading item…';loadDetail(true);}
 else{view='browse';selectedId=null;$('browse-view').hidden=false;$('report-view').hidden=true;$('detail-view').hidden=true;loadList(true);}
 window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);route();
let pollBusy=false;
async function refresh(){if(document.hidden||pollBusy)return;pollBusy=true;try{if(view==='browse')await loadList();else if(view==='detail'&&!$('detail-content').querySelector('details[open]'))await loadDetail();}finally{pollBusy=false;}}
setInterval(refresh,60000);document.addEventListener('visibilitychange',refresh);
let installPrompt;window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('install-app').hidden=false;});
$('install-app').addEventListener('click',async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('install-app').hidden=true;}});
window.addEventListener('appinstalled',()=>$('install-app').hidden=true);
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('/service-worker.js').catch(console.warn);
