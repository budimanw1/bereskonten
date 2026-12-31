import { removeWebhook } from '../apps/api/src/remove-webhook.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welcomeTarget } from '../apps/api/src/welcome-target.js';
import { accountsView, affiliateView } from '../apps/web/src/account-views.js';
import { demoStatus, demoProfile, inviteDocument } from '../apps/web/src/legacy-views.js';
import { backupAllowed } from '../packages/ui/src/form-recovery.js';
import { billingView } from '../apps/web/src/billing-view.js';
import { plans } from '../apps/web/src/plan-catalog.js';
import { loginPage } from '../apps/api/src/google-auth.js';

test('Skip overrides the checked radio and unknown destinations stay internal',()=>{
  for (const [query,expected] of [
    ['start=post','/dashboard/compose'], ['start=kalender','/dashboard/calendar'],
    ['start=ai','/dashboard/mcp'], ['start=ai&start=dashboard','/dashboard'],
    ['start=https://example.org','/dashboard'], ['start=constructor','/dashboard']
  ]) assert.equal(welcomeTarget(new URLSearchParams(query)),expected);
});

test('Login document title stays grammatical while heading keeps full name',()=>{
  assert.match(loginPage(),/<title>Masuk \| BeresKonten<\/title>/);
  assert.match(loginPage(),/<h1>Masuk ke BeresKonten<\/h1>/);
});

test('No referral earnings or percentages without a source',()=>{
  assert.match(affiliateView(),/belum tersedia/);
  assert.doesNotMatch(affiliateView(),/Rp\s*\d|\d+%/);
});

test('Only a Threads account requiring reauthorization gets a reconnect call',()=>{
  const render = (platform,status)=>accountsView({summary:{active_accounts:1},data:[{id:'1',name:'Toko',platform,status}]});
  assert.match(render('threads','needs_reauth'),/Hubungkan ulang Threads/);
  assert.doesNotMatch(render('threads','active'),/Hubungkan ulang Threads/);
  assert.doesNotMatch(render('instagram','needs_reauth'),/Hubungkan ulang Threads/);
});

test('A missing status is not a successful TikTok publication',()=>{
  assert.doesNotMatch(demoStatus({},''),/Terbit|publish_id=/);
  assert.match(demoStatus({data:{status:'PUBLISH_COMPLETE'}},'a&b'),/Terbit.*[\s\S]*publish_id=a%26b/);
  assert.doesNotMatch(demoProfile({username:'<svg onload=alert(1)>'}),/<svg/);
  assert.match(inviteDocument(),/href="\/login"/);
  assert.match(inviteDocument(),/href="\/register"/);
});

test('Reject unsafe caption samples and empty backups',()=>{
  assert.equal(backupAllowed('Cerita hari ini\nTentang kopi.'),true);
  for (const text of [' ','OTP 123456','https://example.org/private','a@example.org','Bearer abc','kata sandi saya','1234567890']) {
    assert.equal(backupAllowed(text),false);
  }
});

test('Billing presents every supported duration at catalog totals',()=>{
  const html = billingView();
  for (const plan of plans) {
    const input = html.split('value="'+plan.id+'"')[1]?.split('>')[0] || '';
    for (const [months,total] of Object.entries(plan.totals)) assert.ok(input.includes(`data-m${months}="${total}"`));
  }
});

test('Revoke reports changed rows and never turns a D1 failure into success',async()=>{
  const db = result => ({ prepare:()=>({bind:(id,owner)=>({
    run:async()=>{ assert.equal(id,'hook-a'); assert.equal(owner,'user-a'); return result; }
  })}) });
  const remove = result => removeWebhook(db(result),'user-a','hook-a');
  assert.deepEqual(await remove({success:true,meta:{changes:1}}),{ok:true,removed:true});
  assert.deepEqual(await remove({success:true,meta:{changes:0}}),{ok:true,removed:false});
  await assert.rejects(remove({success:false}));
  await assert.rejects(remove({success:true}));
});
