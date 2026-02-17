import { CarrierIntegrationError, ErrorCode } from '../types/errors';
import { logger } from './logger';
import { config } from '../config/index';

export interface RetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  retryableErrors?: ErrorCode[];
}

const DEFAULT_RETRY_OPTIONS: Required<RetryOptions> = {
  maxRetries: config.api.maxRetries,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  retryableErrors: [
    ErrorCode.NETWORK_TIMEOUT,
    ErrorCode.NETWORK_CONNECTION_FAILED,
    ErrorCode.CARRIER_RATE_LIMIT,
    ErrorCode.CARRIER_SERVICE_UNAVAILABLE,
    ErrorCode.AUTH_TOKEN_EXPIRED
  ]
};

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: unknown;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      const result = await operation();
      
      if (attempt > 0) {
        logger.info('Operation succeeded after retry', { 
          attempt, 
          maxRetries: opts.maxRetries 
        });
      }
      
      return result;
    } catch (error) {
      lastError = error;
      
      // Check if this is the last attempt
      if (attempt === opts.maxRetries) {
        logger.error('Operation failed after all retries', error, {
          attempts: attempt + 1,
          maxRetries: opts.maxRetries
        });
        break;
      }

      // Check if the error is retryable
      if (!isRetryableError(error, opts.retryableErrors)) {
        logger.warn('Operation failed with non-retryable error', { error });
        break;
      }

      const delay = calculateDelay(attempt, opts.initialDelayMs, opts.maxDelayMs, opts.backoffMultiplier);
      
      logger.warn('Operation failed, retrying', { 
        attempt: attempt + 1, 
        maxRetries: opts.maxRetries, 
        delayMs: delay,
        error: error instanceof Error ? error.message : String(error)
      });

      await sleep(delay);
    }
  }

  // Re-throw the last error
  throw lastError;
}

function isRetryableError(error: unknown, retryableErrors: ErrorCode[]): boolean {
  if (error instanceof CarrierIntegrationError) {
    return error.retryable || retryableErrors.includes(error.code);
  }
  
  // For unknown errors, don't retry by default
  return false;
}

function calculateDelay(
  attempt: number, 
  initialDelayMs: number, 
  maxDelayMs: number, 
  backoffMultiplier: number
): number {
  const delay = initialDelayMs * Math.pow(backoffMultiplier, attempt);
  return Math.min(delay, maxDelayMs);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Circuit breaker pattern for handling persistent failures
export class CircuitBreaker {
  private failures = 0;
  private lastFailureTime = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';

  constructor(
    private readonly failureThreshold = 5,
    private readonly timeoutMs = 60000,
    private readonly retryTimeoutMs = 30000
  ) {}

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime >= this.retryTimeoutMs) {
        this.state = 'HALF_OPEN';
        logger.info('Circuit breaker transitioning to HALF_OPEN');
      } else {
        throw new CarrierIntegrationError({
          code: ErrorCode.SERVICE_UNAVAILABLE,
          message: 'Service circuit breaker is OPEN',
          retryable: true
        });
      }
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failures = 0;
    this.state = 'CLOSED';
    logger.debug('Circuit breaker reset to CLOSED');
  }

  private onFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();

    if (this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      logger.warn('Circuit breaker opened due to failures', {
        failures: this.failures,
        threshold: this.failureThreshold
      });
    }
  }

  getState(): string {
    return this.state;
  }
}