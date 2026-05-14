import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Kafka, Producer, Partitioners, logLevel } from 'kafkajs';
import { LogEvent } from '../logs/interfaces/log-event.interface';

@Injectable()
export class LoggingProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LoggingProducerService.name);
  private kafka!: Kafka;
  private producer!: Producer;
  private readonly topic = 'workflow-logs';

  async onModuleInit() {
    const broker = process.env.KAFKA_BROKER || 'localhost:9092';
    this.kafka = new Kafka({
      clientId: 'nestjs-logging-producer',
      brokers: [broker],
      logLevel: logLevel.WARN,
      retry: {
        initialRetryTime: 300,
        retries: 10,
      },
    });

    this.producer = this.kafka.producer({
      createPartitioner: Partitioners.LegacyPartitioner,
    });

    await this.producer.connect();
    this.logger.log('Kafka producer connected');
  }

  async onModuleDestroy() {
    await this.producer.disconnect();
    this.logger.log('Kafka producer disconnected');
  }

  async ensureTopicExists() {
    try {
      const admin = this.kafka.admin();
      await admin.connect();
      const topics = await admin.listTopics();
      if (!topics.includes(this.topic)) {
        await admin.createTopics({
          topics: [{ topic: this.topic, numPartitions: 1, replicationFactor: 1 }],
        });
        this.logger.log(`Created topic: ${this.topic}`);
      }
      await admin.disconnect();
    } catch (error) {
      this.logger.warn(`Failed to ensure topic exists: ${error}`);
    }
  }

  async sendLog(log: LogEvent): Promise<void> {
    await this.ensureTopicExists();
    await this.producer.send({
      topic: this.topic,
      messages: [
        {
          key: log.eventId,
          value: JSON.stringify(log),
        },
      ],
    });
    this.logger.debug(`Log sent to Kafka: ${log.eventId}`);
  }
}