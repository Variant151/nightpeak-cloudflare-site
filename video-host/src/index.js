import videoHost from './worker.js';
import { blog } from './blog.js';

export default {
  async fetch(request, env, ctx) {
    return (await blog(request, env)) || videoHost.fetch(request, env, ctx);
  },
};
