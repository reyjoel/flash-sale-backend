import express from 'express';
import cors from 'cors';
import saleRouter from './routes/sale';
import { errorHandler } from './middleware/errorHandler';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/sale', saleRouter);

app.use(errorHandler);

export default app;
