const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'kcccievr',
  api_key: process.env.CLOUDINARY_API_KEY || '769781543738621',
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: { folder: 'vibeloop', resource_type: 'auto', allowed_formats: ['jpg','png','jpeg','mp4','mov','mp3','wav','m4a','webm'] },
});
const upload = multer({ storage });

let users = [];
let posts = [];
let stories = [];
let reels = [];
let notifications = [];
let follows = [];

function notify(to, from, type, text, postId){
  if(to===from) return;
  notifications.unshift({id:Date.now()+Math.random(), to, from, type, text, postId, time:Date.now(), read:false});
  notifications = notifications.slice(0,200);
}

app.get('/health', (req,res)=>res.json({ok:true}));
app.post('/upload', upload.single('file'), (req,res)=>{
  if(!req.file) return res.status(400).json({error:'No file'});
  res.json({success:true, url:req.file.path});
});

app.get('/posts', (req,res)=>res.json(posts));
app.post('/posts', (req,res)=>{
  const p={...req.body, id:Date.now(), likes:0, likedBy:[], comments:[], shares:0, time:Date.now()};
  posts.unshift(p); posts=posts.slice(0,200);
  res.json({success:true, post:p});
});
app.post('/posts/:id/like', (req,res)=>{
  const p=posts.find(x=>String(x.id)===String(req.params.id)); if(!p) return res.status(404).json({error:'Not found'});
  const {username}=req.body; if(!p.likedBy) p.likedBy=[];
  if(p.likedBy.includes(username)){ p.likedBy=p.likedBy.filter(u=>u!==username); p.likes--; }
  else{ p.likedBy.push(username); p.likes++; notify(p.username, username, 'like', 'liked your post', p.id); }
  res.json({success:true, likes:p.likes, likedBy:p.likedBy});
});
app.post('/posts/:id/comment', (req,res)=>{
  const p=posts.find(x=>String(x.id)===String(req.params.id)); if(!p) return res.status(404).json({error:'Not found'});
  if(!p.comments) p.comments=[];
  const c={username:req.body.username, text:req.body.text, time:Date.now()};
  p.comments.push(c); notify(p.username, req.body.username, 'comment', 'commented: '+req.body.text, p.id);
  res.json({success:true, comments:p.comments});
});
app.post('/posts/:id/share', (req,res)=>{
  const p=posts.find(x=>String(x.id)===String(req.params.id)); if(!p) return res.status(404).json({error:'Not found'});
  p.shares=(p.shares||0)+1; notify(p.username, req.body.username, 'share', 'shared your post', p.id);
  res.json({success:true, shares:p.shares});
});
app.delete('/posts/:id', (req,res)=>{
  posts=posts.filter(x=>String(x.id)!==String(req.params.id));
  res.json({success:true});
});

app.get('/stories', (req,res)=>res.json(stories));
app.post('/stories', (req,res)=>{
  const s={...req.body, id:Date.now(), time:Date.now()};
  stories.unshift(s); stories=stories.slice(0,100);
  res.json({success:true, story:s});
});

app.get('/reels', (req,res)=>res.json(reels));
app.post('/reels', (req,res)=>{
  const r={...req.body, id:Date.now(), likes:0, likedBy:[], comments:[], shares:0, time:Date.now()};
  reels.unshift(r); reels=reels.slice(0,200);
  res.json({success:true, reel:r});
});
app.post('/reels/:id/like', (req,res)=>{
  const r=reels.find(x=>String(x.id)===String(req.params.id)); if(!r) return res.status(404).json({error:'Not found'});
  const {username}=req.body; if(!r.likedBy) r.likedBy=[];
  if(r.likedBy.includes(username)){ r.likedBy=r.likedBy.filter(u=>u!==username); r.likes--; }
  else{ r.likedBy.push(username); r.likes++; notify(r.username, username, 'like', 'liked your reel', r.id); }
  res.json({success:true, likes:r.likes});
});
app.post('/reels/:id/comment', (req,res)=>{
  const r=reels.find(x=>String(x.id)===String(req.params.id)); if(!r) return res.status(404).json({error:'Not found'});
  if(!r.comments) r.comments=[];
  r.comments.push({username:req.body.username, text:req.body.text, time:Date.now()});
  notify(r.username, req.body.username, 'comment', 'commented on your reel', r.id);
  res.json({success:true, comments:r.comments});
});

app.post('/follow', (req,res)=>{
  const {follower, following}=req.body;
  if(follower===following) return res.json({success:false});
  const exists=follows.find(f=>f.follower===follower && f.following===following);
  if(exists){ follows=follows.filter(f=>!(f.follower===follower && f.following===following)); }
  else{ follows.push({follower,following}); notify(following, follower, 'follow', 'started following you', null); }
  const isFollowing = !!follows.find(f=>f.follower===follower && f.following===following);
  res.json({success:true, isFollowing});
});
app.get('/follow/:username', (req,res)=>{
  const followers=follows.filter(f=>f.following===req.params.username).length;
  const following=follows.filter(f=>f.follower===req.params.username).length;
  res.json({followers, following});
});
app.get('/is-following/:follower/:following', (req,res)=>{
  res.json({isFollowing: !!follows.find(f=>f.follower===req.params.follower && f.following===req.params.following)});
});

app.get('/notifications/:username', (req,res)=>{
  res.json(notifications.filter(n=>n.to===req.params.username));
});
app.post('/notifications/:username/read', (req,res)=>{
  notifications.forEach(n=>{ if(n.to===req.params.username) n.read=true; });
  res.json({success:true});
});

app.post('/signup', (req,res)=>{
  const {username,email,password}=req.body;
  if(users.find(u=>u.email===email)) return res.status(400).json({error:'User exists'});
  if(users.find(u=>u.username===username)) return res.status(400).json({error:'Username taken'});
  const user={username,email,password,id:Date.now()};
  users.push(user);
  res.json({success:true, user:{username,email,id:user.id}});
});
app.post('/login', (req,res)=>{
  const {email,password}=req.body;
  const user=users.find(u=>u.email===email && u.password===password);
  if(!user) return res.status(400).json({error:'Wrong email or password'});
  res.json({success:true, user:{username:user.username,email:user.email,id:user.id}});
});

app.get('/', (req,res)=>res.sendFile(path.join(__dirname,'home.html')));
['home.html','login.html','signup.html','create.html','explore.html','profile.html','reels.html','notifications.html'].forEach(f=>{
  app.get('/'+f, (req,res)=>res.sendFile(path.join(__dirname,f)));
});

const PORT=process.env.PORT||3000;
app.listen(PORT, ()=>console.log('Running '+PORT));
