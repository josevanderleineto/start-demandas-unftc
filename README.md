# keepalive-vercel (Reminder Worker)

API separada para monitorar a planilha e enviar lembretes mesmo com o sistema local desligado.

## O que faz

- Lê demandas da planilha Google Sheets
- Filtra demandas com prazo: amanhã, hoje, atrasadas
- Envia e-mail de lembrete
- Executa automaticamente em dias úteis às 10:00 (America/Bahia), via cron Vercel em UTC (`13:00`)

## Endpoints

- `GET /api/health` status simples
- `GET/POST /api/reminders-run` execução manual dos lembretes
- `GET /api/cron-reminders` endpoint usado pelo cron da Vercel

## Variáveis de ambiente

- `SPREADSHEET_ID`
- `SHEET_NAME`
- `GOOGLE_CREDENTIALS_JSON`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASS`
- `EMAIL_FROM`
- `CRON_SECRET` (opcional, recomendado)

## Cron

Configurado em `vercel.json`:

- `0 13 * * 1-5` (13:00 UTC = 10:00 America/Bahia)

## Importante

Essa API é independente do sistema principal local.
Mesmo com o app local desligado, os lembretes continuam sendo enviados pela Vercel.
