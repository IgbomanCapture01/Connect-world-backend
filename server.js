const express = require('express');
const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.send('Connect World Backend is running!');
});

app.get('/api/posts', (req, res) => {
  res.json([
    { id: 1, user: 'alex', caption: 'Hello Connect World!' }
  ]);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Running on ' + PORT);
});
