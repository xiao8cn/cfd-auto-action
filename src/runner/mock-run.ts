import { createBestBrokersSnapshot } from "../lib/bestbrokers";
import { createMockRunnerEvents, materializeRunnerEvents } from "../lib/runner";

const snapshot = createBestBrokersSnapshot({ topN: 20 });
const target = snapshot.targets[0];
const materialized = materializeRunnerEvents(target, createMockRunnerEvents(target));

console.log(JSON.stringify(materialized, null, 2));
