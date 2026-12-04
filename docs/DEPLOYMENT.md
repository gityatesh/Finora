# Deploying Finora on a single Linux VM (Docker Compose + Caddy)

Live demo: https://finora-yatesh.eastasia.cloudapp.azure.com

1. Create an Ubuntu 24.04 VM (2 vCPU, 4 GB RAM) and open ports 22, 80, 443.
2. Install Docker: `curl -fsSL https://get.docker.com | sudo sh`
3. `git clone` this repo and `git checkout deploy`.
4. Create `.env` with `POSTGRES_PASSWORD`, `JWT_SECRET`, `FRONTEND_URL`, `SEED_DEMO=true`. Never commit it.
5. Edit the domain in `Caddyfile` and `docker-compose.prod.yml` (CORS_ORIGINS).
6. Build the frontend:
   `docker run --rm -v "$PWD/frontend":/app -w /app -e VITE_API_BASE_URL=/api/v1 node:22-alpine sh -c "npm ci && npm run build"`
7. Start everything:
   `docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d`
8. Create demo users (first run only):
   `docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend python -m scripts.seed`

Only ports 80/443 (Caddy) are exposed. The database, backend, AI service, bureau and mail service stay on the internal Docker network.
