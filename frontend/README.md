# SmartCare AI frontend

React, TypeScript, Vite, Tailwind CSS, and React Router client.

```sh
cd frontend
npm install
cp .env.example .env
npm run dev
```

The API base defaults to `http://localhost:8000/api`; override using `VITE_API_BASE_URL`. The frontend never stores or receives an LLM provider key or API token. Browser authentication uses a Django session in an HttpOnly cookie; unsafe API requests include a CSRF token held only in memory. Native mobile clients continue to use DRF token authentication.

## Use on any device

The same responsive app can be opened in a desktop or mobile browser. It is configured as a Progressive Web App (PWA), so after deployment to an HTTPS domain a visitor can install it from the browser on supported phones, tablets, and computers. On iPhone/iPad, open the site in Safari and use **Share → Add to Home Screen**. On Android, use Chrome's **Install app** or **Add to Home screen** menu. On desktop, use the browser's install icon/menu when available.

The PWA intentionally caches only a generic offline notice. It does not cache API responses or account/health data. Core features therefore require an internet connection and the deployed backend.

### Production deployment

1. Set `VITE_API_BASE_URL` to the public HTTPS API base, such as `https://api.example.com/api` (no trailing slash required), before building.
2. Build with `npm run build` and deploy `dist/` to an HTTPS static host.
3. Configure the backend's allowed CORS origin and `CSRF_TRUSTED_ORIGINS` for the exact HTTPS site origin, then deploy the Django API over HTTPS. Credentialed CORS and compatible cookie settings are required. Keep the frontend and API on the same site where possible; cross-site deployments require `AUTH_COOKIE_SAMESITE=None` and `AUTH_COOKIE_SECURE=True`.
4. Test sign-in, session restoration, sign-out, and the main patient/doctor/admin workflows from iOS Safari, Android Chrome, and a desktop browser before inviting customers.

Local development URLs such as `http://localhost` are not usable by other devices. For cross-device use, deploy both frontend and API to reachable HTTPS domains.
