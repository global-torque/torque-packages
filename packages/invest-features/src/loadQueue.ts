/** The time after which one list or user request fails, so a hung one cannot hold the loads after it. */
export const LOAD_TIMEOUT_MS = 30_000;

type Load<T> = {
  key: string;
  isStarted: boolean;
  answer: Promise<T>;
};

/**
 * Runs the loads of one resource one at a time, so an older answer can never replace a newer one.
 *
 * A load that is asked for during another one starts after it, because the running answer can be
 * from before the change that the caller wants to see. Calls with the same key that wait share
 * one load, so many calls during a load add only one request.
 */
export const createLoadQueue = <T>() => {
  let loads: Load<T>[] = [];

  /** `joinRunning` also shares a load that already runs. Use it when any answer is new enough. */
  const request = (key: string, load: () => Promise<T>, joinRunning = false): Promise<T> => {
    const shared = loads.find(item => item.key === key && (joinRunning || !item.isStarted));
    if (shared) return shared.answer;

    const previous = loads.at(-1);
    // The entry is complete before the load starts, because the load can call `request` itself.
    let settle!: (answer: Promise<T>) => void;
    const entry: Load<T> = {
      key,
      isStarted: false,
      answer: new Promise<T>((resolve) => { settle = resolve; }),
    };
    loads.push(entry);
    const start = () => {
      entry.isStarted = true;
      settle(load().finally(() => { loads = loads.filter(item => item !== entry); }));
    };
    if (previous) previous.answer.then(start, start);
    else start();
    return entry.answer;
  };

  return {
    request,
    /** Lets the next load start at once. Loads that already wait still run, so they must check their session. */
    reset: () => { loads = []; },
  };
};
