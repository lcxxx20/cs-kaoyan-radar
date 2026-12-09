import robotsParser from 'robots-parser';

export interface RobotsResult {
  allowed: boolean;
  crawlDelayMs?: number;
}

export class RobotsChecker {
  private readonly cache = new Map<string, ReturnType<typeof robotsParser> | null>();

  constructor(
    private readonly userAgent: string,
    private readonly fetchRobotsText: (robotsUrl: string) => Promise<string | null>
  ) {}

  async check(url: string): Promise<RobotsResult> {
    const parsed = new URL(url);
    const origin = parsed.origin;

    if (!this.cache.has(origin)) {
      const robotsUrl = `${origin}/robots.txt`;
      const text = await this.fetchRobotsText(robotsUrl).catch(() => null);
      if (text !== null) {
        this.cache.set(origin, robotsParser(robotsUrl, text));
      } else {
        this.cache.set(origin, null);
      }
    }

    const robot = this.cache.get(origin);
    if (!robot) {
      return { allowed: true };
    }

    const allowed = robot.isAllowed(url, this.userAgent) ?? true;
    const delaySec = robot.getCrawlDelay(this.userAgent);
    return {
      allowed,
      crawlDelayMs: typeof delaySec === 'number' && delaySec > 0 ? delaySec * 1000 : undefined,
    };
  }
}
