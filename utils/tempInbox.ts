export interface Inbox { 
  address: string; 
  sid?: string;      // for guerrilla
  token?: string;    // for mailtm
  password?: string; // for mailtm
  api: 'guerrilla' | 'mailtm'; 
}

async function json(res: Response) {
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${text}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON: ${text.substring(0, 100)}`);
  }
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'application/json'
};

export async function createInbox(localPart?: string): Promise<Inbox> {
  // 1. Try Guerrilla Mail (Instant, no account creation, no 401s)
  try {
    const res = await fetch('https://api.guerrillamail.com/ajax.php?f=get_email_address&ip=127.0.0.1&agent=Playwright', { headers: HEADERS });
    const data = await json(res);
    if (data.email_addr && data.sid_token) {
      console.log(`📬 Guerrilla Mail inbox: ${data.email_addr}`);
      return { address: data.email_addr, sid: data.sid_token, api: 'guerrilla' };
    }
  } catch (e) {
    console.warn(`⚠️ Guerrilla Mail failed: ${(e as Error).message}`);
  }

  // 2. Fallback to mail.tm (with retry logic)
  try {
    const domainsRes = await json(await fetch('https://api.mail.tm/domains', { headers: HEADERS }));
    const domains = domainsRes['hydra:member'] ?? domainsRes;
    if (!domains || domains.length === 0) throw new Error('No domains');
    
    const username = localPart || `test${Date.now()}`;
    const address = `${username.replace(/[^a-z0-9.]/g, '')}@${domains[0].domain}`;
    const password = 'TempPass123!';
    
    await json(await fetch('https://api.mail.tm/accounts', {
      method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, password }),
    }));
    
    let tokenRes;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        tokenRes = await json(await fetch('https://api.mail.tm/token', {
          method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' },
          body: JSON.stringify({ address, password }),
        }));
        break;
      } catch (e) {
        if (attempt === 3) throw e;
        console.log(`⏳ mail.tm token attempt ${attempt} failed, waiting...`);
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    
    console.log(`📬 mail.tm inbox: ${address}`);
    return { address, token: tokenRes.token, password, api: 'mailtm' };
  } catch (e) {
    console.warn(`⚠️ mail.tm failed: ${(e as Error).message}`);
  }

  throw new Error('All inbox providers failed');
}

export async function waitForOtp(inbox: Inbox, timeoutMs = 90_000): Promise<string> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (inbox.api === 'guerrilla') {
      try {
        const checkRes = await fetch(`https://api.guerrillamail.com/ajax.php?f=check_email&sid_token=${inbox.sid}&seq=0`, { headers: HEADERS });
        const checkData = await json(checkRes);
        const emails = checkData.list || [];
        
        for (const mail of emails) {
          const fetchRes = await fetch(`https://api.guerrillamail.com/ajax.php?f=fetch_email&sid_token=${inbox.sid}&email_id=${mail.mail_id}`, { headers: HEADERS });
          const mailData = await json(fetchRes);
          const body: string = (mailData.mail_body || mailData.mail_excerpt || '').replace(/<[^>]+>/g, ' ');
          
          const match = body.match(/\b(\d{6})\b/) ?? body.match(/\b(\d{4,8})\b/);
          if (match) {
            console.log(`🔢 OTP received via Guerrilla: ${match[1]}`);
            return match[1];
          }
        }
      } catch (e) {
        console.warn(`⚠️ Guerrilla poll error: ${(e as Error).message}`);
      }
    } else if (inbox.api === 'mailtm') {
      try {
        const listRes = await json(await fetch(`https://api.mail.tm/messages`, {
          headers: { ...HEADERS, Authorization: `Bearer ${inbox.token}` },
        }));
        for (const m of (listRes['hydra:member'] ?? listRes)) {
          const full = await json(await fetch(`https://api.mail.tm/messages/${m.id}`, {
            headers: { ...HEADERS, Authorization: `Bearer ${inbox.token}` },
          }));
          const body: string = (full.text ?? full.intro ?? (full.html ?? []).join(' ')).replace(/<[^>]+>/g, ' ');
          const match = body.match(/\b(\d{6})\b/) ?? body.match(/\b(\d{4,8})\b/);
          if (match) {
            console.log(`🔢 OTP received via mail.tm: ${match[1]}`);
            return match[1];
          }
        }
      } catch (e) {
        console.warn(`⚠️ mail.tm poll error: ${(e as Error).message}`);
      }
    }
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error('OTP email did not arrive within timeout');
}