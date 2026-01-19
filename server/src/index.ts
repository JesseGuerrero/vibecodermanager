import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import path from 'path';
import reposRouter from './routes/repos';
import commitsRouter from './routes/commits';
import claudeRouter from './routes/claude';
import tasksRouter from './routes/tasks';

const app = express();
const PORT = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';

app.use(cors());
// Compression with filter to skip SSE streams
app.use(compression({
  filter: (req, res) => {
    if (req.headers.accept === 'text/event-stream') {
      return false;
    }
    return compression.filter(req, res);
  }
}));
app.use(express.json());

app.use('/api/repos', reposRouter);
app.use('/api/commits', commitsRouter);
app.use('/api/claude', claudeRouter);
app.use('/api/tasks', tasksRouter);

// Serve static frontend in production
if (isProduction) {
  const buildPath = path.join(__dirname, '../../build');
  app.use(express.static(buildPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(buildPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
