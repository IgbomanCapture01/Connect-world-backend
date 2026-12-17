const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const app = express();
app.use(cors());
app.use(express.json({limit:'50mb'}));
app.use(express.urlencoded({extended:true, limit:'50mb'}));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));
const uploadDir = path.join(__dirname, 'uploads');
if(!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
app.use('/uploads', express.static(uploadDir));
const storage = multer.diskStorage({destination: uploadDir, filename:(req,file,cb)=>cb(null, Date.now()+'-'+file.originalname.replace(/\s/g,'_'))});
const upload = multer({storage, limits:{fileSize:50*1024*1024}});
let users=[], posts=[], stories=[], notifications=[];
const findUser = u => users.find(x=>x.username===u);
const safeUser = u => { const {password:_,...s}=u; return s; };
app.get('/', (req,res)=>{
  const p1=path.join(__dirname,'public','home.html'), p2=path.join(__dirname,'home.html');
  if(fs.existsSync(p1)) return res.sendFile(p1);
  if(fs.existsSync(p2)) return res.sendFile(p2);
  res.json({status:'VibeLoop OK'});
});
app.post('/register', (req,res)=>{
  const {username,email,password,fullName}=req.body;
  if(!username||!email||!password) return res.status(400).json({message:'Missing fields'});
  if(users.find(u=>u.username===username||u.email===email)) return res.status(400).json({message:'User already exists'});
  const user={username,email,password,fullName:fullName||username,profilePic:'',coverPic:'',bio:'',followers:[],following:[]};
  users.push(user); res.json(safeUser(user));
});
app.post('/login', (req,res)=>{
  const u=users.find(x=>x.email===req.body.email && x.password===req.body.password);
  if(!u) return res.status(401).json({message:'Invalid email or password'});
  res.json(safeUser(u));
});
app.get('/users', (req,res)=> res.json(users.map(safeUser)));
app.get('/user/:username', (req,res)=>{
  const u=findUser(req.params.username); if(!u) return res.status(404).json({message:'User not found'});
  const s=safeUser(u); s.posts=posts.filter(p=>p.username===u.username); s.stories=stories.filter(x=>x.username===u.username && (Date.now()-x.time)<48*60*60*1000); res.json(s);
});
app.post('/update-profile', (req,res)=>{
  const u=findUser(req.body.username); if(!u) return res.status(404).json({message:'User not found'});
  if(req.body.fullName!==undefined) u.fullName=req.body.fullName;
  if(req.body.bio!==undefined) u.bio=req.body.bio;
  if(req.body.profilePic!==undefined) u.profilePic=req.body.profilePic;
  if(req.body.coverPic!==undefined) u.coverPic=req.body.coverPic;
  res.json(safeUser(u));
});
app.post('/upload', upload.single('file'), (req,res)=>{
  if(!req.file) return res.status(400).json({message:'No file'});
  res.json({url:`${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`});
});
app.get('/posts', (req,res)=> res.json([...posts].sort((a,b)=>b.time-a.time)));
app.post('/posts', (req,res)=>{
  const {username,email,caption,media,image,privacy,tags}=req.body;
  if(!username) return res.status(400).json({message:'username required'});
  const p={id:Date.now().toString(),_id:Date.now().toString(),username,email:email||'',caption:caption||'',media:media||image||'',image:media||image||'',likes:0,likedBy:[],comments:[],shares:0,saves:0,time:Date.now(),privacy:privacy||'Public',tags:tags||''};
  posts.unshift(p); res.json(p);
});
app.post('/posts/:id/like', (req,res)=>{
  const p=posts.find(x=>x.id===req.params.id||x._id===req.params.id); if(!p) return res.status(404).json({message:'Post not found'});
  const i=p.likedBy.indexOf(req.body.username);
  if(i>-1){p.likedBy.splice(i,1);p.likes--;} else {p.likedBy.push(req.body.username);p.likes++;}
  res.json(p);
});
app.post('/posts/:id/comment', (req,res)=>{
  const p=posts.find(x=>x.id===req.params.id||x._id===req.params.id); if(!p) return res.status(404).json({message:'Post not found'});
  p.comments.push({username:req.body.username,text:req.body.text,time:Date.now()}); res.json(p);
});
app.post('/posts/:id/share', (req,res)=>{
  const p=posts.find(x=>x.id===req.params.id||x._id===req.params.id); if(!p) return res.status(404).json({message:'Post not found'});
  p.shares=(p.shares||0)+1; res.json(p);
});
app.post('/posts/:id/save', (req,res)=>{
  const p=posts.find(x=>x.id===req.params.id||x._id===req.params.id); if(!p) return res.status(404).json({message:'Post not found'});
  p.saves=(p.saves||0)+1; res.json(p);
});
app.delete('/posts/:id', (req,res)=>{ posts=posts.filter(x=>x.id!==req.params.id&&x._id!==req.params.id); res.json({ok:true}); });
app.post('/follow', (req,res)=>{
  const a=findUser(req.body.follower), b=findUser(req.body.following);
  if(!a||!b) return res.status(404).json({message:'User not found'});
  let isFollowing;
  if(a.following.includes(req.body.following)){ a.following=a.following.filter(x=>x!==req.body.following); b.followers=b.followers.filter(x=>x!==req.body.follower); isFollowing=false; }
  else { a.following.push(req.body.following); b.followers.push(req.body.follower); isFollowing=true; }
  res.json({isFollowing});
});
app.get('/is-following/:follower/:following', (req,res)=>{ const a=findUser(req.params.follower); res.json({isFollowing:a?a.following.includes(req.params.following):false}); });
app.get('/stories', (req,res)=>{ stories=stories.filter(s=>(Date.now()-s.time)<48*60*60*1000); res.json([...stories].sort((a,b)=>b.time-a.time)); });
app.post('/stories', (req,res)=>{
  const m=req.body.media||req.body.image||''; if(!req.body.username||!m) return res.status(400).json({message:'username and media required'});
  const s={id:Date.now().toString(),_id:Date.now().toString(),username:req.body.username,media:m,image:m,caption:req.body.caption||'',time:Date.now(),createdAt:Date.now()};
  stories.unshift(s); res.json(s);
});
app.delete('/stories/:id', (req,res)=>{ stories=stories.filter(s=>s.id!==req.params.id&&s._id!==req.params.id); res.json({ok:true}); });
app.get('/notifications/:username', (req,res)=> res.json(notifications.filter(n=>n.to===req.params.username).reverse()));
app.post('/notifications', (req,res)=>{ notifications.push({...req.body,time:Date.now()}); res.json({ok:true}); });
const PORT=process.env.PORT||3000;
app.listen(PORT, ()=>console.log('VibeLoop running on '+PORT));
