export const delays = Object.freeze([60000,300000]);
export const claimLimit = delays.length+1;
export const queueLimit = 1000;
export const day = 86400000;
export const retention = 30*day;

// Refusal on claim one never triggers automatic retry. A queued job with
// this history was manually recovered. Never migrate it to a new revision.
export const refusal = `attempt=1 AND outcome='http_error' AND http_status IN (400,401,403,404,405,415,422)`;
export const recovered = `EXISTS (SELECT 1 FROM hook_attempts a
  WHERE a.job_id=hook_jobs.id AND a.user_id=hook_jobs.user_id AND ${refusal})`;
