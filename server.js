const express = require('express');
const path = require('path');
const app = express();
app.use(express.json());
app.use(express.static(__dirname));

let users = [];
let posts = [
  { id: 1, user: 'alex', caption: 'Hello Connect World!' }
];
let messages = [];
let gameScores = [];

// HOME - SHOW THE APP
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// SIGN UP
app.post('/api/signup', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.json({ success: false, message: 'Please fill all fields' });
  }
  const existing = users.find(u => u.email === email);
  if (existing) {
    return res.json({ success: false, message: 'Email already exists' });
  }
  const newUser = { id: users.length + 1, name, email, password };
  users.push(newUser);
  res.json({ success: true, message: 'Account created!', user: { id: newUser.id, name, email } });
});

// LOGIN
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) {
    return res.json({ success: false, message: 'Wrong email or password' });
  }
  res.json({ success: true, message: 'Login successful!', user: { id: user.id, name: user.name, email: user.email } });
});

// POSTS
app.get('/api/posts', (req, res) => {
  res.json(posts);
});
app.post('/api/posts', (req, res) => {
  const { user, caption } = req.body;
  if (!user || !caption) {
    return res.json({ success: false, message: 'User and caption needed' });
  }
  const newPost = { id: posts.length + 1, user, caption, likes: 0, time: new Date().toString() };
  posts.push(newPost);
  res.json({ success: true, message: 'Post created!', post: newPost });
});

// CHAT
app.get('/api/messages', (req, res) => {
  res.json(messages);
});
app.post('/api/messages', (req, res) => {
  const { from, to, text } = req.body;
  if (!from || !to || !text) {
    return res.json({ success: false, message: 'From, To and Text needed' });
  }
  const newMessage = { id: messages.length + 1, from, to, text, time: new Date().toString() };
  messages.push(newMessage);
  res.json({ success: true, message: 'Message sent!', chat: newMessage });
});

// GAMES
app.post('/api/games/score', (req, res) => {
  const { user, game, score } = req.body;
  if (!user || !game || score === undefined) {
    return res.json({ success: false, message: 'User, game and score needed' });
  }
  const newScore = { id: gameScores.length + 1, user, game, score, time: new Date().toString() };
  gameScores.push(newScore);
  res.json({ success: true, message: 'Score saved!', score: newScore });
});
app.get('/api/games/leaderboard', (req, res) => {
  const sorted = [...gameScores].sort((a, b) => b.score - a.score);
  res.json(sorted.slice(0, 10));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Running on ' + PORT);
});
