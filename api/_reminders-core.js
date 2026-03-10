import { google } from 'googleapis';
import nodemailer from 'nodemailer';

function normalize(value) {
  return String(value || '').trim();
}

function normalizeEmail(value) {
  return normalize(value).toLowerCase();
}

function parseDateBr(dateBr) {
  const raw = normalize(dateBr);
  if (!raw) return null;

  const [dd, mm, yyyy] = raw.split('/');
  if (!dd || !mm || !yyyy) return null;

  const day = Number.parseInt(dd, 10);
  const month = Number.parseInt(mm, 10);
  const year = Number.parseInt(yyyy, 10);

  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return null;

  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;

  return date;
}

function daysDiffFromToday(targetDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const target = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

function shouldSkipStatus(status) {
  const s = normalize(status).toLowerCase();
  return s.includes('conclu') || s.includes('finaliz');
}

function parseGoogleCredentials() {
  const raw = normalize(process.env.GOOGLE_CREDENTIALS_JSON);
  if (!raw) throw new Error('GOOGLE_CREDENTIALS_JSON não configurado.');

  try {
    return JSON.parse(raw);
  } catch {
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8');
      return JSON.parse(decoded);
    } catch {
      throw new Error('GOOGLE_CREDENTIALS_JSON inválido.');
    }
  }
}

function buildTransporter() {
  const host = normalize(process.env.SMTP_HOST);
  const port = Number.parseInt(process.env.SMTP_PORT || '587', 10);
  const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
  const user = normalize(process.env.SMTP_USER).replace(/^"|"$/g, '');
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');

  if (!host || !port || !user || !pass) {
    throw new Error('SMTP_* incompleto no ambiente.');
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

function buildEmailText(demanda, diasRestantes) {
  let contexto = '';
  if (diasRestantes < 0) contexto = `ATENÇÃO: demanda atrasada há ${Math.abs(diasRestantes)} dia(s).`;
  else if (diasRestantes === 0) contexto = 'ATENÇÃO: prazo vence hoje.';
  else contexto = `Lembrete: prazo vence em ${diasRestantes} dia(s).`;

  return `${contexto}\n\nDemanda: ${demanda.demanda}\nResponsável: ${demanda.responsavel}\nDescrição: ${demanda.descricao}\nPrazo: ${demanda.prazo}\nStatus: ${demanda.status}\nPrioridade: ${demanda.prioridade}`;
}

function buildReminderSubject(demanda) {
  return `Lembrete de prazo (#${demanda.demanda})`;
}

async function fetchDemandsFromSheets() {
  const credentials = parseGoogleCredentials();
  const spreadsheetId = normalize(process.env.SPREADSHEET_ID);
  const sheetName = normalize(process.env.SHEET_NAME || 'DEMANDAS');

  if (!spreadsheetId) throw new Error('SPREADSHEET_ID não configurado.');

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });

  const sheets = google.sheets({ version: 'v4', auth });

  const range = `'${sheetName.replace(/'/g, "''")}'!A2:L1000`;
  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range });

  const rows = response.data.values || [];

  return rows.map((row) => ({
    demanda: row[0] || '',
    responsavel: row[1] || '',
    descricao: row[2] || '',
    matricula: row[3] || '',
    email: row[4] || '',
    dataCriacao: row[5] || '',
    prazo: row[6] || '',
    status: row[7] || '',
    prioridade: row[8] || '',
    conclusao: row[9] || '',
    tempoExecucao: row[10] || '',
    alerta: row[11] || '',
  }));
}

export async function runReminders() {
  const transporter = buildTransporter();
  const from = normalize(process.env.EMAIL_FROM).replace(/^"|"$/g, '');
  if (!from) throw new Error('EMAIL_FROM não configurado.');

  const demands = await fetchDemandsFromSheets();

  let avaliadas = 0;
  let enviadas = 0;
  const skipped = [];
  const errors = [];

  for (const d of demands) {
    if (!normalize(d.demanda) || !normalize(d.email) || shouldSkipStatus(d.status)) continue;

    const prazoDate = parseDateBr(d.prazo);
    if (!prazoDate) continue;

    const diasRestantes = daysDiffFromToday(prazoDate);
    if (diasRestantes > 1) continue;

    avaliadas += 1;

    try {
      const to = normalizeEmail(d.email);
      const text = buildEmailText(d, diasRestantes);

      const info = await transporter.sendMail({
        from,
        to,
        subject: buildReminderSubject(d),
        text,
      });

      if (Array.isArray(info.accepted) && info.accepted.length > 0) {
        enviadas += 1;
      } else {
        skipped.push({ demanda: d.demanda, email: d.email, reason: 'accepted vazio' });
      }
    } catch (error) {
      errors.push({ demanda: d.demanda, email: d.email, error: error.message });
    }
  }

  return {
    ok: true,
    now: new Date().toISOString(),
    avaliadas,
    enviadas,
    ignoradas: Math.max(avaliadas - enviadas - errors.length, 0),
    erros: errors,
    skipped,
  };
}
