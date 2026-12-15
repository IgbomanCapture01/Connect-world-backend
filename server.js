const express = require('express');
const app = express();
app.use(express.json());

// Temporary users storage - later we will use a real database
let users = [];

app.get('/', (req, res) => {
  res.send('Connect World Backend is running!');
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
  res.json([
    { id: 1, user: 'alex', caption: 'Hello Connect World!' }
  ]);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Running on ' + PORT);
});
