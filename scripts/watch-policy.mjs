// A failed observation cannot close an incident. Only a positive observation can.
// An unconfirmed notification is retried first, with its original identity,
// before any newer transition (including recovery) may replace it.
export const cooldown=60*60*1000;
export const retryAfter=60*1000;
export function retryDelay(retries=0) {
  return Math.min(cooldown,retryAfter*2**Math.min(retries,6));
}
export function validSnapshot(row) {
  return !!row && typeof row.active==='boolean' && typeof row.pending==='boolean' &&
    Number.isSafeInteger(row.sampled) && row.sampled>0 &&
    Number.isSafeInteger(row.slot) && row.slot>=0 && row.slot<=row.sampled &&
    ['ok','late','unavailable','degraded'].includes(row.state) && row.active===(row.state!=='ok') &&
    (row.retries==null || (Number.isSafeInteger(row.retries) && row.retries>=0)) &&
    (!row.pending || (row.slot>0 && Number.isSafeInteger(row.at) && row.at>0 && row.at<=row.slot &&
      row.id===String(row.at) && (row.event==null || row.event===(row.active?'alert':'resolved'))));
}
export function transition(previous,state,now) {
  if (previous && now<=previous.sampled) return null;
  if (previous?.pending) {
    const event=previous.event||(previous.active?'alert':'resolved');
    const retries=previous.retries??0;
    const due=now-previous.slot>=retryDelay(retries);
    return {...previous,retries:due?Math.min(6,retries+1):retries,id:previous.id||String(previous.slot||now),
      at:previous.at||previous.slot||now,sampled:now,
      slot:due?now:previous.slot,pending:true,event:due?event:null,queued:event};
  }
  const active=state!=='ok';
  const changed=previous?.active!==active;
  const due=changed ? active || previous?.active===true :
    active && now-previous.slot>=cooldown;
  const event=due ? (active?'alert':'resolved') : null;
  return {active,state,retries:0,sampled:now,pending:!!due,
    slot:due?now:previous?.slot??0,event,queued:event,
    id:due?String(now):previous?.id??null,at:due?now:previous?.at??null};
}
