const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const mongoose = require('mongoose');
const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/vibeloop')
.then(()=>console.log('MongoDB connected ✅'))
.catch(e=>console.log('MongoDB error', e.message));

const Post = mongoose.model('Post', new mongoose.Schema({username:String,email:String,caption:String,media:String,image:String,likes:{type:Number,default:0},likedBy:[String],comments:[{username:String,text:String,time:Number}],shares:{type:Number,default:0},time:{type:Number,default:Date.now}}, {strict:false}));
const Story = mongoose.model('Story', new mongoose.Schema({username:String,media:String,image:String,time:{type:Number,default:Date.now}}, {strict:false}));
const Reel = mongoose.model('Reel', new mongoose.Schema({username:String,caption:String,media:String,image:String,likes:{type:Number,default:0},likedBy:[String],comments:[{username:String,text:String,time:Number}],shares:{type:Number,default:0},time:{type:Number,default:Date.now}}, {strict:false}));
const User = mongoose.model('User', new mongoose.Schema({username:String,email:String,password:String,fullName:String,birthDate:String,gender:String,phone:String,bio:String,location:String,website:String,profilePic:String,coverPic:String,acceptedTerms:Boolean,acceptedTermsAt:Number}, {strict:false}));
const Follow = mongoose.model('Follow', new mongoose.Schema({follower:String,following:String}, {strict:false}));
const Notif = mongoose.model('Notif', new mongoose.Schema({to:String,from:String,type:String,text:String,postId:String,time:Number,read:{type:Boolean,default:false}}, {strict:false}));

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'kcccievr',
  api_key: process.env.CLOUDINARY_API_KEY || '769781543738621',
  api_secret: process.env.CLOUDINARY_API_SECRET,
});
const storage = new CloudinaryStorage({ cloudinary, params: { folder: 'vibeloop', resource_type: 'auto', allowed_formats: ['jpg','png','jpeg','mp4','mov','mp3','wav','m4a','webm'] } });
const upload = multer({ storage });

async function notify(to, from, type, text, postId){
  if(to===from) return;
  await new Notif({to,from,type,text,postId:postId?String(postId):'',time:Date.now(),read:false}).save();
}

app.get('/health', (req,res)=>res.json({ok:true, db: mongoose.connection.readyState}));
app.post('/upload', upload.single('file'), (req,res)=>{ if(!req.file) return res.status(400).json({error:'No file'}); res.json({success:true, url:req.file.path}); });

app.get('/posts', async (req,res)=>res.json(await Post.find().sort({time:-1}).limit(200)));
app.post('/posts', async (req,res)=>{ const p=await new Post({...req.body, likes:0, likedBy:[], comments:[], shares:0, time:Date.now()}).save(); res.json({success:true, post:p}); });
app.post('/posts/:id/like', async (req,res)=>{
  const p=await Post.findById(req.params.id); if(!p) return res.status(404).json({error:'Not found'});
  const {username}=req.body; if(!p.likedBy) p.likedBy=[];
  if(p.likedBy.includes(username)){ p.likedBy=p.likedBy.filter(u=>u!==username); p.likes--; } else { p.likedBy.push(username); p.likes++; await notify(p.username, username, 'like', 'liked your post', p._id); }
  await p.save(); res.json({success:true, likes:p.likes, likedBy:p.likedBy});
});
app.post('/posts/:id/comment', async (req,res)=>{
  const p=await Post.findById(req.params.id); if(!p) return res.status(404).json({error:'Not found'});
  if(!p.comments) p.comments=[]; p.comments.push({username:req.body.username, text:req.body.text, time:Date.now()});
  await notify(p.username, req.body.username, 'comment', 'commented: '+req.body.text, p._id); await p.save(); res.json({success:true, comments:p.comments});
});
app.post('/posts/:id/share', async (req,res)=>{ const p=await Post.findById(req.params.id); if(!p) return res.status(404).json({error:'Not found'}); p.shares=(p.shares||0)+1; await notify(p.username, req.body.username, 'share', 'shared your post', p._id); await p.save(); res.json({success:true, shares:p.shares}); });
app.delete('/posts/:id', async (req,res)=>{ await Post.findByIdAndDelete(req.params.id); res.json({success:true}); });

app.get('/stories', async (req,res)=>res.json(await Story.find().sort({time:-1}).limit(100)));
app.post('/stories', async (req,res)=>{ const s=await new Story({...req.body, time:Date.now()}).save(); res.json({success:true, story:s}); });

