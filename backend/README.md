```
npm install
npm run dev
```

```
open http://localhost:3000
```

## AI requests

`POST /api/ai/ask` sends a prompt and up to 4 photos (JPEG, PNG or WebP, 5 MB each, base64
without a `data:` prefix) to the provider set in `.env`, and returns `{ "text": "…" }`. The
API keys stay on the server. Set `AI_PROVIDER` (`claude` or `gemini`), `AI_MODEL`, and
`ANTHROPIC_API_KEY` or `GEMINI_API_KEY` (see `.env.example`). Without them, it answers 503.

It needs a session and consent version 3 (403 `consent_required` before: agree with
`POST /api/auth/consent`), and allows 10 requests a minute and 100 a day per user.

```
curl -b 'session=YOUR_SESSION' -H 'Origin: http://localhost:3000' \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"What is in this photo?","images":[{"mediaType":"image/jpeg","data":"'"$(base64 -w0 meal.jpg)"'"}]}' \
  http://localhost:3000/api/ai/ask
```
