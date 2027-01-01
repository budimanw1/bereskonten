// A failed observation cannot close an incident. Only a positive observation can.
// An unconfirmed notification is retried first, with its original identity,
// before any newer transition (including recovery) may replace it.
export const cooldown=60*60*1000;
export const retryAfter=60*1000;
export function transition(previous,state,now) {
  if (previous && now<=previous.sampled) return null;
  if (previous?.pending) {
    const event=previous.event||(previous.active?'alert':'resolved');
    const due=now-(previous.slot||0)>=retryAfter;
    return {...previous,event,id:previous.id||String(previous.slot||now),
      at:previous.at||previous.slot||now,sampled:now,
      slot:due?now:previous.slot,pending:true,event:due?event:null,queued:event};
  }
  const active=state!=='ok';
  const changed=previous?.active!==active;
  const due=changed ? active || previous?.active===true :
    active && now-previous.slot>=cooldown;
  const event=due ? (active?'alert':'resolved') : null;
  return {active,state,sampled:now,pending:!!due,
    slot:due?now:previous?.slot??0,event,queued:event,
    id:due?String(now):previous?.id??null,at:due?now:previous?.at??null};
}