app.get('/reels', async (req,res)=>res.json(await Reel.find().sort({time:-1}).limit(200)));
app.post('/reels', async (req,res)=>{ const r=await new Reel({...req.body, likes:0, likedBy:[], comments:[], shares:0, time:Date.now()}).save(); res.json({success:true, reel:r}); });
app.post('/reels/:id/like', async (req,res)=>{ const r=await Reel.findById(req.params.id); if(!r) return res.status(404).json({error:'Not found'}); const {username}=req.body; if(!r.likedBy) r.likedBy=[]; if(r.likedBy.includes(username)){ r.likedBy=r.likedBy.filter(u=>u!==username); r.likes--; } else { r.likedBy.push(username); r.likes++; await notify(r.username, username, 'like', 'liked your reel', r._id); } await r.save(); res.json({success:true, likes:r.likes}); });
app.post('/reels/:id/comment', async (req,res)=>{ const r=await Reel.findById(req.params.id); if(!r) return res.status(404).json({error:'Not found'}); if(!r.comments) r.comments=[]; r.comments.push({username:req.body.username, text:req.body.text, time:Date.now()}); await notify(r.username, req.body.username, 'comment', 'commented on your reel', r._id); await r.save(); res.json({success:true, comments:r.comments}); });

app.post('/follow', async (req,res)=>{ const {follower, following}=req.body; if(follower===following) return res.json({success:false}); const exists=await Follow.findOne({follower,following}); if(exists) await Follow.deleteOne({follower,following}); else { await new Follow({follower,following}).save(); await notify(following, follower, 'follow', 'started following you', null); } const isFollowing=!!await Follow.findOne({follower,following}); res.json({success:true, isFollowing}); });
app.get('/follow/:username', async (req,res)=>{ const followers=await Follow.countDocuments({following:req.params.username}); const following=await Follow.countDocuments({follower:req.params.username}); res.json({followers, following}); });
app.get('/is-following/:follower/:following', async (req,res)=>{ res.json({isFollowing: !!await Follow.findOne({follower:req.params.follower, following:req.params.following})}); });

app.get('/notifications/:username', async (req,res)=>res.json(await Notif.find({to:req.params.username}).sort({time:-1}).limit(200)));
app.post('/notifications/:username/read', async (req,res)=>{ await Notif.updateMany({to:req.params.username},{read:true}); res.json({success:true}); });

// USER - FULL PROFILE + TERMS
app.post('/signup', async (req,res)=>{ const {username,email,password}=req.body; if(await User.findOne({email})) return res.status(400).json({error:'User exists'}); if(await User.findOne({username})) return res.status(400).json({error:'Username taken'}); const user=await new User(req.body).save(); res.json({success:true, user:{username,email,id:user._id}}); });
app.post('/login', async (req,res)=>{ const {email,password}=req.body; const user=await User.findOne({email,password}); if(!user) return res.status(400).json({error:'Wrong email or password'}); res.json({success:true, user:{username:user.username,email:user.email,id:user._id}}); });
app.get('/user/:username', async (req,res)=>{ const u=await User.findOne({username:req.params.username}); if(!u) return res.status(404).json({error:'Not found'}); res.json({username:u.username,email:u.email,fullName:u.fullName||'',birthDate:u.birthDate||'',gender:u.gender||'',phone:u.phone||'',bio:u.bio||'',location:u.location||'',website:u.website||'',profilePic:u.profilePic||'',coverPic:u.coverPic||''}); });
app.post('/user/:username/update', async (req,res)=>{ const u=await User.findOneAndUpdate({username:req.params.username}, req.body, {new:true}); if(!u) return res.status(404).json({error:'Not found'}); res.json({success:true, user:{username:u.username,fullName:u.fullName,bio:u.bio,profilePic:u.profilePic,coverPic:u.coverPic}}); });

app.get('/', (req,res)=>res.sendFile(path.join(__dirname,'home.html')));
['home.html','login.html','signup.html','create.html','explore.html','profile.html','reels.html','notifications.html','terms.html','privacy.html'].forEach(f=>{ app.get('/'+f, (req,res)=>res.sendFile(path.join(__dirname,f))); });
const PORT=process.env.PORT||3000;
app.listen(PORT, ()=>console.log('Running '+PORT));
