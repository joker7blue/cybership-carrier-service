import { CarrierIntegrationService } from '../../services/carrier-integration-service';
import { MockHttpClient } from '../mock-http-client';
import { validRateRequest, mockUpsTokenResponse, mockUpsRateResponse } from '../test-data';
import { ErrorCode } from '../../types/errors';
import { carrierRegistry } from '../../carriers/registry';

// Mock the UPS carrier dependencies so we can control them in tests
const mockHttpClient = new MockHttpClient();

// Mock the UPS carrier factory to use our mocked HTTP client
class MockUpsCarrierFactory {
  getSupportedCarrierId(): string {
    return 'ups';
  }
  
  async createCarrier(): Promise<any> {
    // Return a simplified mock carrier for testing
    return {
      id: 'ups',
      name: 'UPS',
      supportedOperations: ['RATING'],
      getRateService: () => ({
        carrierId: 'ups',
        operationType: 'RATING',
        getRates: async (request: any) => {
          // Mock authentication first
          mockHttpClient.addMockResponse({
            method: 'POST',
            url: 'https://onlinetools.ups.com/security/v1/oauth/token',
            response: {
              status: 200,
              data: mockUpsTokenResponse
            }
          });
          
          // Then mock rate request
          mockHttpClient.addMockResponse({
            method: 'POST',
            url: '/rating/v1/Rate',
            response: {
              status: 200,
              data: mockUpsRateResponse
            }
          });
          
          // Return mock response
          return {
            success: true,
            data: {
              requestId: 'test_request',
              quotes: [
                {
                  carrierId: 'ups',
                  carrierName: 'UPS',
                  serviceLevel: { code: '03', name: 'UPS Ground', deliveryType: 'GROUND' as const },
                  totalCost: { amount: 15.75, currency: 'USD' },
                  baseRate: { amount: 15.75, currency: 'USD' },
                  surcharges: [],
                  guaranteedDelivery: false
                },
                {
                  carrierId: 'ups',
                  carrierName: 'UPS',
                  serviceLevel: { code: '02', name: 'UPS 2nd Day Air', deliveryType: 'EXPRESS' as const },
                  totalCost: { amount: 27.75, currency: 'USD' },
                  baseRate: { amount: 25.50, currency: 'USD' },
                  surcharges: [],
                  guaranteedDelivery: false
                }
              ],
              timestamp: new Date().toISOString(),
              metadata: {
                currency: 'USD',
                packageCount: 1
              }
            }
          };
        }
      })
    };
  }
}

describe('CarrierIntegrationService Integration Tests', () => {
  let service: CarrierIntegrationService;

  beforeEach(() => {
    // Clear registry before each test
    carrierRegistry.clearCache();
    service = new CarrierIntegrationService();
  });

  afterEach(() => {
    carrierRegistry.clearCache();
  });

  describe('Service Management', () => {
    it('should list supported carriers', () => {
      const carriers = service.getSupportedCarriers();
      expect(carriers).toContain('ups');
    });

    it('should validate carrier support', () => {
      expect(service.isCarrierSupported('ups')).toBe(true);
      expect(service.isCarrierSupported('fedex')).toBe(false);
      expect(service.isCarrierSupported('dhl')).toBe(false);
    });

    it('should handle unsupported carrier requests', async () => {
      const result = await service.getRates(validRateRequest, 'fedex');

      expect(result.success).toBe(false);
      
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.SERVICE_UNAVAILABLE);
        expect(result.error.message).toContain('fedex');
        expect(result.error.message).toContain('not supported');
      }
    });

    it('should handle requests with no available carriers', async () => {
      // Mock the carrierRegistry for this test to return empty
      const originalGetSupportedCarriers = carrierRegistry.getSupportedCarriers;
      (carrierRegistry as any).getSupportedCarriers = () => [];
      
      try {
        const result = await service.getRates(validRateRequest);

        expect(result.success).toBe(false);
        
        if (!result.success) {
          expect(result.error.code).toBe(ErrorCode.SERVICE_UNAVAILABLE);
        }
      } finally {
        // Restore original method
        (carrierRegistry as any).getSupportedCarriers = originalGetSupportedCarriers;
      }
    });
  });
});