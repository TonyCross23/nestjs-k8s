import {
  Controller, Get, Header, Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { ProductsController } from './products.controller';

@Controller('health')
class HealthController {
  constructor(private readonly db: PrismaService) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok', instance: process.env.INSTANCE_NAME ?? process.env.HOSTNAME ?? 'local' };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}

@Module({
  controllers: [HealthController, ProductsController],
  providers: [PrismaService],
})
export class AppModule {}
