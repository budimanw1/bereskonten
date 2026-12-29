import { routeRequest } from './router.js';
import { runDueDeliveries } from './services/scheduler.js';

export default {
  fetch: routeRequest,

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDueDeliveries(env));
  },
};
