/** Returns a function that runs at most `concurrency` tasks at once. */
export function limiter(concurrency: number) {
  const queue: (() => void)[] = [];
  let active = 0;

  const next = () => {
    if (active >= concurrency) return;
    const start = queue.shift();
    if (start) {
      active++;
      start();
    }
  };

  return function run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        task().then(resolve, reject).finally(() => {
          active--;
          next();
        });
      });
      next();
    });
  };
}

export type Limit = ReturnType<typeof limiter>;

/** Runs `fn` over `items` with bounded concurrency, keeping the order of results. */
export async function mapLimit<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const run = limiter(concurrency);
  return Promise.all(items.map((item) => run(() => fn(item))));
}
