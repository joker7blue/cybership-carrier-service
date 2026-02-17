import { Carrier, RateService, AuthToken, CarrierAuth } from './interfaces';
import { CarrierIntegrationError, ErrorCode } from '../types/errors';

// Abstract base class for carriers
export abstract class BaseCarrier implements Carrier {
  public readonly id: string;
  public readonly name: string;
  public readonly supportedOperations: string[];

  protected auth: CarrierAuth | undefined;
  private cachedToken: AuthToken | undefined;

  constructor(id: string, name: string, supportedOperations: string[], auth?: CarrierAuth) {
    this.id = id;
    this.name = name;
    this.supportedOperations = supportedOperations;
    this.auth = auth;
  }

  // Abstract methods that must be implemented by specific carriers
  abstract getRateService(): RateService | undefined;

  // Common authentication handling
  protected async getValidToken(): Promise<AuthToken> {
    if (!this.auth) {
      throw new CarrierIntegrationError({
        code: ErrorCode.AUTH_INVALID_CREDENTIALS,
        message: `No authentication configured for carrier ${this.id}`,
        retryable: false
      });
    }

    // Check if we have a valid cached token
    if (this.cachedToken && this.auth.isTokenValid(this.cachedToken)) {
      return this.cachedToken;
    }

    // Try to refresh existing token first
    if (this.cachedToken) {
      const refreshResult = await this.auth.refreshToken(this.cachedToken);
      if (refreshResult.success) {
        this.cachedToken = refreshResult.data;
        return refreshResult.data;
      }
    }

    // Get new token
    const authResult = await this.auth.authenticate();
    if (!authResult.success) {
      throw new CarrierIntegrationError({
        code: ErrorCode.AUTH_TOKEN_ACQUISITION_FAILED,
        message: `Failed to acquire auth token for ${this.id}`,
        cause: authResult.error,
        retryable: true
      });
    }

    this.cachedToken = authResult.data;
    return authResult.data;
  }

  // Helper method to check if operation is supported
  protected supportsOperation(operationType: string): boolean {
    return this.supportedOperations.includes(operationType);
  }

  // Clear cached token (useful for testing or forcing re-auth)
  protected clearAuthCache(): void {
    this.cachedToken = undefined;
  }
}

// Utility function for validating operation support
export function ensureOperationSupported(carrier: Carrier, operationType: string): void {
  if (!carrier.supportedOperations.includes(operationType)) {
    throw new CarrierIntegrationError({
      code: ErrorCode.SERVICE_UNAVAILABLE,
      message: `Carrier ${carrier.id} does not support operation: ${operationType}`,
      retryable: false
    });
  }
}