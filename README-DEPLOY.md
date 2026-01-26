# Deploy backend-downloader + conectar con Vercel

## Base URLs
- Swagger: https://TU_BACKEND_URL/docs
- API base: https://TU_BACKEND_URL/api/v1

## Variables de entorno (en tu host)
- CORS_ORIGINS=https://my-downloader-peach.vercel.app,http://localhost:5173

## Front (Vercel)
En tu front usa:
- API_BASE = https://TU_BACKEND_URL

Y llama endpoints como:
- `${API_BASE}/api/v1/...`

## Opción recomendada: Proxy en Vercel (evitar CORS)
En el repo del FRONT crea `vercel.json`:

{
  "rewrites": [
    { "source": "/api/(.*)", "destination": "https://TU_BACKEND_URL/api/$1" }
  ]
}

Luego en el front llamas:
- fetch('/api/v1/...')  // mismo dominio del front
