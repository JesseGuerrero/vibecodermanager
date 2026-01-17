import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import reposRouter from './routes/repos';
import commitsRouter from './routes/commits';
import claudeRouter from './routes/claude';
import tasksRouter from './routes/tasks';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/repos', reposRouter);
app.use('/api/commits', commitsRouter);
app.use('/api/claude', claudeRouter);
app.use('/api/tasks', tasksRouter);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
