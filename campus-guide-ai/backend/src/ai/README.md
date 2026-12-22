# Campus Guide-AI — Chat Backend Update

This update adds:
- POST /api/chat
- Gemini for general answers and natural phrasing grounded in campus records
- Neon verified-campus context before campus answers are generated
- strict no-guessing campus instructions
- /api/health AI key configuration status

## Files to copy
- src/ai/gemini.js
- src/routes/chat.js
- .env.example

## Environment variables
Keep API keys only in backend/.env. Never put them in React/Vite frontend code.

Required for AI:
GEMINI_API_KEY=...

Optional model names:
GEMINI_MODEL=gemini-3.8-flash

## Test
Restart backend:

npm run dev

Open:
http://localhost:5000/api/health

Then POST JSON to:
http://localhost:5000/api/chat

Body:
{"message":"Explain computer networks"}
