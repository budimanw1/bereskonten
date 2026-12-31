// Native forms send the selected radio before the clicked skip button.
// Only fixed, known dashboard routes may be used as redirect destinations.
export function welcomeTarget(form) {
  const choices = form?.getAll('start') ?? [];
  if (choices.includes('dashboard')) return '/dashboard';
  switch (choices[0]) {
    case 'post': return '/dashboard/compose';
    case 'kalender': return '/dashboard/calendar';
    case 'ai': return '/dashboard/mcp';
    default: return '/dashboard';
  }
}
