import pg from 'pg';
import {scryptSync,randomBytes,timingSafeEqual,createHmac} from 'node:crypto';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL||process.env.POSTGRES_URL,max:3}),q=async(t,p=[])=>(await pool.query(t,p)).rows,SECRET=process.env.SESSION_SECRET||'';
class E extends Error{}
const J=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','cache-control':'no-store',...h}});
const hash=p=>{const s=randomBytes(16).toString('hex');return s+':'+scryptSync(p,s,64).toString('hex')};
const check=(p,h)=>{const[s,k]=h.split(':'),a=scryptSync(p,s,64),b=Buffer.from(k,'hex');return a.length===b.length&&timingSafeEqual(a,b)};
const mac=b=>createHmac('sha256',SECRET).update(b).digest('hex');
const verify=c=>{const m=/(?:^|; )s=([^;]+)/.exec(c||'');if(!m)return 0;const[id,exp,sig]=m[1].split('.');if(!sig)return 0;const ok=mac(id+'.'+exp);return sig.length===ok.length&&timingSafeEqual(Buffer.from(sig),Buffer.from(ok))&&+exp>Date.now()?+id:0};
const COOKIE='; Path=/; HttpOnly; Secure; SameSite=Lax';
const TYPES=['Assignment','Project','Quiz','Other'],STAT=['Pending','In Progress','Done'],ROLES=['student','teacher','admin'];
const need=(u,...r)=>{if(!r.includes(u.role))throw new E('You do not have access to that.')};
const str=(v,n=200)=>String(v??'').trim().slice(0,n),date=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||'')||isNaN(new Date(d+'T00:00')))throw new E('Subject, title and a valid due date are required.');return d};
const mail=e=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const TC=`id,uid,cid,subject,title,descr as "desc",type,due::text as due,status,start::text as start`;
const CC=`id,tid,subject,title,descr as "desc",type,due::text as due,start::text as start`;
const syncAll=()=>q(`insert into tasks(uid,cid,subject,title,descr,type,due,status,start) select u.id,c.id,c.subject,c.title,c.descr,c.type,c.due,'Pending',c.start from users u cross join class_tasks c where u.role='student' and u.status='approved' and not exists(select 1 from tasks t where t.uid=u.id and t.cid=c.id) returning id`);
const SCHEMA=`create table if not exists users(id serial primary key,name text not null,email text not null unique,hash text not null,
  role text not null default 'student' check(role in('student','teacher','admin')),
  status text not null default 'pending' check(status in('pending','approved','rejected')),created timestamptz not null default now());
create table if not exists class_tasks(id serial primary key,tid int not null references users(id) on delete cascade,subject text not null,title text not null,
  descr text not null default '',type text not null default 'Assignment',due date not null,start date not null default current_date);
create table if not exists tasks(id serial primary key,uid int not null references users(id) on delete cascade,cid int references class_tasks(id) on delete cascade,
  subject text not null,title text not null,descr text not null default '',type text not null default 'Assignment',due date not null,
  status text not null default 'Pending',start date not null default current_date);
create index if not exists tasks_uid_due on tasks(uid,due);
create table if not exists anns(id serial primary key,aid int not null references users(id) on delete cascade,title text not null,body text not null,created timestamptz not null default now());
`;
let ready;
const boot=()=>ready??=(async()=>{await pool.query(SCHEMA);if(!(await q('select 1 from users limit 1')).length)await q(`insert into users(name,email,hash,role,status) values('Starter Admin','admin@acadease.test',$1,'admin','approved') on conflict do nothing`,[hash('Admin@12345')])})().catch(e=>{ready=null;throw e});
async function state(u){const staff=u.role!=='student';if(!staff)await syncAll();
 const users=await q(u.role==='admin'?`select id,name,email,role,status from users`:`select id,name,role,status from users where status='approved'`);
 const tasks=await q(staff?`select ${TC} from tasks where uid in(select id from users where role='student')`:`select ${TC} from tasks where uid=$1`,staff?[]:[u.id]);
 const classTasks=staff?await q(`select ${CC} from class_tasks`):[];
 const anns=await q(`select id,aid,title,body,(extract(epoch from created)*1000)::float8 as at from anns order by id`);
 return{users,tasks,classTasks,anns}}
const auth={
 async login(b){const[u]=await q('select * from users where email=$1',[str(b.email).toLowerCase()]);
  if(!u||!check(String(b.password||''),u.hash))return J({error:'Email or password is incorrect.'},401);
  if(u.status==='pending')return J({error:'Your account is waiting for admin approval. Please try again later.'},403);
  if(u.status==='rejected')return J({error:'Your registration was not approved. Please contact the admin.'},403);
  const x=u.id+'.'+(Date.now()+6048e5);return J({ok:1},200,{'set-cookie':`s=${x}.${mac(x)}${COOKIE}; Max-Age=604800`})},
 async register(b){const e=str(b.email,120).toLowerCase(),n=str(b.name,100),p=String(b.password||'');
  if(!n||!mail(e))return J({error:'Enter your full name and a valid email.'},400);if(p.length<8)return J({error:'Password must be at least 8 characters.'},400);
  if((await q('select 1 from users where email=$1',[e])).length)return J({error:'That email is already registered. Try logging in.'},400);
  await q(`insert into users(name,email,hash,role,status) values($1,$2,$3,$4,'pending')`,[n,e,hash(p),b.role==='teacher'?'teacher':'student']);
  return J({msg:'Registration submitted. An admin must approve your account before you can log in.'})}};
