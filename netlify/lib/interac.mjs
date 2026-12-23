// Virements Interac (Canada) : lecture des avis de dépôt automatique reçus
// dans la boîte courriel dédiée, puis rapprochement avec les commandes.
//
// Règles de prudence :
//  - un courriel n'est cru que s'il est authentifié (DKIM + DMARC validés par
//    le serveur de réception, pour le domaine officiel d'Interac) ; un courriel
//    transféré ou non authentifié ne valide jamais une commande tout seul ;
//  - référence + montant exacts → commande payée ; sinon rapprochement de
//    secours (montant + nom, s'il n'y a qu'un seul candidat) ; sinon file de
//    validation manuelle dans l'administration ;
//  - un courriel d'Interac dont le format n'est pas reconnu est signalé.
//
// Variables : INTERAC_SENDER_DOMAINS (défaut « payments.interac.ca »),
// INTERAC_TRUSTED_AUTHSERV (serveur de réception dont on croit l'en-tête
// Authentication-Results ; défaut « mx.google.com » pour Gmail / Google Workspace).
import crypto from 'node:crypto';
import { db } from './firebase.mjs';
import { amountFor, isPaid, markPaid, sameAmount } from './orders.mjs';

const senderDomains = () =>
  (process.env.INTERAC_SENDER_DOMAINS || 'payments.interac.ca').split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
const trustedAuthserv = () => (process.env.INTERAC_TRUSTED_AUTHSERV || 'mx.google.com').trim().toLowerCase();

const inAllowedDomain = (domain) => {
  const value = String(domain || '').toLowerCase().replace(/^@/, '');
  return senderDomains().some((allowed) => value === allowed || value.endsWith(`.${allowed}`));
};

// ---------- Référence de paiement ----------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I
export const newReferenceCode = () =>
  `SC-${Array.from(crypto.randomBytes(6), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('')}`;

const compact = (text) => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------- Authenticité ----------
const unfold = (line) => String(line || '').replace(/\r?\n[ \t]+/g, ' ');

/**
 * Vérifie qu'un courriel vient bien d'Interac.
 * `email` : { from, subject, headerLines: [{ key, line }] } dans l'ordre du message.
 * Seul l'en-tête Authentication-Results le plus haut est lu : c'est celui que
 * notre serveur de réception a ajouté ; ceux du dessous peuvent être forgés.
 */
export const checkAuthenticity = (email) => {
  const reasons = [];
  const fromDomain = String(email.from || '').split('@').pop().toLowerCase();
  if (!inAllowedDomain(fromDomain)) reasons.push(`expéditeur hors domaine Interac (${email.from || 'inconnu'})`);

  const headers = (email.headerLines || []).map((h) => ({ key: String(h.key).toLowerCase(), value: unfold(h.line).replace(/^[^:]*:\s*/, '') }));
  if (
    headers.some((h) => ['resent-from', 'x-forwarded-to', 'x-forwarded-for', 'x-forwarded-encrypted'].includes(h.key)) ||
    /^\s*(fwd?|tr|fw|wg)\s*:/i.test(email.subject || '')
  ) {
    reasons.push('courriel transféré');
  }

  const result = { dkim: 'absent', spf: 'absent', dmarc: 'absent' };
  const top = headers.find((h) => h.key === 'authentication-results');
  if (!top) {
    reasons.push('aucun résultat d’authentification');
  } else {
    const parts = top.value.replace(/\([^)]*\)/g, ' ').split(';').map((part) => part.trim());
    const authserv = (parts.shift() || '').split(/\s+/)[0].toLowerCase();
    if (authserv !== trustedAuthserv()) {
      reasons.push(`authentification émise par « ${authserv} » et non par ${trustedAuthserv()}`);
    } else {
      let dkimAligned = false;
      for (const part of parts) {
        const verdict = /^(dkim|spf|dmarc)\s*=\s*(\w+)/i.exec(part);
        if (!verdict) continue;
        const method = verdict[1].toLowerCase();
        const value = verdict[2].toLowerCase();
        const prop = (name) => (new RegExp(`${name}\\s*=\\s*(\\S+)`, 'i').exec(part)?.[1] || '').split('@').pop();
        if (method === 'dkim') {
          if (value === 'pass' && (inAllowedDomain(prop('header\\.i')) || inAllowedDomain(prop('header\\.d')))) dkimAligned = true;
          if (result.dkim !== 'pass') result.dkim = value;
        } else if (method === 'spf') {
          result.spf = value;
        } else if (method === 'dmarc') {
          result.dmarc = value === 'pass' && inAllowedDomain(prop('header\\.from')) ? 'pass' : value === 'pass' ? 'autre domaine' : value;
        }
      }
      if (!dkimAligned) {
        result.dkim = result.dkim === 'pass' ? 'autre domaine' : result.dkim;
        reasons.push('signature DKIM d’Interac absente ou invalide');
      }
      if (result.dmarc !== 'pass') reasons.push('DMARC non validé');
    }
  }
  return { ok: reasons.length === 0, reasons, ...result };
};

