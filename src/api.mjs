import { createHmac, timingSafeEqual } from 'node:crypto';
import jpeg from 'jpeg-js';

export const CATEGORIES = ['Electronics','Books & stationery','Bags','Accessories','Keys','Clothing','Other'];
const fields = "id,kind,name,category,event_date::text AS event_date,location,collection_point,description,status,photo IS NOT NULL AS has_photo";
const MAX_BODY = 1500000;
class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
const reject = (status,message) => { throw new HttpError(status,message); };
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const text = (v) => typeof v === 'string' ? v.trim() : '';
const personal = (v) => /[^\s@]+@[^\s@]+\.[^\s@]+|(?:\+?\d[\s().-]*){10,15}/.test(v);
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function cleanPhoto(value) {
  if (!value) return null;
  if (typeof value !== 'string' || value.length > 1350000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) reject(400,'Invalid image. Choose another item photo.');
  try {
    const data = Buffer.from(value, 'base64');
    if (data.length > 1000000 || data[0] !== 0xff || data[1] !== 0xd8) throw new Error();
    const decoded = jpeg.decode(data,{useTArray:true,maxResolutionInMP:3,maxMemoryUsageInMB:64});
    if (decoded.width > 1600 || decoded.height > 1600) throw new Error();
    const clean = jpeg.encode({data:decoded.data,width:decoded.width,height:decoded.height},75).data;
    if (clean.length > 1000000) throw new Error();
    return Buffer.from(clean).toString('base64');
  } catch (_) { reject(400,'Invalid or oversized photo. Choose another image.'); }
}
async function body(request){
  if (!request.headers.get('content-type')?.startsWith('application/json')) reject(415,'JSON required.');
  const length=Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY) reject(413,'Photo too large.');
  const reader=request.body?.getReader();
  if (!reader) reject(400,'Missing request data.');
  let total=0;const chunks=[];
  while (true) {
    const {done,value}=await reader.read();
    if (done) break;
    total+=value.byteLength;
    if(total>MAX_BODY){await reader.cancel();reject(413,'Photo too large.');}
    chunks.push(value);
  }
  try {const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!result||typeof result !== 'object'||Array.isArray(result)) throw new Error();return result;}
  catch (_) {reject(400,'Invalid request data.');}
}
function validate(data){
  const kind=text(data.kind), name=text(data.name), category=text(data.category), eventDate=text(data.event_date), location=text(data.location);
  const collection=kind==='Found'?text(data.collection_point):'', description=text(data.description);
  if (!['Lost','Found'].includes(kind)||!name||name.length>100||!CATEGORIES.includes(category)||!location||location.length>120||collection.length>120||description.length>400) reject(400,'Check the required item fields.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) reject(400,'Choose a valid date.');
  const parsed=new Date(eventDate+'T00:00:00Z');
  if (Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,10)!==eventDate||eventDate>today()) reject(400,'Choose a valid date that is not in the future.');
  if ([name,location,collection,description].some(personal)) reject(400,'Do not post phone numbers or email addresses.');
  if (data.privacy_ack !== true) reject(400,'Confirm your report and photo do not contain personal details.');
  if (kind==='Found'&&!collection) reject(400,'Enter the campus collection point.');
  const photo=cleanPhoto(data.photo);
  if (kind==='Found'&&!photo) reject(400,'A found item photo is required.');
  return [kind,name,category,eventDate,location,collection,description,photo];
}
async function throttle(query,context,pin,action,limit,minutes) {
  const key=createHmac('sha256',pin).update(action+':'+(context.ip||'local')).digest('hex');
  const bucket=Math.floor(Date.now()/(minutes*60000));
  const [row]=await query('INSERT INTO rate_limits(key,bucket) VALUES ($1,$2) ON CONFLICT(key,bucket) DO UPDATE SET attempts=rate_limits.attempts+1 RETURNING attempts',[key,bucket]);
  if (row.attempts > limit) reject(429,'Too many requests. Try again later.');
  // Expired counters are tiny and do not contain raw addresses.
  await query('DELETE FROM rate_limits WHERE bucket < $1 AND key=$2',[bucket-2,key]);
}
export function createHandler(query,{staffPin=()=>process.env.STAFF_PIN}={}) {
  return async function handler(request,context={}){
    try {
      const url=new URL(request.url), action=url.searchParams.get('action')||'list';
      const rawId=url.searchParams.get('id')||'';
      const id=/^[1-9]\d{0,9}$/.test(rawId) && Number(rawId)<=2147483647 ? Number(rawId) : null;
      if (request.method==='GET') {
        if (action==='list') {
          const type=url.searchParams.get('kind')||'All', category=url.searchParams.get('category')||'All', status=url.searchParams.get('status')||'Open', date=url.searchParams.get('date')||'', q=text(url.searchParams.get('q')).slice(0,150);
          const rows=await query("SELECT "+fields+" FROM reports WHERE ($1='All' OR kind=$1) AND ($2='All' OR category=$2) AND ($3='All' OR status=$3) AND ($4='' OR event_date::text=$4) AND position(lower($5) in lower(concat_ws(' ',name,category,location,collection_point,description)))>0 ORDER BY id DESC LIMIT 200",[type,category,status,date,q]);
          const [stats]=await query("SELECT count(*) FILTER(WHERE kind='Lost' AND status='Open')::int AS lost,count(*) FILTER(WHERE kind='Found' AND status='Open')::int AS found,count(*) FILTER(WHERE status='Collected')::int AS collected,count(*)::int AS total FROM reports",[]);
          return json({reports:rows,stats});
        }
        if (action==='detail'&&id) {
          const [row]=await query('SELECT '+fields+' FROM reports WHERE id=$1',[id]);
          return row?json(row):json({error:'Report not found.'},404);
        }
        if (action==='photo'&&id) {
          const [row]=await query("SELECT encode(photo,'base64') AS data FROM reports WHERE id=$1 AND photo IS NOT NULL",[id]);
          return row?new Response(Buffer.from(row.data,'base64'),{headers:{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}}):json({error:'Photo not found.'},404);
        }
        return json({error:'Not found.'},404);
      }
      if (request.method!=='POST') return json({error:'Method not allowed.'},405);
      if (request.headers.get('origin') && request.headers.get('origin')!==url.origin) reject(403,'Open the CampusFind website to submit.');
      const pin=staffPin();
      if (typeof pin!=='string'||pin.length<12) reject(503,'The site administrator must configure a private STAFF_PIN of at least 12 characters.');
      if (!['create','collect','remove'].includes(action)) return json({error:'Not found.'},404);
      if (action==='create') {
        const data=await body(request), values=validate(data);
        await throttle(query,context,pin,'post',10,10);
        const [row]=await query("INSERT INTO reports(kind,name,category,event_date,location,collection_point,description,photo) VALUES($1,$2,$3,$4,$5,$6,$7,decode($8,'base64')) RETURNING id",values);
        return json({id:row.id},201);
      }
      if (!id) reject(400,'Invalid report.');
      const data=await body(request);
      await throttle(query,context,pin,'staff',10,5);
      const supplied=Buffer.from(text(data.pin)), secret=Buffer.from(pin);
      if (supplied.length!==secret.length||!timingSafeEqual(supplied,secret)) reject(403,'Incorrect staff password.');
      const rows=await query(action==='collect'?"UPDATE reports SET status='Collected' WHERE id=$1 RETURNING id":"DELETE FROM reports WHERE id=$1 RETURNING id",[id]);
      if (!rows.length) reject(404,'Report not found.');
      return json({ok:true});
    } catch (error) {
      if (error instanceof HttpError) return json({error:error.message},error.status);
      console.error('CampusFind database or runtime failure',error?.code||error?.name);
      return json({error:'CampusFind is temporarily unavailable. Check the database and deployment settings.'},500);
    }
  };
}
