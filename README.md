<div align="center">
  <h1>FilmFolks</h1>
  <p>A movie and TV discovery app for exploring the TMDB catalog, saving a watchlist, and joining title discussions.</p>
  <p>
    <a href="https://film-folks.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-000000?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Live Demo" /></a>
    <a href="#getting-started"><img src="https://img.shields.io/badge/Getting_Started-1D4ED8?style=for-the-badge" alt="Getting Started" /></a>
    <a href="#firebase-setup"><img src="https://img.shields.io/badge/Account_Setup-334155?style=for-the-badge" alt="Account Setup" /></a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/React-087EA4?style=for-the-badge&amp;logo=react&amp;logoColor=white" alt="React" />
    <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/Express-30363D?style=for-the-badge&amp;logo=express&amp;logoColor=white" alt="Express" />
    <img src="https://img.shields.io/badge/Firebase-C9501A?style=for-the-badge&amp;logo=firebase&amp;logoColor=white" alt="Firebase" />
    <img src="https://img.shields.io/badge/TMDB-017D75?style=for-the-badge&amp;logo=themoviedatabase&amp;logoColor=white" alt="TMDB" />
  </p>
</div>

---

## Features

- Browse, search, and filter movies and TV shows. Title pages show metadata and link to available YouTube trailers.
- Save titles to **My List** as a guest, or sign in to sync a private watchlist across devices.
- Join per-title discussions and give movies a separate 1–5 star FilmFolks rating.

## Getting Started

1. Use Node.js 22 and run `npm ci` from the repository root.
2. Set the TMDB v3 key as `TMDB_API_KEY` in an ignored `backend/.env` or export it in your shell. Never put this key in browser code or commit the file.
3. Run `npm run dev`. The frontend uses a same-origin API path.
4. Run `npm test` and `npm run build`. Run `npm start` to serve the production build locally.

## Accounts and storage

Without Firebase configuration, the site continues to browse and save a guest watchlist on the current device. For accounts, FilmFolks uses Firebase Authentication (email/password) and Cloud Firestore. A signed-in user's list is private to that Firebase UID. Importing the device's guest list into an account is optional and requires an explicit click. Comments are readable for everyone on a title; only a signed-in author can edit or delete their own comments. Firebase account emails are not saved in comments.

### Firebase setup

1. Use the FilmFolks Firebase project, or a dedicated project if the original is unavailable. Enable **Email/Password** in Firebase Authentication and create a Firestore database if one doesn't exist. Configure the provider's password policy and email enumeration protection as appropriate.
2. Register a Web app and copy its public SDK config object as JSON into `VITE_FIREBASE_WEB_CONFIG` (an ignored `frontend/.env.local` in development, or a Vercel environment variable before building). Only the browser SDK fields `apiKey`, `appId`, `authDomain`, and `projectId` are used. This is distinct from the private TMDB key. Never put a Firebase Admin/service-account key in Vercel's frontend variables.
3. Publish the tested `firestore.rules` in a dedicated project. If reusing a shared project, review and merge the two FilmFolks collection rules with its existing rules instead of overwriting unrelated rules, and make sure no broader allow rule bypasses them.
4. In Authentication settings, authorize the exact app domain(s) for web sign-in flows. Configure Vercel **Preview** first and verify sign-up, password reset, author-only comment editing, movie ratings, and same-account sync before configuring **Production**.
5. Set `VITE_FIREBASE_DATA_ENABLED=1` and rebuild only after publishing and checking the rules. Without that flag, Firebase Authentication can run, but the app does not connect to Firestore. After enabling sync, users who saved titles while signed in on an auth-only preview can choose **Import previous watchlist** under **My List** to bring that device’s saves into the same account.
6. For local testing without any account or production keys, use the Firebase Local Emulator Suite (`demo-filmfolks`) with `VITE_FIREBASE_EMULATOR=1`, then run the app in Vite development mode. To test rules with the CLI and Java installed:
   ```sh
   firebase emulators:exec --project demo-filmfolks --only firestore "npm run test:rules"
   ```

Movie details show a separate FilmFolks rating (1–5 stars) alongside the TMDB score. Individual votes are private to the account. The public count and mean update atomically when that account adds, changes, or removes a vote.

## Deploy to Vercel

Link the repository root to the FilmFolks project. The repository's `vercel.json` builds the React app and hosts the Express API as a same-origin Vercel Function. Configure the server-side `TMDB_API_KEY` in Vercel. Production and Preview each need a key if both should show a live catalog. Set the public Firebase Web config for each environment where sign-in is enabled, and redeploy after a variable change.

Check `/`, a deep link like `/movies` or `/account`, and `/api/health`. Health reports whether the catalog is configured without returning the key. Check `/api/movies/trending` to verify the upstream connection.

This product uses the TMDB API but is not endorsed or certified by TMDB.
