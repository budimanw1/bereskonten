// A missing target and a target owned by someone else are indistinguishable.
export async function removeWebhook(db, owner, id) {
  const result = await db.prepare('DELETE FROM webhooks WHERE id = ? AND user_id = ?')
    .bind(id, owner).run();
  if (!result.success || !Number.isInteger(result.meta?.changes)) {
    throw new Error('webhook_delete_unconfirmed');
  }
  return { ok:true, removed:result.meta.changes > 0 };
}
