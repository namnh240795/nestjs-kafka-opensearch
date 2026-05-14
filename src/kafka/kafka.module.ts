import { Module } from '@nestjs/common';
import { LoggingProducerService } from './logging-producer.service';
import { LoggingConsumerService } from './logging-consumer.service';

@Module({
  providers: [LoggingProducerService, LoggingConsumerService],
  exports: [LoggingProducerService, LoggingConsumerService],
})
export class KafkaModule {}