# Book interactions deployment

## Render web service

The production website service is `Kha-dija`, using `npm install` as its build command and `npm start` as its start command. The separate `mcp-laybarary` service must remain on its existing MCP branch and `npm run start:mcp` command.

For rollout, configure the `Kha-dija` service to use the reviewed and approved `feature/book-interactions-render` branch. Keep the repository root as the root directory. No new environment variables are required; retain the existing `MONGODB_URI`, `DB_NAME`, and `SESSION_SECRET`.

## Database preparation

Run this one-time command from a trusted environment with the same `MONGODB_URI` and `DB_NAME` as the website:

```bash
npm run migrate:interactions
```

It creates unique indexes for one like and one rating per account per book, plus a recent-comments lookup index. The web application does not create indexes during public requests. Do not run the migration until the target database has been confirmed.

## Post-deploy verification

- `GET /api/health` returns HTTP 200.
- Anonymous visitors can read interaction summaries and comments.
- Anonymous visitors receive HTTP 401 for like, comment, and rating writes.
- Logged-in users can like/unlike, comment, and rate from 1 to 5.
- Repeated likes and ratings do not create duplicates.
- Only admins can delete comments.
- Existing book catalogue, reader, login, events, and separate MCP service continue to work.

This branch does not deploy Render or alter the production database by itself.
