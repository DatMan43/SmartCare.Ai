# Architecture notes

```text
React/Vite browser
   | REST + DRF token authentication
   v
Django REST API ---- PostgreSQL (SQLite for local development)
   |-- Accounts and owner-scoped patient records
   |-- Symptom assessments + emergency phrase safety check
   |-- Verified doctor and facility directories
   |-- Published health information
   `-- Chat history -> server-side configurable LLM endpoint
```

The client is not trusted for authorization. Sensitive records must be filtered by authenticated user at the API layer. Directory content is not prepopulated: admins are responsible for adding and verifying local sources.
