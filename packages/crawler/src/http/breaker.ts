export class DomainCircuitBreaker {
  private readonly consecutiveFailures = new Map<string, number>();
  private readonly trippedDomains = new Map<string, string>();

  constructor(private readonly threshold = 3) {}

  isOpen(domain: string): boolean {
    return this.trippedDomains.has(domain);
  }

  getReason(domain: string): string | undefined {
    return this.trippedDomains.get(domain);
  }

  recordSuccess(domain: string): void {
    this.consecutiveFailures.set(domain, 0);
  }

  recordFailure(domain: string, reason: string): boolean {
    const next = (this.consecutiveFailures.get(domain) ?? 0) + 1;
    this.consecutiveFailures.set(domain, next);
    if (next >= this.threshold) {
      this.trippedDomains.set(domain, reason);
      return true;
    }
    return false;
  }

  getTrippedDomains(): Array<{ domain: string; reason: string }> {
    return Array.from(this.trippedDomains.entries()).map(([domain, reason]) => ({
      domain,
      reason,
    }));
  }
}
