import { MISSIONS } from '../src/game/data/missions.ts';
import { validateAll } from '../src/game/sim/validate.ts';

const bad = validateAll(MISSIONS);
for (const [id, list] of Object.entries(bad)) console.error(`${id}: ${list.join('; ')}`);
console.log(`${MISSIONS.length - Object.keys(bad).length}/${MISSIONS.length} missions valid`);
process.exit(Object.keys(bad).length ? 1 : 0);
