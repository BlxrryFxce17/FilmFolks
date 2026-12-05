import express from 'express';
import movies from './routes/movies.js';
import genres from './routes/genres.js';
import tv from './routes/tv.js';
import details from './routes/reviews.js';
import { getFromTMDB } from './utils/tmdb.js';

const app = express();
app.disable('x-powered-by');
const router = express.Router();
router.get('/health', (_req, res) => res.json({ ok: true, catalogConfigured: Boolean(process.env.TMDB_API_KEY?.trim()) }));
router.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).json({ error: 'Method not allowed.' });
  if (!process.env.TMDB_API_KEY?.trim()) return res.status(503).json({ error: 'The movie catalog is not configured yet.' });
  res.set('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=300');
  next();
});
router.get('/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  if (!query) return res.json({ results: [], page: 1, total_pages: 0 });
  const kind = ['movie', 'tv'].includes(req.query.kind) ? req.query.kind : 'multi';
  const page = Math.max(1, Math.min(500, parseInt(req.query.page, 10) || 1));
  try {
    const data = await getFromTMDB('/search/' + kind, { query, page, language: 'en-US', include_adult: false });
    const results = (data.results ?? [])
      .filter(item => kind !== 'multi' || ['movie', 'tv'].includes(item.media_type))
      .map(item => ({ ...item, media_type: kind === 'multi' ? item.media_type : kind }));
    res.json({ ...data, results });
  } catch {
    res.set('Cache-Control', 'no-store').status(502).json({ error: 'Search is unavailable right now.' });
  }
});
router.use('/movies', movies);
router.use('/genres', genres);
router.use('/tv', tv);
router.use('/reviews', details);
router.use((_req, res) => res.set('Cache-Control', 'no-store').status(404).json({ error: 'API route not found.' }));
app.use('/api', router);
export default app;
