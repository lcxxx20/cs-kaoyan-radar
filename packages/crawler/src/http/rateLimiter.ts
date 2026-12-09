export interface RateLimiterOptions {
  minIntervalMs?: number;
  maxIntervalMs?: number;
  maxConcurrency?: number;
  randomFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  nowFn?: () => number;
}

export class DomainRateLimiter {
  private readonly minIntervalMs: number;
  private readonly maxIntervalMs: number;
  private readonly maxConcurrency: number;
  private readonly randomFn: () => number;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly nowFn: () => number;

  private readonly lastRequestAt = new Map<string, number>();
  private readonly domainQueues = new Map<string, Promise<void>>();
  private activeCount = 0;
  private readonly waitQueue: Array<() => void> = [];

  constructor(options: RateLimiterOptions = {}) {
    this.minIntervalMs = options.minIntervalMs ?? 4000;
    this.maxIntervalMs = options.maxIntervalMs ?? 8000;
    this.maxConcurrency = options.maxConcurrency ?? 4;
    this.randomFn = options.randomFn ?? Math.random;
    this.sleepFn = options.sleepFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.nowFn = options.nowFn ?? Date.now;
  }

  private nextInterval(): number {
    const span = Math.max(0, this.maxIntervalMs - this.minIntervalMs);
    return Math.round(this.minIntervalMs + this.randomFn() * span);
  }

  private async acquireSlot(): Promise<void> {
    if (this.activeCount < this.maxConcurrency) {
      this.activeCount += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
    this.activeCount += 1;
  }

  private releaseSlot(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  async schedule<T>(domain: string, task: () => Promise<T>, minDelayOverrideMs?: number): Promise<T> {
    const prev = this.domainQueues.get(domain) ?? Promise.resolve();
    let releaseDomain!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseDomain = resolve;
    });
    const chained = prev.then(() => gate);
    this.domainQueues.set(domain, chained);

    await prev;
    try {
      const last = this.lastRequestAt.get(domain);
      if (last !== undefined) {
        const targetGap = Math.max(this.nextInterval(), minDelayOverrideMs ?? 0);
        const elapsed = this.nowFn() - last;
        if (elapsed < targetGap) {
          await this.sleepFn(targetGap - elapsed);
        }
      }

      await this.acquireSlot();
      try {
        this.lastRequestAt.set(domain, this.nowFn());
        return await task();
      } finally {
        this.releaseSlot();
      }
    } finally {
      releaseDomain();
      if (this.domainQueues.get(domain) === chained) {
        this.domainQueues.delete(domain);
      }
    }
  }
}
