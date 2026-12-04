#!/usr/bin/env node

const accountId = process.env.CF_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const command = process.argv[2];

if (!accountId || !apiToken) {
  throw new Error('CF_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required.');
}

const projectName = 'rhymusic';
const projectsUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects`;
const headers = {
  Authorization: `Bearer ${apiToken}`,
  'Content-Type': 'application/json',
};

async function request(url, options = {}) {
  const response = await fetch(url, { headers, ...options });
  const responseText = await response.text();
  let payload;
  try {
    payload = JSON.parse(responseText);
  } catch {
    payload = { errors: [{ message: responseText }] };
  }
  return { response, payload };
}

function assertSuccess(action, response, payload) {
  if (response.ok && payload.success !== false) return;
  const details = (payload.errors || [])
    .map((error) => error.message || JSON.stringify(error))
    .join('; ');
  throw new Error(`${action} failed (${response.status})${details ? `: ${details}` : ''}`);
}

async function ensureProject() {
  let { response, payload } = await request(`${projectsUrl}/${projectName}`);
  if (response.status === 404) {
    ({ response, payload } = await request(projectsUrl, {
      method: 'POST',
      body: JSON.stringify({ name: projectName, production_branch: 'main' }),
    }));
  }
  assertSuccess('Cloudflare Pages project setup', response, payload);
  console.log(`Cloudflare Pages project ${projectName} is ready.`);
}

async function attachDomains() {
  const domainsUrl = `${projectsUrl}/${projectName}/domains`;
  for (const domain of ['rhymusic.com', 'www.rhymusic.com']) {
    let { response, payload } = await request(
      `${domainsUrl}/${encodeURIComponent(domain)}`,
    );
    if (response.status === 404) {
      ({ response, payload } = await request(domainsUrl, {
        method: 'POST',
        body: JSON.stringify({ name: domain }),
      }));
    }
    assertSuccess(`Attaching ${domain}`, response, payload);
    console.log(`${domain} is attached to the ${projectName} Pages project.`);
  }
}

if (command === 'ensure-project') {
  await ensureProject();
} else if (command === 'attach-domains') {
  await attachDomains();
} else {
  throw new Error('Usage: configure-cloudflare.mjs ensure-project|attach-domains');
}
