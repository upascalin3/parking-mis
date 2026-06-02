import amqp from 'amqplib';
import { Logger } from '../logger';
import { DomainEvent, EventType } from './publisher';

const EXCHANGE = 'parking.events';

export type EventHandler = (event: DomainEvent) => Promise<void>;

export class EventConsumer {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private connection: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private channel: any = null;

  constructor(
    private readonly url: string,
    private readonly queueName: string,
    private readonly logger: Logger
  ) {}

  async connect(handlers: Partial<Record<EventType, EventHandler>>): Promise<void> {
    try {
      const conn = await amqp.connect(this.url);
      this.connection = conn;
      this.channel = await conn.createChannel();
      await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      const { queue } = await this.channel.assertQueue(this.queueName, { durable: true });

      for (const eventType of Object.keys(handlers) as EventType[]) {
        await this.channel.bindQueue(queue, EXCHANGE, eventType);
      }

      await this.channel.consume(queue, async (msg: amqp.ConsumeMessage | null) => {
        if (!msg) return;
        try {
          const event = JSON.parse(msg.content.toString()) as DomainEvent;
          const handler = handlers[event.type];
          if (handler) await handler(event);
          this.channel?.ack(msg);
        } catch (error) {
          this.logger.error('Event processing failed', {
            error: error instanceof Error ? error.message : String(error),
          });
          this.channel?.nack(msg, false, false);
        }
      });

      this.logger.info(`Listening on queue: ${this.queueName}`);
    } catch (error) {
      this.logger.warn('RabbitMQ consumer unavailable', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async close(): Promise<void> {
    await this.channel?.close();
    await this.connection?.close();
  }
}
