import { Module } from '@nestjs/common';
import { LogsModule } from './logs/logs.module';
import { OpenSearchModule } from './opensearch/opensearch.module';

@Module({
  imports: [OpenSearchModule, LogsModule],
})
export class AppModule {}