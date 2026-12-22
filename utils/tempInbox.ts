export interface Inbox {
  address: string;
  api: 'guerrilla' | 'mailtm';
  sid?: string;    // guerrilla
  token?: string;  // mail.tm
  seen: Set<string>; // messages already used, so a resend returns the new code
}

const HEADERS = { Accept: 'application/json' };
const GUERRILLA = 'https://api.guerrillamail.com/ajax.php';
const MAILTM = 'https://api.mail.tm';

async function json(url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { ...HEADERS, ...(init.headers as Record<string, string>) },
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

/** Finds a 6-digit code, ignoring CSS colours and other markup. */
export function extractOtp(raw: string): string | undefined {
  const text = raw
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#?\w+;/g, ' ')
    .replace(/#[0-9a-f]{3,8}\b/gi, ' ');
  const match =
    text.match(/(?:code|otp)\D{0,80}?(?<!\d)(\d{6})(?!\d)/i) ??
    text.match(/(?<!\d)(\d{6})(?!\d)/);
  return match?.[1];
}

async function createMailTm(localPart: string): Promise<Inbox> {
  const domains = await json(`${MAILTM}/domains`);
  const domain = (domains['hydra:member'] ?? domains)[0]?.domain;
  if (!domain) throw new Error('No domains');

  const address = `${localPart.toLowerCase().replace(/[^a-z0-9.]/g, '')}@${domain}`;
  const body = JSON.stringify({ address, password: 'TempPass123!' });
  const post = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body };
  await json(`${MAILTM}/accounts`, post);
  const { token } = await json(`${MAILTM}/token`, post);
  return { address, api: 'mailtm', token, seen: new Set() };
}

async function createGuerrilla(): Promise<Inbox> {
  const data = await json(`${GUERRILLA}?f=get_email_address`);
  if (!data.email_addr || !data.sid_token) throw new Error('No address returned');
  return { address: data.email_addr, api: 'guerrilla', sid: data.sid_token, seen: new Set() };
}

export async function createInbox(localPart = `test${Date.now()}`): Promise<Inbox> {
  const errors: string[] = [];
  for (const create of [() => createMailTm(localPart), createGuerrilla]) {
    try {
      return await create();
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  throw new Error(`All inbox providers failed: ${errors.join(' | ')}`);
}

async function newMessages(inbox: Inbox): Promise<{ id: string; content: string }[]> {
  const out: { id: string; content: string }[] = [];

  if (inbox.api === 'mailtm') {
    const init = { headers: { Authorization: `Bearer ${inbox.token}` } };
    const list = await json(`${MAILTM}/messages`, init);
    for (const m of list['hydra:member'] ?? list) {
      if (inbox.seen.has(m.id)) continue;
      const full = await json(`${MAILTM}/messages/${m.id}`, init);
      const content = [full.subject, full.text, ...(full.html ?? [])].filter(Boolean).join('\n');
      out.push({ id: m.id, content });
    }
  } else {
    const data = await json(`${GUERRILLA}?f=check_email&seq=0&sid_token=${inbox.sid}`);
    for (const m of data.list ?? []) {
      const id = String(m.mail_id);
      // Skip Guerrilla's own welcome mail, which is in every new inbox.
      if (inbox.seen.has(id) || /guerrillamail/i.test(m.mail_from)) continue;
      const full = await json(`${GUERRILLA}?f=fetch_email&sid_token=${inbox.sid}&email_id=${id}`);
      out.push({ id, content: `${full.mail_subject}\n${full.mail_body}` });
    }
  }
  return out;
}

export async function waitForOtp(inbox: Inbox, timeoutMs = 90_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      for (const { id, content } of await newMessages(inbox)) {
        inbox.seen.add(id);
        const code = extractOtp(content);
        if (code) return code;
      }
    } catch (e) {
      console.warn(`Inbox poll error: ${(e as Error).message}`);
    }
    await new Promise(r => setTimeout(r, 3_000));
  }
  throw new Error(`No OTP email at ${inbox.address} within ${timeoutMs / 1000}s`);
}
