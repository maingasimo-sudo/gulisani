# Gulisani

Classified ads for Zambia. "Gulisani" means "you sell" in Nyanja.

- `frontend/` the website (React)
- `backend/` the server (Node, Express, MySQL). Hostinger runs this folder.
- `backend/build/` the finished website that the server sends out. Made by `scripts/build.sh`, never edited by hand.

## Making a change

1. Edit the code in `frontend/src` or `backend`.
2. Run `./scripts/build.sh`.
3. Commit and push to `main`. Hostinger deploys it.

The database updates itself when the server starts (`backend/config/migrate.js`). It only adds tables and columns, and widens two old fixed lists.

## Settings

Every setting is listed in `backend/.env.example`. On Hostinger they go in the Node app's environment variables.

- `ADMIN_EMAILS`: the owner's email. Sign up on the site with that email first, then set this.
- `SMTP_*`: switches on password reset and email alerts.
- `FLW_SECRET_KEY` and `FLW_WEBHOOK_HASH`: switch on payments. In Flutterwave, set the webhook to `https://gulisani.com/api/payments/webhook`.

Prices and early access are changed on the Admin page, not in code.

## Tests

`cd backend && TEST_DB_PORT=3306 npm test` (needs a local MySQL with a `gulitest` user; it wipes a database called `gulisani_test`).
