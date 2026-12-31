/**
 * How many times longer `run(large)` takes than `run(small)`: the speed tests hold how the time grows with
 * the mesh, never seconds. The time is what this thread spent on the processor, not the clock on the wall: on
 * a busy machine the thread waits, and a wait that hit only the large run read as growth (31 instead of 5,
 * pull request 936). Load still slows the processor itself, so the two are timed in turn after a warm-up and
 * the fastest of five rounds counts. A round repeats a quick run until it lasts 100 ms: Windows counts
 * processor time in steps of 16 ms.
 */
export function growth<T>(run: (input: T) => unknown, small: T, large: T): number {
  const time = (input: T, calls: number) => {
    const start = process.threadCpuUsage();
    for (let call = 0; call < calls; call += 1) run(input);
    const { user, system } = process.threadCpuUsage(start);
    return (user + system) / 1000 / calls;
  };
  // Doubling the calls until a round lasts 100 ms is the warm-up too.
  const callsFor = (input: T) => {
    let calls = 1;
    while (time(input, calls) * calls < 100) calls *= 2;
    return calls;
  };
  const [smallCalls, largeCalls] = [callsFor(small), callsFor(large)];
  let [fastSmall, fastLarge] = [Infinity, Infinity];
  for (let round = 0; round < 5; round += 1) {
    fastSmall = Math.min(fastSmall, time(small, smallCalls));
    fastLarge = Math.min(fastLarge, time(large, largeCalls));
  }
  return fastLarge / fastSmall;
}
