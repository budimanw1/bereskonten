// Evidence only. An accepted invitation is not a sale, conversion or commission.
// Aturan atribusi: satu event per pasangan pengundang-penerima, hanya
// penerimaan sejak program catatan ini rilis (1 Jan 2027). Undangan lama
// tidak di-backfill dan pasangan yang sama tidak bisa di-farm lewat
// banyak workspace atau undangan ulang. Ini tetap bukan dasar komisi.
export const ATTRIBUTION_START = '2027-01-01T00:00:00.000Z';
const schema = new WeakMap();
async function install(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS referral_events (
      seq INTEGER PRIMARY KEY, event_id TEXT UNIQUE NOT NULL, source_id TEXT UNIQUE NOT NULL,
      event TEXT NOT NULL CHECK(event='workspace.invite_accepted'),
      status TEXT NOT NULL CHECK(status='unpriced'), occurred_at TEXT NOT NULL, recorded_at TEXT NOT NULL
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS invite_attribution ON workspace_invites(invited_by,status,accepted_at)'),
    ...['UPDATE','DELETE'].map(operation => db.prepare(`CREATE TRIGGER IF NOT EXISTS immutable_referral_${operation}
      BEFORE ${operation} ON referral_events BEGIN SELECT RAISE(ABORT,'append_only'); END`))
  ]);
}

// The immutable row has no user, email or workspace fields. Ownership is always
// resolved from the original invitation. Removing that source also removes access.
export async function reconcileInvitations(db, owner, source=null) {
  if (!owner) throw new Error('owner_required');
  if (!schema.has(db)) schema.set(db,install(db).catch(error=>{schema.delete(db);throw error;}));
  await schema.get(db);
  await db.prepare(`INSERT INTO referral_events(event_id,source_id,event,status,occurred_at,recorded_at)
    SELECT lower(hex(randomblob(16))),i.id,'workspace.invite_accepted','unpriced',i.accepted_at,?
    FROM workspace_invites i
    JOIN users sender ON sender.id=i.invited_by
    JOIN users recipient ON recipient.id=i.accepted_by
    JOIN workspace_members m ON m.workspace_id=i.workspace_id AND m.user_id=recipient.id
    WHERE i.invited_by=? AND (? IS NULL OR i.id=?) AND i.status='accepted'
      AND i.accepted_at IS NOT NULL AND i.accepted_at>=i.created_at AND i.accepted_at<=i.expires_at
      AND sender.id<>recipient.id AND trim(i.email)!='' AND lower(trim(i.email))=lower(trim(m.email))
      AND lower(trim(sender.email)) NOT IN (lower(trim(i.email)),lower(trim(recipient.email)),lower(trim(COALESCE(recipient.google_email,''))))
      AND (NULLIF(sender.google_sub,'') IS NULL OR sender.google_sub<>COALESCE(recipient.google_sub,''))
      AND (NULLIF(sender.google_email,'') IS NULL OR lower(trim(sender.google_email)) NOT IN
        (lower(trim(i.email)),lower(trim(recipient.email)),lower(trim(COALESCE(recipient.google_email,'')))))
      AND i.accepted_at>=?
      AND NOT EXISTS (SELECT 1 FROM referral_events seen WHERE seen.source_id=i.id)
      AND NOT EXISTS (SELECT 1 FROM referral_events pair
        JOIN workspace_invites old ON old.id=pair.source_id
        WHERE old.invited_by=i.invited_by AND old.accepted_by=i.accepted_by)
      AND NOT EXISTS (SELECT 1 FROM workspace_invites earlier
        WHERE earlier.invited_by=i.invited_by AND earlier.accepted_by=i.accepted_by
          AND earlier.status='accepted' AND earlier.accepted_at>=?
          AND (earlier.accepted_at<i.accepted_at
            OR (earlier.accepted_at=i.accepted_at AND earlier.id<i.id)))
    ORDER BY i.accepted_at,i.id ON CONFLICT(source_id) DO NOTHING`)
    .bind(new Date().toISOString(),owner,source,source,ATTRIBUTION_START,ATTRIBUTION_START).run();
}

export async function referralPage(db,owner,before='') {
  if (before && !/^[a-f0-9]{32}$/.test(before)) {
    return { source:'workspace_invites', pricing:'unpriced', data:[], next:null, previous:false, invalid_cursor:true };
  }
  await reconcileInvitations(db,owner);
  const rows = await db.prepare(`SELECT e.event_id,e.event,e.status,e.occurred_at,e.recorded_at
    FROM referral_events e JOIN workspace_invites i ON i.id=e.source_id
    WHERE i.invited_by=? AND i.status='accepted' AND (?='' OR e.seq < (
      SELECT p.seq FROM referral_events p JOIN workspace_invites src ON p.source_id=src.id
        WHERE p.event_id=? AND src.invited_by=?
    )) ORDER BY e.seq DESC LIMIT 21`).bind(owner,before,before,owner).all();
  return {
    source:'workspace_invites', pricing:'unpriced', data:rows.results.slice(0,20),
    next:rows.results.length>20 ? rows.results[19].event_id : null, previous:!!before
  };
}
