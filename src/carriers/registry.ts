import { Carrier, CarrierFactory, CarrierRegistry } from './interfaces';
import { CarrierIntegrationError, ErrorCode } from '../types/errors';

export class DefaultCarrierRegistry implements CarrierRegistry {
  private readonly factories = new Map<string, CarrierFactory>();
  private readonly carrierCache = new Map<string, Carrier>();

  registerCarrier(carrierId: string, factory: CarrierFactory): void {
    if (this.factories.has(carrierId)) {
      throw new CarrierIntegrationError({
        code: ErrorCode.INVALID_REQUEST,
        message: `Carrier ${carrierId} is already registered`,
        retryable: false
      });
    }

    this.factories.set(carrierId, factory);
    // Clear cache when a new factory is registered
    this.carrierCache.delete(carrierId);
  }

  async getCarrier(carrierId: string): Promise<Carrier | undefined> {
    // Check cache first
    if (this.carrierCache.has(carrierId)) {
      return this.carrierCache.get(carrierId);
    }

    const factory = this.factories.get(carrierId);
    if (!factory) {
      return undefined;
    }

    try {
      // Create carrier using factory (config will be passed from environment/config)
      const carrier = await factory.createCarrier({});
      this.carrierCache.set(carrierId, carrier);
      return carrier;
    } catch (error) {
      throw CarrierIntegrationError.fromError(
        error,
        ErrorCode.SERVICE_UNAVAILABLE,
        `Failed to create carrier instance: ${carrierId}`
      );
    }
  }

  getSupportedCarriers(): string[] {
    return Array.from(this.factories.keys());
  }

  async getAllCarriers(): Promise<Carrier[]> {
    const carriers: Carrier[] = [];
    
    for (const carrierId of this.getSupportedCarriers()) {
      try {
        const carrier = await this.getCarrier(carrierId);
        if (carrier) {
          carriers.push(carrier);
        }
      } catch (error) {
        // Log error but continue with other carriers
        console.warn(`Failed to load carrier ${carrierId}:`, error);
      }
    }

    return carriers;
  }

  // Helper method to clear cache (useful for testing)
  clearCache(): void {
    this.carrierCache.clear();
  }
}

// Singleton instance for the application
export const carrierRegistry = new DefaultCarrierRegistry();