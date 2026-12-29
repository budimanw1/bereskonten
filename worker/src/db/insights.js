export function byStatus(db) {
  return db.prepare('SELECT status, COUNT(*) AS n FROM deliveries GROUP BY status').all();
}

export function byPlatform(db) {
  return db.prepare(
    `SELECT COALESCE(d.platform, 'unknown') AS platform, COUNT(*) AS total,
            SUM(CASE WHEN dl.status = 'published' THEN 1 ELSE 0 END) AS published
     FROM deliveries dl LEFT JOIN destinations d ON d.id = dl.destination_id GROUP BY platform`,
  ).all();
}

export function totals(db) {
  return db.prepare(
    'SELECT (SELECT COUNT(*) FROM destinations) AS destinations, (SELECT COUNT(*) FROM posts) AS posts',
  ).first();
}
