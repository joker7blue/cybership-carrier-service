#!/usr/bin/env ts-node

import { CarrierIntegrationService } from './services/carrier-integration-service';
import { RateRequest } from './types/index';

// Simple CLI demo for testing the carrier integration service
async function main() {
  console.log('🚢 Cybership Carrier Integration Service Demo');
  console.log('=============================================\n');

  try {
    const service = new CarrierIntegrationService();
    
    console.log('📦 Supported carriers:', service.getSupportedCarriers().join(', '));
    console.log('');

    // Demo rate request
    const rateRequest: RateRequest = {
      origin: {
        name: 'Acme Corp',
        company: 'Acme Corporation',
        streetAddress1: '123 Shipping Lane',
        city: 'San Francisco',
        stateProvince: 'CA',
        postalCode: '94105',
        country: 'US',
        phone: '415-555-0123'
      },
      destination: {
        name: 'Customer Inc',
        streetAddress1: '456 Delivery Ave',
        city: 'New York',
        stateProvince: 'NY',
        postalCode: '10001',
        country: 'US'
      },
      packages: [
        {
          dimensions: {
            length: 12,
            width: 10,
            height: 8,
            unit: 'IN'
          },
          weight: {
            value: 3.5,
            unit: 'LB'
          }
        }
      ],
      options: {
        includeAllServices: true,
        saturdayDelivery: false,
        signatureRequired: false
      }
    };

    console.log('📦 Getting rates for demo package...');
    console.log(`   From: ${rateRequest.origin.city}, ${rateRequest.origin.stateProvince}`);
    console.log(`   To: ${rateRequest.destination.city}, ${rateRequest.destination.stateProvince}`);
    
    const firstPackage = rateRequest.packages[0]!; // We know it exists
    console.log(`   Package: ${firstPackage.dimensions.length}" x ${firstPackage.dimensions.width}" x ${firstPackage.dimensions.height}", ${firstPackage.weight.value} ${firstPackage.weight.unit}`);
    console.log('');

    const result = await service.getRates(rateRequest);

    if (result.success) {
      console.log('✅ Rate quotes received:');
      console.log('');
      
      result.data.quotes.forEach((quote, index) => {
        console.log(`${index + 1}. ${quote.carrierName} - ${quote.serviceLevel.name}`);
        console.log(`   Cost: $${quote.totalCost.amount.toFixed(2)} ${quote.totalCost.currency}`);
        
        if (quote.transitTime) {
          console.log(`   Transit: ${quote.transitTime.description}`);
        }
        
        if (quote.estimatedDeliveryDate) {
          const deliveryDate = new Date(quote.estimatedDeliveryDate);
          console.log(`   Estimated delivery: ${deliveryDate.toLocaleDateString()}`);
        }
        
        if (quote.surcharges && quote.surcharges.length > 0) {
          console.log(`   Surcharges: ${quote.surcharges.map(s => `${s.name} $${s.amount.amount}`).join(', ')}`);
        }
        
        console.log('');
      });

      console.log(`📊 Request ID: ${result.data.requestId}`);
      console.log(`⏱️  Processed at: ${new Date(result.data.timestamp).toLocaleString()}`);
      
    } else {
      console.error('❌ Failed to get rates:');
      console.error(`   Error: ${result.error.message}`);
      console.error(`   Code: ${result.error.code}`);
      
      if (result.error.details) {
        console.error('   Details:');
        result.error.details.forEach(detail => {
          console.error(`     ${detail.field}: ${detail.constraint}`);
        });
      }
      
      console.error(`   Retryable: ${result.error.retryable}`);
      process.exit(1);
    }

  } catch (error) {
    console.error('💥 Unexpected error:', error);
    process.exit(1);
  }
}

// Run the demo if this file is executed directly
if (require.main === module) {
  main().catch(console.error);
}

export { main as runDemo };