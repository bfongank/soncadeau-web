// Petits outils communs aux fonctions serveur.

/** Erreur dont le message peut être montré tel quel au client. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export const readJson = async (request) => {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
};

/** Variable d'environnement obligatoire : message clair si elle manque. */
export const requireEnv = (name) => {
  const value = process.env[name];
  if (!value) throw new HttpError(500, `Configuration serveur incomplète : ${name} n'est pas définie.`);
  return value;
};

/** Enveloppe une fonction : méthode POST exigée, erreurs converties en JSON. */
export const handler = (fn, { method = 'POST' } = {}) => async (request, context) => {
  if (method && request.method !== method) return json(405, { error: 'Méthode non autorisée.' });
  try {
    return json(200, await fn(request, context));
  } catch (error) {
    if (error instanceof HttpError) return json(error.status, { error: error.message });
    console.error(error);
    return json(500, { error: 'Erreur interne du serveur de paiement.' });
  }
};
