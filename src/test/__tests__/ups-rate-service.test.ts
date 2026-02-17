import { UpsRateService } from '../../carriers/ups/rate-service';
import { MockHttpClient } from '../mock-http-client';
import { validRateRequest, invalidRateRequest, mockUpsRateResponse } from '../test-data';
import { ErrorCode } from '../../types/errors';
import { AuthToken } from '../../carriers/interfaces';

describe('UpsRateService Integration Tests', () => {
  let mockHttpClient: MockHttpClient;
  let upsRateService: UpsRateService;
  let mockAuthToken: AuthToken;

  beforeEach(() => {
    mockHttpClient = new MockHttpClient();
    upsRateService = new UpsRateService(mockHttpClient);
    
    mockAuthToken = {
      accessToken: 'test_token',
      tokenType: 'Bearer',
      expiresIn: 3600,
      expiresAt: new Date(Date.now() + 3600 * 1000)
    };
  });

  afterEach(() => {
    mockHttpClient.clearMocks();
  });

  describe('getRates', () => {
    it('should correctly build UPS request payload', async () => {
      let capturedRequestData: any;

      mockHttpClient.addMockResponse({
        method: 'POST',
        url: '/rating/v1/Rate',
        response: {
          status: 200,
          data: mockUpsRateResponse
        },
        requestMatcher: (data, config) => {
          capturedRequestData = data;
          
          // Verify authentication header
          expect(config?.headers?.Authorization).toBe('Bearer test_token');
          
          return true;
        }
      });

      const result = await upsRateService.getRates(validRateRequest, mockAuthToken);

      expect(result.success).toBe(true);
      
      // Verify request structure matches UPS API format
      expect(capturedRequestData).toMatchObject({
        RateRequest: {
          Request: {
            RequestOption: 'Shop'
          },
          Shipment: {
            Shipper: {
              Name: 'Test Shipper',
              Address: {
                AddressLine: ['123 Main St'],
                City: 'New York',
                StateProvinceCode: 'NY',
                PostalCode: '10001',
                CountryCode: 'US'
              }
            },
            ShipTo: {
              Name: 'Test Recipient',
              Address: {
                AddressLine: ['456 Oak Ave'],
                City: 'Los Angeles',
                StateProvinceCode: 'CA',
                PostalCode: '90210',
                CountryCode: 'US'
              }
            },
            Package: [{
              PackagingType: {
                Code: '02',
                Description: 'Package'
              },
              PackageWeight: {
                UnitOfMeasurement: { Code: 'LBS' },
                Weight: '5'
              },
              Dimensions: {
                UnitOfMeasurement: { Code: 'IN' },
                Length: '12',
                Width: '8',
                Height: '6'
              }
            }]
          }
        }
      });
    });

    it('should parse successful UPS response correctly', async () => {
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: '/rating/v1/Rate',
        response: {
          status: 200,
          data: mockUpsRateResponse
        }
      });

      const result = await upsRateService.getRates(validRateRequest, mockAuthToken);

      expect(result.success).toBe(true);
      
      if (result.success) {
        const response = result.data;
        
        // Verify response structure
        expect(response.requestId).toBe('test_request_123');
        expect(response.quotes).toHaveLength(2);
        expect(response.metadata.currency).toBe('USD');
        expect(response.metadata.packageCount).toBe(1);

        // Verify first quote (UPS Ground)
        const groundQuote = response.quotes[0];
        expect(groundQuote).toBeDefined();
        expect(groundQuote!.carrierId).toBe('ups');
        expect(groundQuote!.carrierName).toBe('UPS');
        expect(groundQuote!.serviceLevel.code).toBe('03');
        expect(groundQuote!.serviceLevel.name).toBe('UPS Ground');
        expect(groundQuote!.serviceLevel.deliveryType).toBe('GROUND');
        expect(groundQuote!.totalCost.amount).toBe(15.75);
        expect(groundQuote!.totalCost.currency).toBe('USD');
        expect(groundQuote!.baseRate.amount).toBe(15.75);
        expect(groundQuote!.guaranteedDelivery).toBe(true);
        expect(groundQuote!.transitTime?.days).toBe(3);

        // Verify second quote (2nd Day Air)
        const expressQuote = response.quotes[1];
        expect(expressQuote).toBeDefined();
        expect(expressQuote!.serviceLevel.code).toBe('02');
        expect(expressQuote!.serviceLevel.name).toBe('UPS 2nd Day Air');
        expect(expressQuote!.serviceLevel.deliveryType).toBe('EXPRESS');
        expect(expressQuote!.totalCost.amount).toBe(27.75);
        expect(expressQuote!.surcharges).toHaveLength(1);
        expect(expressQuote!.surcharges[0]!.amount.amount).toBe(2.25);
        expect(expressQuote!.transitTime?.days).toBe(2);
      }
    });

    it('should validate request and return validation errors', async () => {
      const result = await upsRateService.getRates(invalidRateRequest as any, mockAuthToken);

      expect(result.success).toBe(false);
      
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.INVALID_REQUEST);
        expect(result.error.details).toBeDefined();
        expect(result.error.details!.length).toBeGreaterThan(0);
        
        // Check that validation details include field information
        const fieldErrors = result.error.details!.map(d => d.field);
        expect(fieldErrors).toContain('origin.name');
        expect(fieldErrors.some(field => field?.includes('packages'))).toBe(true);
      }
    });

    it('should handle UPS API errors', async () => {
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: '/rating/v1/Rate',
        response: {
          status: 400,
          data: {
            response: {
              errors: [
                {
                  code: 'INVALID_REQUEST',
                  message: 'Invalid postal code format'
                }
              ]
            }
          }
        }
      });

      const result = await upsRateService.getRates(validRateRequest, mockAuthToken);

      expect(result.success).toBe(false);
      
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.CARRIER_API_ERROR); // Base error handling
      }
    });

    it('should handle rate limiting errors', async () => {
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: '/rating/v1/Rate',
        response: {
          status: 429,
          data: { message: 'Rate limit exceeded' }
        }
      });

      const result = await upsRateService.getRates(validRateRequest, mockAuthToken);

      expect(result.success).toBe(false);
      
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.CARRIER_RATE_LIMIT);
        expect(result.error.retryable).toBe(false); // Our mock sets retryable based on status mapping
      }
    });

    it('should handle service unavailable errors', async () => {
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: '/rating/v1/Rate',
        response: {
          status: 503,
          data: { message: 'Service temporarily unavailable' }
        }
      });

      const result = await upsRateService.getRates(validRateRequest, mockAuthToken);

      expect(result.success).toBe(false);
      
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.CARRIER_SERVICE_UNAVAILABLE);
        expect(result.error.retryable).toBe(true);
      }
    });

    it('should generate unique request IDs for tracking', async () => {
      let capturedRequestIds: string[] = [];

      mockHttpClient.addMockResponse({
        method: 'POST',
        url: '/rating/v1/Rate',
        response: {
          status: 200,
          data: {
            RateResponse: {
              ...mockUpsRateResponse.RateResponse,
              Response: {
                ...mockUpsRateResponse.RateResponse.Response,
                TransactionReference: undefined // No request ID in response
              }
            }
          }
        },
        requestMatcher: (data: any) => {
          const requestId = data?.RateRequest?.Request?.TransactionReference?.CustomerContext;
          if (requestId) {
            capturedRequestIds.push(requestId);
          }
          return true;
        }
      });

      // Make multiple requests
      await upsRateService.getRates(validRateRequest, mockAuthToken);
      await upsRateService.getRates(validRateRequest, mockAuthToken);

      expect(capturedRequestIds).toHaveLength(2);
      expect(capturedRequestIds[0]).not.toBe(capturedRequestIds[1]);
      expect(capturedRequestIds[0]).toMatch(/^ups_rate_\d+_[a-z0-9]+$/);
    });
  });
});