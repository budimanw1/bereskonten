import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvedTarget } from '../apps/api/src/hook-subscriptions.js';
import { nextAttempt } from '../apps/api/src/hook-dispatch.js';
import { merchantConfig, payable } from '../apps/api/src/merchant-qr.js';
import { reconcileInvitations } from '../apps/api/src/referral-ledger.js';

test('Outbound origin approval is explicit, exact and HTTPS-only',()=>{
  const origin='https://events.example.org';
  const env={WEBHOOK_ALLOWED_ORIGINS:origin};
  assert.equal(approvedTarget(env,origin+'/sink'),origin+'/sink');
  assert.throws(()=>approvedTarget({},origin));
  for (const url of [origin+'.example.com',origin+':8443',origin+'/#fragment','http://events.example.org','https://127.0.0.1']) {
    assert.throws(()=>approvedTarget(env,url));
  }
});

test('Only transient outcomes receive a bounded delay',()=>{
  for (const status of [null,408,425,429,500,503]) {
    assert.deepEqual([1,2,3].map(n=>nextAttempt(n,status)),[60000,300000,null]);
  }
  for (const status of [200,204,301,307,400,401,403,404]) assert.equal(nextAttempt(1,status),null);
});

test('Receipt metadata and partial configuration never produce an image',()=>{
  assert.equal(merchantConfig({}),null);
  assert.equal(merchantConfig({merchant_id:'fixture',QRIS_MERCHANT_DISPLAY_NAME:'fixture'}),null);
  assert.equal(merchantConfig({QRIS_MERCHANT_DISPLAY_NAME:'fixture',QRIS_MERCHANT_QR_PNG_BASE64:'invalid'}),null);
  assert.equal(payable(null,0),false);
  assert.equal(payable({status:'paid'},0),false);
});

test('Attribution rejects a missing owner before accessing storage',async()=>{
  await assert.rejects(reconcileInvitations(null,null),/owner_required/);
});
