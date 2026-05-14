import { Module } from '@nestjs/common';
import { LogsController, HealthController } from './logs.controller';
import { LogsService } from './logs.service';
import { KafkaModule } from '../kafka/kafka.module';

@Module({
  imports: [KafkaModule],
  controllers: [LogsController, HealthController],
  providers: [LogsService],
})
export class LogsModule {}