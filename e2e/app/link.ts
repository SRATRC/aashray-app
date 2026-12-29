// The line between the app under test and the checks running on the Mac.
export const RUNNER = 'http://localhost:9005';
const realFetch = globalThis.fetch;

export const tell = (path: string, body: object) =>
  realFetch(RUNNER + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.json())
    .catch(() => null);
export const ask = (path: string) => realFetch(RUNNER + path).then((r) => r.json());
