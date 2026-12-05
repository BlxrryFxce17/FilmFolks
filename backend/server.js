import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import app from './app.js';

if (process.env.NODE_ENV !== 'production') {
  dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)), quiet: true });
  dotenv.config({ quiet: true });
}
const port = Number(process.env.PORT) || 5000;
app.listen(port, () => console.log('FilmFolks API listening on port ' + port));