// ---------- Lecture de l'avis ----------
const parseAmount = (raw) => {
  let value = String(raw).replace(/\s/g, '');
  const decimal = /[.,](\d{2})$/.exec(value);
  value = decimal ? `${value.slice(0, -3).replace(/[.,]/g, '')}.${decimal[1]}` : value.replace(/[.,]/g, '');
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
};

const firstMatch = (text, patterns) => {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return '';
};

/** Extrait d'un avis Interac (français ou anglais) : montant, expéditeur, message, n° de référence. */
export const parseInteracEmail = ({ subject = '', text = '' }) => {
  const body = String(text).replace(/\u00a0|\u202f/g, ' ').replace(/[ \t]+/g, ' ');
  const flat = `${subject}\n${body}`;
  const oneLine = flat.replace(/\s+/g, ' ');

  const deposited =
    /automatically deposited|deposited (?:in)?to your|d[ée]pos[ée]e?s? automatiquement|(?:a|ont) [ée]t[ée] d[ée]pos[ée]e?s?|d[ée]p[ôo]t automatique/i.test(oneLine);

  const amountRaw =
    /\$\s?(\d[\d ,.]*\d|\d)\s*\(?\s*(?:CAD|\$ ?CA)?/i.exec(oneLine)?.[1] ||
    /(\d[\d ,.]*\d|\d)\s?\$\s*\(?\s*(?:CAD|CA)?/i.exec(oneLine)?.[1];
  const amount = amountRaw ? parseAmount(amountRaw) : null;

  const senderName = firstMatch(oneLine, [
    /transfer from (.+?) has been/i,
    /virement (?:de fonds )?de (.+?) (?:a|ont) [ée]t[ée]/i,
    /que vous (?:a|ont) envoy[ée]s? (.+?) (?:a|ont) [ée]t[ée]/i,
    /envoy[ée]s? par (.+?) (?:a|ont) [ée]t[ée]/i,
    /(?:^|[:.,!] )([^:.,!]{2,60}?) (?:has )?sent you/i,
    /(?:^|[:.,!] )([^:.,!]{2,60}?) vous a envoy[ée]/i,
  ]).replace(/\s+/g, ' ');

  const messageBlock = /^[ >]*(?:Message|Memo|M[ée]mo)\s*:[ \t]*([\s\S]*?)(?:\n\s*\n|\n[^\n:]{2,40}:|$)/im.exec(body);
  const message = (messageBlock?.[1] || '').replace(/\s+/g, ' ').trim();

  const interacRef = firstMatch(oneLine, [
    /reference number\s*:?\s*([A-Za-z0-9]{6,20})/i,
    /num[ée]ro de r[ée]f[ée]rence\s*:?\s*([A-Za-z0-9]{6,20})/i,
  ]);

  return { recognized: Boolean(deposited && amount), amount, currency: 'CAD', senderName, message, interacRef };
};

// ---------- Rapprochement ----------
const nameTokens = (name) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((token) => token.length >= 2);

export const namesMatch = (a, b) => {
  const left = nameTokens(a);
  const right = new Set(nameTokens(b));
  if (!left.length || !right.size) return false;
  const common = left.filter((token) => right.has(token)).length;
  return common >= Math.min(2, left.length, right.size);
};

/**
 * Décide du sort d'un dépôt. `pendings` : { CODE: { orderId, amount, name } }.
 * Renvoie { decision: 'paid' | 'review', code?, orderId?, match?, reason?, suggestions }.
 */
export const matchDeposit = (deposit, pendings) => {
  const entries = Object.entries(pendings || {}).map(([code, pending]) => ({ code, ...pending }));
  const sameAmountEntries = entries.filter((entry) => sameAmount(entry.amount, deposit.amount));
  const suggestions = sameAmountEntries.map((entry) => entry.orderId);

  const inMessage = compact(deposit.message);
  const byCode = entries.filter((entry) => inMessage.includes(compact(entry.code)));
  if (byCode.length === 1) {
    const [entry] = byCode;
    if (sameAmount(entry.amount, deposit.amount)) {
      return { decision: 'paid', match: 'référence + montant', code: entry.code, orderId: entry.orderId, suggestions };
    }
    return {
      decision: 'review',
      reason: `Référence ${entry.code} reconnue, mais le montant reçu (${deposit.amount} $) diffère du montant attendu (${entry.amount} $).`,
      suggestions: [entry.orderId, ...suggestions.filter((id) => id !== entry.orderId)],
    };
  }

  const byName = sameAmountEntries.filter((entry) => namesMatch(deposit.senderName, entry.name));
  if (byName.length === 1) {
    const [entry] = byName;
    return { decision: 'paid', match: 'montant + nom (référence absente)', code: entry.code, orderId: entry.orderId, suggestions };
  }
  return {
    decision: 'review',
    reason:
      byName.length > 1
        ? 'Référence absente et plusieurs commandes correspondent au montant et au nom.'
        : sameAmountEntries.length
          ? 'Référence absente : le montant correspond à une commande, mais pas le nom de l’expéditeur.'
          : 'Aucune commande en attente ne correspond à ce virement.',
    suggestions,
  };
};

// ---------- Traitement d'un courriel ----------
const looksLikeInterac = (email) =>
  inAllowedDomain(String(email.from || '').split('@').pop()) ||
  /interac|e-?transfer|virement/i.test(`${email.subject} ${email.fromName || ''}`);

/**
 * Traite un courriel reçu : { messageId, from, fromName, subject, text, date, headerLines }.
 * Renvoie le statut enregistré : 'matched', 'review', 'duplicate' ou 'skipped'.
 */
export const processEmail = async (email) => {
  if (!looksLikeInterac(email)) return 'skipped';

  const id = crypto
    .createHash('sha256')
    .update(email.messageId || `${email.from}|${email.date}|${email.subject}`)
    .digest('hex')
    .slice(0, 32);
  const record = {
    status: 'processing',
    receivedAt: email.date || new Date().toISOString(),
    processedAt: new Date().toISOString(),
    from: String(email.from || '').slice(0, 200),
    subject: String(email.subject || '').slice(0, 300),
    excerpt: String(email.text || '').replace(/\s+/g, ' ').trim().slice(0, 600),
  };
  if (!(await db.createIfAbsent(`interacInbox/${id}`, record))) return 'duplicate';

  const finish = async (fields) => {
    await db.set(`interacInbox/${id}`, { ...record, ...fields });
    return fields.status;
  };

  const auth = checkAuthenticity(email);
  const parsed = parseInteracEmail(email);
  const details = {
    auth,
    amount: parsed.amount,
    senderName: parsed.senderName,
    message: parsed.message,
    interacRef: parsed.interacRef,
  };

  if (!auth.ok) {
    return finish({
      ...details,
      status: 'review',
      kind: 'suspect',
      reason: `Courriel NON authentifié (${auth.reasons.join(' ; ')}). Ne validez rien sans voir le dépôt sur le compte bancaire.`,
    });
  }
  if (!parsed.recognized) {
    return finish({
      ...details,
      status: 'review',
      kind: 'unrecognized',
      reason: 'Courriel d’Interac dont le format n’est pas reconnu (ou qui n’est pas un avis de dépôt automatique).',
    });
  }
  if (parsed.interacRef && !(await db.createIfAbsent(`interacDeposits/${parsed.interacRef}`, { inboxId: id, at: record.processedAt }))) {
    return finish({ ...details, status: 'ignored', reason: 'Avis déjà reçu pour ce virement (même numéro de référence Interac).' });
  }

  const outcome = matchDeposit(parsed, await db.get('interacPending'));
  if (outcome.decision === 'paid') {
    const order = await db.get(`orders/${outcome.orderId}`);
    // Le montant reçu doit couvrir la commande telle qu'elle est aujourd'hui en base
    const expected = order ? await amountFor(order, 'interac').catch(() => null) : null;
    if (order && !isPaid(order) && !(expected && sameAmount(expected.amount, parsed.amount))) {
      return finish({
        ...details,
        status: 'review',
        kind: 'payment',
        reason: 'Virement reconnu, mais le contenu de la commande a changé depuis la demande de paiement : à vérifier.',
        suggestions: [outcome.orderId],
      });
    }
    if (order && !isPaid(order)) {
      await markPaid(outcome.orderId, order, {
        method: 'interac',
        transaction: parsed.interacRef || outcome.code,
        amount: parsed.amount,
        currency: 'CAD',
        note: `Virement Interac de ${parsed.senderName || 'expéditeur inconnu'} — rapprochement automatique : ${outcome.match}`,
      });
      await db.update({ [`interacPending/${outcome.code}`]: null });
      return finish({ ...details, status: 'matched', match: outcome.match, orderId: outcome.orderId });
    }
    return finish({
      ...details,
      status: 'review',
      kind: 'payment',
      reason: 'Virement reçu pour une commande déjà payée ou introuvable : un remboursement manuel est peut-être nécessaire.',
      suggestions: [outcome.orderId],
    });
  }
  return finish({ ...details, status: 'review', kind: 'payment', reason: outcome.reason, suggestions: outcome.suggestions });
};
