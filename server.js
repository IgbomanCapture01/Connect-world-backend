const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const app = express();
app.use(cors());
app.use(express.json());

// SERVE FRONTEND FILES FROM SAME FOLDER
app.use(express.static(__dirname));

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'kcccievr',
  api_key: process.env.CLOUDINARY_API_KEY || '769781543738621',
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'vibeloop',
    resource_type: 'auto',
    allowed_formats: ['jpg','png','jpeg','mp4','mov','mp3','wav','m4a','webm'],
  },
});
const upload = multer({ storage });

let users = [];
let posts = [];
let stories = [];

// API routes must come BEFORE frontend
app.get('/health', (req,res)=> res.json({ok:true, hasSecret: !!process.env.CLOUDINARY_API_SECRET}));
app.post('/upload', upload.single('file'), (req,res)=>{
  if(!req.file) return res.status(400).json({error:'No file'});
  res.json({success:true, url: req.file.path, public_id: req.file.filename});
});
app.get('/posts', (req,res)=> res.json(posts));
app.post('/posts', (req,res)=>{
  const p = {...req.body, id: Date.now(), likes:0, likedBy:[], comments:[], shares:0, time: Date.now()};
  posts.unshift(p); posts = posts.slice(0,100);
  res.json({success:true, post:p});
});
app.get('/stories', (req,res)=> res.json(stories));
app.post('/stories', (req,res)=>{
  const s = {...req.body, id: Date.now(), time: Date.now()};
  stories.unshift(s); stories = stories.slice(0,50);
  res.json({success:true, story:s});
});
app.post('/signup', (req,res)=>{
  const {username,email,password} = req.body;
  if(users.find(u=>u.email===email)) return res.status(400).json({error:'User exists'});
  const user = {username,email,password, id:Date.now()};
  users.push(user);
  res.json({success:true, user:{username,email,id:user.id}});
});
app.post('/login', (req,res)=>{
  const {email,password} = req.body;
  const user = users.find(u=>u.email===email && u.password===password);
  if(!user) return res.status(400).json({error:'Wrong email or password'});
  res.json({success:true, user:{username:user.username,email:user.email,id:user.id}});
});

// FRONTEND ROUTES - Railway will now show your app
app.get('/', (req,res)=> res.sendFile(path.join(__dirname, 'home.html')));
app.get('/home.html', (req,res)=> res.sendFile(path.join(__dirname, 'home.html')));
app.get('/login.html', (req,res)=> res.sendFile(path.join(__dirname, 'login.html')));
app.get('/signup.html', (req,res)=> res.sendFile(path.join(__dirname, 'signup.html')));
app.get('/create.html', (req,res)=> res.sendFile(path.join(__dirname, 'create.html')));
app.get('/explore.html', (req,res)=> res.sendFile(path.join(__dirname, 'explore.html')));
app.get('/profile.html', (req,res)=> res.sendFile(path.join(__dirname, 'profile.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=> console.log('Server running on '+PORT));
