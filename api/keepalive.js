export default async function handler(req, res) {
  const target = process.env.KEEPALIVE_TARGET_URL;
  const token = process.env.KEEPALIVE_TOKEN || '';

  if (!target) {
    return res.status(400).json({
      ok: false,
      error: 'KEEPALIVE_TARGET_URL não configurado.'
    });
  }

  try {
    const headers = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(target, {
      method: 'GET',
      headers,
      cache: 'no-store'
    });

    const text = await response.text();

    return res.status(200).json({
      ok: response.ok,
      target,
      status: response.status,
      bodyPreview: text.slice(0, 300)
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      target,
      error: error.message
    });
  }
}
