const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cloudinary = require('cloudinary').v2;

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

// ===== CLOUDINARY - Railway Variables =====
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// ===== MULTER - memory only, we upload buffer to Cloudinary =====
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

// ===== MONGODB - Railway Variables =====
const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URL || process.env.DATABASE_URL;
if (!MONGO_URI) console.log('⚠️ NO MONGODB_URI in Railway Variables!');
mongoose.connect(MONGO_URI).then(() => console.log('✅ MongoDB Connected')).catch(e => console.log('❌ MongoDB Failed:', e.message));

// ===== SCHEMAS =====
const UserSchema = new mongoose.Schema({
  username: { type: String, unique: true, required: true },
  email: { type: String, unique: true, required: true },
  password: String,
  fullName: String,
  profilePic: { type: String, default: '' },
  coverPic: { type: String, default: '' },
  bio: { type: String, default: '' },
  followers: { type: [String], default: [] },
  following: { type: [String], default: [] }
}, { timestamps: true });

const PostSchema = new mongoose.Schema({
  username: String,
  email: String,
  caption: String,
  media: String,
  image: String,
  likes: { type: Number, default: 0 },
  likedBy: { type: [String], default: [] },
  comments: { type: [{ username: String, text: String, time: { type: Number, default: Date.now } }], default: [] },
  shares: { type: Number, default: 0 },
  saves: { type: Number, default: 0 },
  time: { type: Number, default: Date.now },
  privacy: { type: String, default: 'Public' },
  tags: String
}, { timestamps: true });

const StorySchema = new mongoose.Schema({
  username: String,
  media: String,
  image: String,
  caption: String,
  time: { type: Number, default: Date.now },
  createdAt: { type: Number, default: Date.now }
}, { timestamps: true });

