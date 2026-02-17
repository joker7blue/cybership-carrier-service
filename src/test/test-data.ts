// Test data based on UPS API documentation
export const mockUpsTokenResponse = {
  access_token: 'test_access_token_123',
  token_type: 'Bearer',
  expires_in: 3600,
  scope: 'rating'
};

export const mockUpsRateResponse = {
  RateResponse: {
    Response: {
      ResponseStatus: {
        Code: '1',
        Description: 'Success'
      },
      TransactionReference: {
        CustomerContext: 'test_request_123'
      }
    },
    RatedShipment: [
      {
        Service: {
          Code: '03',
          Description: 'UPS Ground'
        },
        RatedShipmentAlert: [],
        TransportationCharges: {
          Type: 'Transportation',
          CurrencyCode: 'USD',
          MonetaryValue: '15.75'
        },
        ServiceOptionsCharges: {
          Type: 'Service Options',
          CurrencyCode: 'USD',
          MonetaryValue: '0.00'
        },
        TotalCharges: {
          Type: 'Total',
          CurrencyCode: 'USD',
          MonetaryValue: '15.75'
        },
        GuaranteedDelivery: {
          BusinessDaysInTransit: '3',
          DeliveryByTime: ''
        }
      },
      {
        Service: {
          Code: '02',
          Description: 'UPS 2nd Day Air'
        },
        TransportationCharges: {
          Type: 'Transportation',
          CurrencyCode: 'USD',
          MonetaryValue: '25.50'
        },
        ServiceOptionsCharges: {
          Type: 'Service Options',
          CurrencyCode: 'USD',
          MonetaryValue: '2.25'
        },
        TotalCharges: {
          Type: 'Total',
          CurrencyCode: 'USD',
          MonetaryValue: '27.75'
        },
        GuaranteedDelivery: {
          BusinessDaysInTransit: '2',
          DeliveryByTime: '10:30 A.M.'
        }
      }
    ]
  }
};

export const mockUpsErrorResponse = {
  response: {
    errors: [
      {
        code: 'INVALID_REQUEST',
        message: 'Invalid postal code format'
      }
    ]
  }
};

export const validRateRequest = {
  origin: {
    name: 'Test Shipper',
    company: 'Test Company',
    streetAddress1: '123 Main St',
    city: 'New York',
    stateProvince: 'NY',
    postalCode: '10001',
    country: 'US',
    phone: '555-123-4567'
  },
  destination: {
    name: 'Test Recipient',
    streetAddress1: '456 Oak Ave',
    city: 'Los Angeles',  
    stateProvince: 'CA',
    postalCode: '90210',
    country: 'US'
  },
  packages: [
    {
      dimensions: {
        length: 12,
        width: 8,
        height: 6,
        unit: 'IN' as const
      },
      weight: {
        value: 5,
        unit: 'LB' as const
      }
    }
  ],
  options: {
    includeAllServices: true,
    saturdayDelivery: false,
    signatureRequired: false
  }
};

export const invalidRateRequest = {
  origin: {
    name: '',  // Invalid - empty name
    streetAddress1: '123 Main St',
    city: 'New York',
    stateProvince: 'NY',
    postalCode: '10001',
    country: 'US'
  },
  destination: {
    name: 'Test Recipient',
    streetAddress1: '456 Oak Ave',
    city: 'Los Angeles',
    stateProvince: 'CA',
    postalCode: '90210',
    country: 'US'
  },
  packages: [] // Invalid - empty packages array
};