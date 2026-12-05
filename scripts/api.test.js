import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import axios from 'axios';

delete process.env.TMDB_API_KEY;
axios.defaults.adapter = async config => ({
  status: 200, statusText: 'OK', headers: {}, config,
  data: { results: [
    { id: 101, title: 'Test movie', media_type: 'movie' },
    { id: 102, name: 'Test series', media_type: 'tv' },
    { id: 103, name: 'Test person', media_type: 'person' },
  ] },
});
const { default: handler } = await import('../api/router.js');
test('health, missing config, search, existing routes, and invalid media', async t => {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = route => fetch(base + route);
  assert.deepEqual(await (await get('/api/health')).json(), {ok:true,catalogConfigured:false});
  assert.equal((await get('/api/movies/trending')).status, 503);
  process.env.TMDB_API_KEY='unit-test-value';
  assert.deepEqual(await (await get('/api/health')).json(), {ok:true,catalogConfigured:true});
  assert.equal((await get('/api/movies/trending')).status, 200);
  assert.equal((await get('/api/tv/popular?page=2')).status, 200);
  assert.equal((await get('/api/router?__route=tv%2Fpopular&page=2')).status, 200);
  assert.equal((await get('/api/router?__route=..%2Fprivate')).status, 404);
  const data = await (await get('/api/search?q=test')).json();
  assert.deepEqual(data.results.map(r => r.media_type), ['movie','tv']);
  assert.equal((await get('/api/reviews/account/1')).status, 400);
  assert.equal((await get('/api/reviews/movie/bad')).status, 400);
  assert.equal((await get('/api/no-such-route')).status, 404);
  assert.equal((await fetch(base + '/api/search', {method:'POST'})).status, 405);
});
