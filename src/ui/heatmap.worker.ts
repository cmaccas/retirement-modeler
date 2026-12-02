import { stateGridRow, STATES, type Inputs } from '../engine';

let current = 0;

self.onmessage = (e: MessageEvent<{ id: number; inputs: Inputs }>) => {
  const { id, inputs } = e.data;
  current = id;
  let i = 0;
  // Yield between rows so a newer request can cancel this one.
  const step = () => {
    if (current !== id || i >= STATES.length) return;
    const row = stateGridRow(inputs, STATES[i].code);
    (self as unknown as Worker).postMessage({ id, rowIndex: i, row });
    i++;
    setTimeout(step, 0);
  };
  step();
};
