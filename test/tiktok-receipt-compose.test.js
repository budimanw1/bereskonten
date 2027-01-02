import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const index = await readFile(new URL('../apps/api/src/index.js', import.meta.url), 'utf8');
const compose = await readFile(new URL('../apps/web/src/dashboard-compose.js', import.meta.url), 'utf8');
const client = await readFile(new URL('../apps/web/src/dashboard-compose-client.js', import.meta.url), 'utf8');

test('retry dan schedule membersihkan receipt provider lama', () => {
  assert.match(index, /provider_message_id = NULL,\s+provider_status = NULL, provider_post_id = NULL/);
  assert.match(index, /provider_message_id = NULL, provider_status = NULL, provider_post_id = NULL, provider_checked_at = NULL, published_at = NULL/);
});

test('receipt TikTok telat disimpan sebagai publishing untuk rekonsiliasi', () => {
  assert.match(index, /'pinterest','tiktok','x','discord'\]\.includes\(destination\.platform\)/);
  assert.match(index, /result\.delivery_status \|\| 'published'/);
});

test('deliveries punya pagination dan filter platform', () => {
  assert.match(index, /next_offset/);
  assert.match(index, /destinations\.platform = \?/);
});

test('compose menerima carousel berurutan maksimal 35', () => {
  assert.match(compose, /Satu URL HTTPS per baris/);
  assert.match(client, /mediaUrls\(\)/);
  assert.match(client, /urls\.length > 35/);
  assert.match(client, /media_urls:urls/);
  assert.match(index, /form\.get\('media_urls'\)/);
});
