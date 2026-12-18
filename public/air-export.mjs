// Keep XML indexing and ZIP compression off the preview thread. Rebuild from
// the small immutable input snapshot so large vertex buffers stay on the GPU side.
import { buildAir } from './air.mjs';
import { airPlan } from './air-profile.mjs';
import { airProject } from './bambu.mjs';

self.onmessage = async ({ data: { config, prefs } }) => {
  try {
    const plan = airPlan(buildAir(config), prefs);
    self.postMessage({ file: await airProject(plan) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
