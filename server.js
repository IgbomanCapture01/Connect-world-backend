const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json({limit:'50mb'}));
app.use(express.urlencoded({extended:true, limit:'50mb'}));

// Uploads folder
const uploadDir = path.join(__dirname, 'uploads');
if(!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req,file,cb)=> cb(null, Date.now()+'-'+file.originalname.replace(/\s/g,'_'))
});
const upload = multer({storage, limits:{fileSize: 50*1024*1024}});

// In-memory DB - replace with MongoDB later if you want
let users = []; // {username,email,password,fullName,profilePic,coverPic,bio,followers:[],following:[]}
let posts = []; // {id,username,caption,media,image,likes,likedBy:[],comments:[],shares,time,privacy,tags}
let stories = []; // {id,username,media,image,caption,time,createdAt}
let notifications = [];

const findUser = u => users.find(x=>x.username===u);

// HEALTH
app.get('/', (req,res)=> res.json({status:'VibeLoop OK', users:users.length, posts:posts.length, stories:stories.length}));

// AUTH
app.post('/register', (req,res)=>{
  const {username,email,password,fullName} = req.body;
  if(!username || !email || !password) return res.status(400).json({message:'Missing fields'});
  if(users.find(u=>u.username===username || u.email===email)) return res.status(400).json({message:'User already exists'});
  const user = {username,email,password,fullName:fullName||username,profilePic:'',coverPic:'',bio:'',followers:[],following:[]};
  users.push(user);
  const {password:_,...safe} = user;
  res.json(safe);
});

app.post('/login', (req,res)=>{
  const {email,password} = req.body;
  const user = users.find(u=>u.email===email && u.password===password);
  if(!user) return res.status(401).json({message:'Invalid email or password'});
  const {password:_,...safe} = user;
  res.json(safe);
});

// USER
app.get('/user/:username', (req,res)=>{
  const u = findUser(req.params.username);
  if(!u) return res.status(404).json({message:'User not found'});
  const {password:_,...safe} = u;
  safe.posts = posts.filter(p=>p.username===u.username);
  safe.stories = stories.filter(s=>s.username===u.username && (Date.now() - s.time) < 48*60*60*1000);
  res.json(safe);
});

app.post('/update-profile', (req,res)=>{
  const {username,fullName,bio,profilePic,coverPic} = req.body;
  const u = findUser(username);
  if(!u) return res.status(404).json({message:'User not found'});
  if(fullName!==undefined) u.fullName=fullName;
  if(bio!==undefined) u.bio=bio;
  if(profilePic!==undefined) u.profilePic=profilePic;
  if(coverPic!==undefined) u.coverPic=coverPic;
  const {password:_,...safe} = u;
  res.json(safe);
});

// UPLOAD
app.post('/upload', upload.single('file'), (req,res)=>{
  if(!req.file) return res.status(400).json({message:'No file'});
  const url = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  res.json({url});
});

// POSTS
app.get('/posts', (req,res)=>{
  res.json([...posts].sort((a,b)=>b.time-a.time));
});

app.post('/posts', (req,res)=>{
  const {username,email,caption,media,image,privacy,tags} = req.body;
  if(!username) return res.status(400).json({message:'username required'});
  const p = {id:Date.now().toString(), _id:Date.now().toString(), username, email:email||'', caption:caption||'', media:media||image||'', image:media||image||'', likes:0, likedBy:[], comments:[], shares:0, time:Date.now(), privacy:privacy||'Public', tags:tags||''};
  posts.unshift(p);
  res.json(p);
});

app.post('/posts/:id/like', (req,res)=>{
  const p = posts.find(x=>x.id===req.params.id || x._id===req.params.id);
  if(!p) return res.status(404).json({message:'Post not found'});
  const {username} = req.body;
  const idx = p.likedBy.indexOf(username);
  if(idx>-1){ p.likedBy.splice(idx,1); p.likes--; } else { p.likedBy.push(username); p.likes++; }
  res.json(p);
});

app.post('/posts/:id/comment', (req,res)=>{
  const p = posts.find(x=>x.id===req.params.id || x._id===req.params.id);
  if(!p) return res.status(404).json({message:'Post not found'});
  p.comments.push({username:req.body.username, text:req.body.text, time:Date.now()});
  res.json(p);
});

app.post('/posts/:id/share', (req,res)=>{
  const p = posts.find(x=>x.id===req.params.id || x._id===req.params.id);
  if(!p) return res.status(404).json({message:'Post not found'});
  p.shares = (p.shares||0)+1;
  res.json(p);
});

app.delete('/posts/:id', (req,res)=>{
  const {username} = req.body || {};
  const idx = posts.findIndex(x=>x.id===req.params.id || x._id===req.params.id);
  if(idx===-1) return res.status(404).json({message:'Post not found'});
  if(username && posts[idx].username!==username) return res.status(403).json({message:'Not your post'});
  posts.splice(idx,1);
  res.json({ok:true});
});

// FOLLOW
app.post('/follow', (req,res)=>{
  const {follower,following} = req.body;
  const a = findUser(follower), b = findUser(following);
  if(!a||!b) return res.status(404).json({message:'User not found'});
  let isFollowing;
  if(a.following.includes(following)){ a.following=a.following.filter(x=>x!==following); b.followers=b.followers.filter(x=>x!==follower); isFollowing=false; }
  else { a.following.push(following); b.followers.push(follower); isFollowing=true; }
  res.json({isFollowing});
});

app.get('/is-following/:follower/:following', (req,res)=>{
  const a = findUser(req.params.follower);
  res.json({isFollowing: a ? a.following.includes(req.params.following) : false});
});

// STORIES - 48H EXPIRY
app.get('/stories', (req,res)=>{
  const now = Date.now();
  // Auto-clean expired
  stories = stories.filter(s=> (now - s.time) < 48*60*60*1000);
  res.json([...stories].sort((a,b)=>b.time-a.time));
});

app.post('/stories', (req,res)=>{
  const {username,media,image,caption} = req.body;
  if(!username) return res.status(400).json({message:'username required'});
  const m = media || image || '';
  if(!m) return res.status(400).json({message:'media required'});
  const s = {id:Date.now().toString(), _id:Date.now().toString(), username, media:m, image:m, caption:caption||'', time:Date.now(), createdAt:Date.now()};
  stories.unshift(s);
  res.json(s);
});

app.delete('/stories/:id', (req,res)=>{
  stories = stories.filter(s=>s.id!==req.params.id && s._id!==req.params.id);
  res.json({ok:true});
});

// NOTIFICATIONS
app.get('/notifications/:username', (req,res)=> res.json(notifications.filter(n=>n.to===req.params.username).reverse()));
app.post('/notifications', (req,res)=>{ notifications.push({...req.body, time:Date.now()}); res.json({ok:true}); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=> console.log('VibeLoop running on '+PORT));
