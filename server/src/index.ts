import express from 'express';
import cors from 'cors';
import { connectDB } from './db';
import reposRouter from './routes/repos';
import commitsRouter from './routes/commits';
import claudeRouter from './routes/claude';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/repos', reposRouter);
app.use('/api/commits', commitsRouter);
app.use('/api/claude', claudeRouter);

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
