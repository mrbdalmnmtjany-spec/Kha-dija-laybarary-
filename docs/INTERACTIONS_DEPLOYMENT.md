# Book interactions deployment

## Render service

The production web service is `Kha-dija`. Its current configured start command is `npm start`, which runs `node server.js`. Keep the separate `mcp-laybarary` service on its MCP start command; do not point it at this web-service branch.

For a controlled rollout, update the `Kha-dija` service branch to `feature/book-interactions-v2` only after reviewing and merging this pull request into the intended deployment branch. Keep:
- Build command: `npm install`
- Start command: `npm start`
- Root directory: repository root

No new environment variables are required. Existing `MONGODB_URI`, `DB_NAME`, and `SESSION_SECRET` must remain configured.

## Database preparation

Before enabling interactions, run the one-time index migration against the same MongoDB database configured for the Kha-dija web service:

```bash
npm run migrate:interactions
```

Run it from a trusted environment with the existing `MONGODB_URI` and `DB_NAME` environment variables. It creates:
- A unique `likes` index on `bookId + userId`
- A unique `ratings` index on `bookId + userId`
- A recent-comments lookup index on `bookId + createdAt`

The web application does not create indexes automatically during public requests. Do not run this migration against an unverified database.

## Verification after deployment

1. `GET /api/health` returns HTTP 200.
2. `GET /api/interactions/:bookId` returns counts for a valid book ID.
3. Anonymous users can read counts and comments but receive HTTP 401 when attempting to like, comment, or rate.
4. A logged-in user can like/unlike, post a comment, and submit a 1–5 rating.
5. Repeated likes and ratings from the same account do not create duplicates.
6. An admin can delete a comment; a normal user cannot.
7. Verify the existing catalogue, reader, authentication, events, and MCP service independently.

This pull request does not deploy or modify the Render service or production database.
