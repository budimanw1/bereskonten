export const PLATFORMS = ['telegram', 'instagram', 'tiktok', 'threads', 'youtube', 'facebook', 'x', 'pinterest', 'linkedin', 'discord'];
export const AUTOMATIC_PLATFORMS = ['tiktok', 'instagram', 'threads', 'facebook', 'telegram'];

export function publicDestination(d) {
  return { ...d, capability: AUTOMATIC_PLATFORMS.includes(d.platform) ? 'automatic' : 'action_needed' };
}

export function publicPost(p) {
  return { ...p, destination_ids: JSON.parse(p.destination_ids), caption_variants: JSON.parse(p.caption_variants || '{}') };
}
