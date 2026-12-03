# Deploy the frontend with Dokploy

Deploy `EDTECH_FE` as a **second Dokploy Application** from its GitHub repository. Choose the **Dockerfile** build type, context `.`, and Dockerfile path `Dockerfile`. The image needs no build arguments or Compose file. Assign your public domain to this application with container port `80`.

Set these **runtime** variables in Dokploy's Environment tab:

| Variable | Value |
| --- | --- |
| `API_HOST` | The backend application's internal service hostname shown by Dokploy |
| `API_PORT` | The backend's `PORT` value, for example `3000` |
| `PUBLIC_API_BASE_URL` | `/api/v1` |
| `DAILY_GOAL` | `30` (or another positive integer) |
| `USE_FIXTURES` | `false` |

The frontend Nginx server sends `/api/` to `API_HOST:API_PORT` on the internal Docker network. It resolves the backend service name at request time, so a backend restart does not require rebuilding the frontend. The browser uses the same frontend domain for API calls and login cookies. The public domain belongs on the frontend; the backend can remain internal.

The backend application needs a Dokploy MongoDB database's **Internal Connection URL** as `MONGODB_URI`. Deploy MongoDB first, then the backend, then this frontend. Keep the frontend and backend on a network they both share; Dokploy uses `dokploy-network` by default. See [backend deployment](https://github.com/palsouvick/EDTECH_BE/blob/main/DOKPLOY.md) and [Dokploy networks](https://docs.dokploy.com/docs/core/networks).

`VITE_*` values in [.env.example](.env.example) are for local Vite development. Dokploy's runtime variables above generate `/runtime-config.js` when the frontend container starts, so changing the API host or public settings only requires a redeploy, not a new image build.
