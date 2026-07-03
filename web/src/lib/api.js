const isJson = (headers) => String(headers.get('content-type') || '').includes('application/json');

export async function request(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = isJson(response.headers) ? await response.json() : await response.text();
  if (!response.ok) {
    const error = typeof data === 'object' && data?.error ? data.error : response.statusText || 'request failed';
    throw new Error(error);
  }
  return data;
}

export function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}
