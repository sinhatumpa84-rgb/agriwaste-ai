# AgriWaste AI workspace guidance

- This is a React 19 + TypeScript + Vite demo. Preserve the existing React/Vite stack and run `npm run build` after code changes.
- Keep the interface responsive and accessible; honor reduced-motion preferences.
- Sensor readings, charts, and environmental estimates remain illustrative. AI chat, recommendations, and text-based waste analysis use the server-side Groq API only when `GROQ_API_KEY` is configured and an actual request succeeds; never imply success on configuration alone. No backend database or hardware connection exists.
- Persist only appropriate demo state in browser localStorage. Do not add credentials or API keys to frontend code.
- Groq credentials belong only in the ignored `backend/.env`; never add them to frontend variables, source, logs, or documentation. Keep environment templates blank.
- The source PDF was not available when the current content was built. The backend knowledge retriever uses the source-attributed agricultural knowledge file and available README/project guidance; do not claim other files or a dataset were consulted.
