import amqp from 'amqplib';
import { Logger } from '../logger';

export type EventType =
  | 'USER_REGISTERED'
  | 'USER_LOGIN'
  | 'PARKING_REGISTERED'
  | 'PARKING_UPDATED'
  | 'PARKING_DELETED'
  | 'VEHICLE_ENTRY'
  | 'VEHICLE_EXIT'
  | 'TICKET_GENERATED';

export interface DomainEvent {
  type: EventType;
  payload: Record<string, unknown>;
  timestamp: string;
}

const EXCHANGE = 'parking.events';

export class EventPublisher {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private connection: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private channel: any = null;

  constructor(
    private readonly url: string,
    private readonly logger: Logger
  ) {}

  async connect(): Promise<void> {
    try {
      const conn = await amqp.connect(this.url);
      this.connection = conn;
      this.channel = await conn.createChannel();
      await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      this.logger.info('Connected to RabbitMQ');
    } catch (error) {
      this.logger.warn('RabbitMQ unavailable, events will be skipped', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async publish(type: EventType, payload: Record<string, unknown>): Promise<void> {
    if (!this.channel) return;

    const event: DomainEvent = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.channel.publish(EXCHANGE, type, Buffer.from(JSON.stringify(event)), {
      persistent: true,
    });
  }

  async close(): Promise<void> {
    await this.channel?.close();
    await this.connection?.close();
  }
}