const NotificationSchema = new mongoose.Schema({
  to: String,
  from: String,
  type: String,
  text: String,
  time: { type: Number, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const Post = mongoose.model('Post', PostSchema);
const Story = mongoose.model('Story', StorySchema);
const Notification = mongoose.model('Notification', NotificationSchema);

const safeUser = (u) => { if (!u) return null; const o = u.toObject(); delete o.password; return o; };

// ===== FRONTEND =====
app.get('/', (req, res) => {
  const p1 = path.join(__dirname, 'public', 'home.html');
  const p2 = path.join(__dirname, 'home.html');
  if (fs.existsSync(p1)) return res.sendFile(p1);
  if (fs.existsSync(p2)) return res.sendFile(p2);
  res.json({ status: 'VibeLoop OK - MongoDB + Cloudinary' });
});

// ===== AUTH =====
app.post('/register', async (req, res) => {
  try {
    const { username, email, password, fullName } = req.body;
    if (!username || !email || !password) return res.status(400).json({ message: 'Missing fields' });
    const exists = await User.findOne({ $or: [{ username }, { email }] });
    if (exists) return res.status(400).json({ message: 'User already exists' });
    const user = new User({ username, email, password, fullName: fullName || username });
    await user.save();
    res.json(safeUser(user));
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/login', async (req, res) => {
  try {
    const u = await User.findOne({ email: req.body.email, password: req.body.password });
    if (!u) return res.status(401).json({ message: 'Invalid email or password' });
    res.json(safeUser(u));
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// ===== USERS =====
app.get('/users', async (req, res) => {
  const all = await User.find().sort({ createdAt: -1 });
  res.json(all.map(safeUser));
});

app.get('/user/:username', async (req, res) => {
  const u = await User.findOne({ username: req.params.username });
  if (!u) return res.status(404).json({ message: 'User not found' });
  const s = safeUser(u);
  s.posts = await Post.find({ username: u.username }).sort({ time: -1 });
  s.stories = await Story.find({ username: u.username, time: { $gt: Date.now() - 48 * 60 * 60 * 1000 } }).sort({ time: -1 });
  res.json(s);
});

app.post('/update-profile', async (req, res) => {
  const u = await User.findOne({ username: req.body.username });
  if (!u) return res.status(404).json({ message: 'User not found' });
  if (req.body.fullName !== undefined) u.fullName = req.body.fullName;
  if (req.body.bio !== undefined) u.bio = req.body.bio;
  if (req.body.profilePic !== undefined) u.profilePic = req.body.profilePic;
  if (req.body.coverPic !== undefined) u.coverPic = req.body.coverPic;
  await u.save();
  res.json(safeUser(u));
});

// ===== UPLOAD - CLOUDINARY =====
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No file' });
  const stream = cloudinary.uploader.upload_stream({ folder: 'vibeloop', resource_type: 'auto' }, (error, result) => {
    if (error) return res.status(500).json({ message: error.message });
    res.json({ url: result.secure_url, secure_url: result.secure_url });
  });
  stream.end(req.file.buffer);
});

// ===== POSTS =====
app.get('/posts', async (req, res) => {
  const all = await Post.find().sort({ time: -1 });
  res.json(all);
});

app.post('/posts', async (req, res) => {
  try {
    const { username, email, caption, media, image, privacy, tags } = req.body;
    if (!username) return res.status(400).json({ message: 'username required' });
    const p = new Post({ username, email: email || '', caption: caption || '', media: media || image || '', image: media || image || '', privacy: privacy || 'Public', tags: tags || '', time: Date.now() });
    await p.save();
    res.json(p);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/posts/:id/like', async (req, res) => {
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Post not found' });
  const idx = p.likedBy.indexOf(req.body.username);
  if (idx > -1) { p.likedBy.splice(idx, 1); p.likes--; } else { p.likedBy.push(req.body.username); p.likes++; }
  await p.save();
  res.json(p);
});

app.post('/posts/:id/comment', async (req, res) => {
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Post not found' });
  p.comments.push({ username: req.body.username, text: req.body.text, time: Date.now() });
  await p.save();
  res.json(p);
});

app.post('/posts/:id/share', async (req, res) => {
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Post not found' });
  p.shares = (p.shares || 0) + 1;
  await p.save();
  res.json(p);
});

app.post('/posts/:id/save', async (req, res) => {
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Post not found' });
  p.saves = (p.saves || 0) + 1;
  await p.save();
  res.json(p);
});

app.delete('/posts/:id', async (req, res) => {
  await Post.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// ===== FOLLOW =====
app.post('/follow', async (req, res) => {
  const a = await User.findOne({ username: req.body.follower });
  const b = await User.findOne({ username: req.body.following });
  if (!a || !b) return res.status(404).json({ message: 'User not found' });
  let isFollowing;
  if (a.following.includes(req.body.following)) {
    a.following = a.following.filter(x => x !== req.body.following);
    b.followers = b.followers.filter(x => x !== req.body.follower);
    isFollowing = false;
  } else {
    a.following.push(req.body.following);
    b.followers.push(req.body.follower);
    isFollowing = true;
  }
  await a.save();
  await b.save();
  res.json({ isFollowing });
});

app.get('/is-following/:follower/:following', async (req, res) => {
  const a = await User.findOne({ username: req.params.follower });
  res.json({ isFollowing: a ? a.following.includes(req.params.following) : false });
});

// ===== STORIES - 48H =====
app.get('/stories', async (req, res) => {
  await Story.deleteMany({ time: { $lt: Date.now() - 48 * 60 * 60 * 1000 } });
  const all = await Story.find().sort({ time: -1 });
  res.json(all);
});

app.post('/stories', async (req, res) => {
  try {
    const m = req.body.media || req.body.image || '';
    if (!req.body.username || !m) return res.status(400).json({ message: 'username and media required' });
    const s = new Story({ username: req.body.username, media: m, image: m, caption: req.body.caption || '', time: Date.now(), createdAt: Date.now() });
    await s.save();
    res.json(s);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/stories/:id', async (req, res) => {
  await Story.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// ===== NOTIFICATIONS =====
app.get('/notifications/:username', async (req, res) => {
  const n = await Notification.find({ to: req.params.username }).sort({ time: -1 });
  res.json(n);
});

app.post('/notifications', async (req, res) => {
  const n = new Notification({ ...req.body, time: Date.now() });
  await n.save();
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('VibeLoop MongoDB + Cloudinary running on ' + PORT));
