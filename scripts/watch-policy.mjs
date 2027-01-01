// A failed observation cannot close an incident. Only a positive observation can.
export const cooldown=60*60*1000;
export function transition(previous,state,now) {
  if (previous && now<=previous.sampled) return null;
  const active=state!=='ok';
  const changed=previous?.active!==active;
  const due=changed ? active || previous?.active===true :
    (active || previous.pending) && now-previous.slot>=cooldown;
  return {active,state,sampled:now,pending:!!due || (!changed && !!previous?.pending),
    slot:due?now:previous?.slot??0,
    event:due ? (active?'alert':'resolved') : null};
}
