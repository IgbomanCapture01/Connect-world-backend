const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const app = express();
app.use(cors());
app.use(express.json());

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

app.get('/', (req,res)=> res.json({message:'VibeLoop backend running with Cloudinary'}));

app.get('/health', (req,res)=> res.json({ok:true, hasSecret: !!process.env.CLOUDINARY_API_SECRET}));

// THIS IS THE MISSING ROUTE - /upload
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

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=> console.log('Server running on '+PORT));
