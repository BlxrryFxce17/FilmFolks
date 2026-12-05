import axios from 'axios';

const client = axios.create({ baseURL: 'https://api.themoviedb.org/3', timeout: 5500 });
export async function getFromTMDB(endpoint, params = {}) {
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!apiKey) throw new Error('TMDB is not configured');
  try {
    const res = await client.get(endpoint, { params: { ...params, api_key: apiKey } });
    return res.data;
  } catch (error) {
    throw new Error('TMDB request failed (' + (error.response?.status || 'network error') + ')');
  }
}
