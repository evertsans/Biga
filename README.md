# Biga

Projeto fullstack em desenvolvimento por [Everton Santos](https://github.com/evertsans).

## Tecnologias

- **Backend:** Python + Django
- **Frontend:** JavaScript + Vite
- **Mobile:** estrutura inicial

## Estrutura

```
Biga/
├── backend/    # API e regras de negócio (Django)
├── frontend/   # Interface web (Vite)
└── mobile/     # App mobile (em construção)
```

## Como rodar

Backend:

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install django
python manage.py migrate
python manage.py runserver
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

## Configuração

A chave secreta do Django é lida da variável de ambiente `DJANGO_SECRET_KEY`. Em desenvolvimento local há um valor padrão apenas para testes — nunca use esse padrão em produção.

## Status

Em desenvolvimento.
