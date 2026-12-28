import express from 'express';
import pg from 'pg';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {timingSafeEqual,createHmac} from 'node:crypto';
const app=express();
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:true}});
const dir=path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({limit:'8mb'}));
app.get('/health',(_,res)=>res.send('ok'));
app.post('/login',(req,res)=>{
 const pass=process.env.PALACE_PASSWORD;
 if(!pass || !process.env.DATABASE_URL) return res.status(503).send('Server is not configured.');
 const given=Buffer.from(String(req.body?.password||''));
 const expected=Buffer.from(pass);
 if(given.length!==expected.length || !timingSafeEqual(given,expected)) return res.status(401).json({error:'Incorrect password'});
 const token=createHmac('sha256',pass).update('writing-palace-session').digest('hex');
 res.cookie('palace_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:30*24*60*60*1000});
 res.json({ok:true});
});
app.post('/logout',(req,res)=>{res.clearCookie('palace_session',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/'});res.json({ok:true})});
app.use(express.static(path.join(dir,'public')));
app.use((req,res,next)=>{
 const pass=process.env.PALACE_PASSWORD;
 if(!pass || !process.env.DATABASE_URL) return res.status(503).send('Set DATABASE_URL and PALACE_PASSWORD on Render.');
 const token=createHmac('sha256',pass).update('writing-palace-session').digest('hex');
 const cookie=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('palace_session='));
 const given=Buffer.from(cookie?.slice('palace_session='.length)||'');
 const expected=Buffer.from(token);
 if(given.length!==expected.length || !timingSafeEqual(given,expected)) return res.status(401).json({error:'Login required'});
 res.set('Cache-Control','no-store');next();
});
const q=(sql,args=[])=>pool.query(sql,args);
const route=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
app.get('/api/novels',route(async(req,res)=>res.json((await q('SELECT * FROM novels ORDER BY updated_at DESC')).rows)));
app.post('/api/novels',route(async(req,res)=>res.json((await q('INSERT INTO novels(title) VALUES($1) RETURNING *',[String(req.body.title||'Untitled').slice(0,300)])).rows[0])));
app.patch('/api/novels/:id',route(async(req,res)=>res.json((await q('UPDATE novels SET title=$1, updated_at=now() WHERE id=$2 RETURNING *',[String(req.body.title||'Untitled').slice(0,300),req.params.id])).rows[0]||null)));
app.get('/api/novels/:id/chapters',route(async(req,res)=>res.json((await q('SELECT * FROM chapters WHERE novel_id=$1 ORDER BY position,created_at',[req.params.id])).rows)));
app.post('/api/novels/:id/chapters',route(async(req,res)=>res.json((await q('INSERT INTO chapters(novel_id,title,position) SELECT $1,$2,COALESCE(MAX(position),-1)+1 FROM chapters WHERE novel_id=$1 RETURNING *',[req.params.id,String(req.body.title||'Chapter').slice(0,300)])).rows[0])));
app.put('/api/chapters/:id',route(async(req,res)=>{
 const c=await pool.connect();try{await c.query('BEGIN');
 const old=(await c.query('SELECT * FROM chapters WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];
 if(!old){await c.query('ROLLBACK');return res.sendStatus(404);}
 const title=String(req.body.title||'Untitled').slice(0,300),content=String(req.body.content??'');
 if(old.content!==content || old.title!==title){
 await c.query('INSERT INTO revisions(chapter_id,title,content) VALUES($1,$2,$3)',[old.id,old.title,old.content]);
 await c.query('UPDATE chapters SET title=$1,content=$2,updated_at=now() WHERE id=$3',[title,content,old.id]);
 await c.query('UPDATE novels SET updated_at=now() WHERE id=$1',[old.novel_id]);}
 await c.query('COMMIT');res.json({ok:true});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}));
app.get('/api/chapters/:id/revisions',route(async(req,res)=>res.json((await q('SELECT * FROM revisions WHERE chapter_id=$1 ORDER BY created_at DESC LIMIT 100',[req.params.id])).rows)));
app.use((err,req,res,next)=>{console.error(err.message);res.status(500).json({error:'Database or server error'});});
app.listen(process.env.PORT||3000,'0.0.0.0');