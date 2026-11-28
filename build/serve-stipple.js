import express from 'express';
import { resolve } from 'node:path';

const app = express();
const port = Number(process.env.PORT ?? 43817);
app.disable('x-powered-by');
app.use(express.static(resolve(import.meta.dirname, '../dist')));
app.listen(port, '127.0.0.1', error => {
    if (error) throw error;
    console.log(`Stipple · http://127.0.0.1:${port}`);
});
