import { compose, fillDashboard } from '../utils/render.js';
import layout from './layouts/dashboard.html';
import icons from './components/icons.html';
import sidebar from './components/sidebar.html';
import composer from './components/composer.html';
import topbar from './components/topbar.html';
import accountMode from './components/account-mode.html';
import sections from './pages/dashboard.html';
import home from './pages/home.html';
import calendar from './pages/calendar.html';
import ideas from './pages/ideas.html';
import media from './pages/media.html';
import links from './pages/links.html';
import inbox from './pages/inbox.html';
import feed from './pages/feed.html';
import insights from './pages/insights.html';

const dashboard = compose(sections, {
  home, calendar, ideas, media, links, inbox, feed, insights,
});
// Assemble static sections once. Account-specific HTML belongs to the request.
const template = compose(layout, {
  icons, sidebar, composer, dashboard,
});

export function renderDashboard(fill, type) {
  const out = fillDashboard(template, fill);
  const profile = topbar.trimEnd().replace('<!--@username-->', () => fill.username);
  const mode = accountMode.trimEnd().replace('<!--@type-->', () => type);
  return new Response(out.replace('</body>', () => profile + mode + '</body>'), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
