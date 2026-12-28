```
npm install
npm run dev
```

```
open http://localhost:3000
```

## AI meal estimates

`POST /api/ai/meal` sends 1 to 4 photos of a meal (JPEG, PNG or WebP, 5 MB each, base64
without a `data:` prefix), an optional `description` (500 characters) and the app's
`language`, to the provider set in `.env`. The prompt is fixed on the server
(`src/ai/meal.ts`), and the provider answers in JSON that follows a schema. It returns the
whole portion, `{ "ok": true, "name", "grams", "kcal", "protein", "carbs", "fat" }`, or
`{ "ok": false, "reason": "not_food" | "unclear" }`. An impossible answer (zero grams, macros
heavier than the portion…) is a 502 `ai_failed`. Nothing is stored.

Set `AI_PROVIDER` (`claude` or `gemini`), `AI_MODEL`, and `ANTHROPIC_API_KEY` or
`GEMINI_API_KEY` (see `.env.example`). Without them, it answers 503 `ai_unavailable`. It needs
a session and consent version 3 (403 `consent_required` before: agree with
`POST /api/auth/consent`), and allows 10 requests a minute and 100 a day per user.

```
curl -b 'session=YOUR_SESSION' -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d '{"language":"en","description":"Half eaten","images":[{"mediaType":"image/jpeg","data":"'"$(base64 -w0 meal.jpg)"'"}]}' \
  http://localhost:3000/api/ai/meal
```
