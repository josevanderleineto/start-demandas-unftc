import run from './reminders-run.js';

export default async function handler(req, res) {
  return run(req, res);
}