const ops={
 async toggle(b,u){need(u,'student');await q(`update tasks set status=case when status='Done' then 'Pending' else 'Done' end where id=$1 and uid=$2`,[+b.id,u.id])},
 async save(b,u){need(u,'student');const s=str(b.subject,80),t=str(b.title,120),d=str(b.desc,2000),ty=TYPES.includes(b.type)?b.type:'Other',st=STAT.includes(b.status)?b.status:'Pending';if(!s||!t)throw new E('Subject, title and a valid due date are required.');date(b.due);
  if(+b.id){await q(`update tasks set subject=$1,title=$2,descr=$3,type=$4,due=$5,status=$6 where id=$7 and uid=$8 and cid is null`,[s,t,d,ty,b.due,st,+b.id,u.id]);return'Task updated.'}
  await q(`insert into tasks(uid,subject,title,descr,type,due,status) values($1,$2,$3,$4,$5,$6,$7)`,[u.id,s,t,d,ty,b.due,st]);return'Task added.'},
 async del(b,u){need(u,'student');await q('delete from tasks where id=$1 and uid=$2 and cid is null',[+b.id,u.id])},
 async create(b,u){need(u,'teacher','admin');const s=str(b.subject,80),t=str(b.title,120);if(!s||!t)throw new E('Subject, title and a valid due date are required.');date(b.due);
  await q(`insert into class_tasks(tid,subject,title,descr,type,due) values($1,$2,$3,$4,$5,$6)`,[u.id,s,t,str(b.desc,2000),TYPES.includes(b.type)?b.type:'Other',b.due]);
  const n=(await q(`select count(*)::int n from users where role='student' and status='approved'`))[0].n;await syncAll();return'Assigned to '+n+' students.'},
 async ext(b,u){need(u,'teacher','admin');const r=await q(`update class_tasks set due=greatest(due,current_date)+3 where id=$1 and ($2 or tid=$3) returning id`,[+b.id,u.role==='admin',u.id]);
  if(r.length)await q(`update tasks set due=(select due from class_tasks where id=$1) where cid=$1 and status<>'Done'`,[+b.id])},
 async cdel(b,u){need(u,'teacher','admin');await q('delete from class_tasks where id=$1 and ($2 or tid=$3)',[+b.id,u.role==='admin',u.id])},
 async post(b,u){need(u,'teacher','admin');const t=str(b.title,120),d=str(b.body,4000);if(!t||!d)throw new E('Title and message are required.');await q('insert into anns(aid,title,body) values($1,$2,$3)',[u.id,t,d]);return'Announcement posted.'},
 async adel(b,u){need(u,'teacher','admin');await q('delete from anns where id=$1 and ($2 or aid=$3)',[+b.id,u.role==='admin',u.id])},
 async adduser(b,u){need(u,'admin');const e=str(b.email,120).toLowerCase(),n=str(b.name,100),p=String(b.password||'');
  if(!n||!mail(e))throw new E('Enter a name and a valid email.');if(p.length<8)throw new E('Password must be at least 8 characters.');
  if((await q('select 1 from users where email=$1',[e])).length)throw new E('That email is already registered.');
  const r=ROLES.includes(b.role)?b.role:'student';await q(`insert into users(name,email,hash,role,status) values($1,$2,$3,$4,'approved')`,[n,e,hash(p),r]);return'Added '+n+' as '+r+'.'},
 async appr(b,u){need(u,'admin');await q(`update users set status='approved' where id=$1 and id<>$2`,[+b.id,u.id])},
 async rej(b,u){need(u,'admin');await q(`update users set status='rejected' where id=$1 and id<>$2`,[+b.id,u.id])},
 async role(b,u){need(u,'admin');if(ROLES.includes(b.role))await q('update users set role=$1 where id=$2 and id<>$3',[b.role,+b.id,u.id])},
 async udel(b,u){need(u,'admin');await q('delete from users where id=$1 and id<>$2',[+b.id,u.id])}};
export default{async fetch(req){try{
 if(!SECRET)return J({error:'SESSION_SECRET is not set in the Vercel environment variables.'},500);
 await boot();const id=verify(req.headers.get('cookie'));let u=id?(await q('select id,name,role,status from users where id=$1',[id]))[0]:null;if(u&&u.status!=='approved')u=null;
 if(req.method==='GET')return u?J({me:{id:u.id,name:u.name,role:u.role},...await state(u)}):J({me:null});
 if(!(req.headers.get('content-type')||'').includes('application/json'))return J({error:'Bad request.'},400);
 const b=await req.json(),op=b.op;if(op==='login'||op==='register')return await auth[op](b);
 if(!u)return J({error:'Please log in.'},401);
 if(op==='logout')return J({ok:1},200,{'set-cookie':`s=; Max-Age=0${COOKIE}`});
 if(!Object.hasOwn(ops,op))return J({error:'Unknown action.'},400);
 return J({ok:1,msg:(await ops[op](b,u))||''})}
catch(e){if(e instanceof E)return J({error:e.message},400);console.error(e);return J({error:'Server error. Check the function logs in Vercel.'},500)}}};
