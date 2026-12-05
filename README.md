# FilmFolks

A React and Express movie discovery app powered by the TMDB API. Browse movies and series, search and filter the catalog, open title pages, watch available YouTube trailers, and save favorites to **My List**. My List is stored in the current browser; there’s no account login in this version.

## Run locally

1. Install Node.js 22, then run `npm ci` from the repository root.
2. Set `TMDB_API_KEY` in a local, ignored `backend/.env` or export it in your shell. Use a TMDB v3 API key. Never commit the file or add this key to a frontend environment variable.
3. Run `npm run dev`. Vite proxies frontend API requests to Express on port 5000.
4. Run `npm test` for API smoke tests and `npm run build` for a production build. Run `npm start` to serve the built site and API locally.

## Deploy to Vercel

Link the repository root to the existing FilmFolks project. The repository's `vercel.json` builds the React app and hosts the Express API as a same-origin Vercel Function. Configure the server-side `TMDB_API_KEY` in the project's environment variables. Production and Preview each need a key if both should show a live catalog.

After deployment, check the homepage, a deep link such as `/movies`, and `/api/health`. The health route reports whether the catalog is configured without returning the key. Check `/api/movies/trending` to verify that TMDB is responding.

This product uses the TMDB API but is not endorsed or certified by TMDB.
