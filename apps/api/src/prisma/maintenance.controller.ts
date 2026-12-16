import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Logger,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CleanupCounts, MaintenanceStats } from '@portfolio/types';
import { Roles } from '../common/decorators/roles.decorator';
import { PrismaService } from './prisma.service';

@Controller('admin/maintenance')
@Roles('ADMIN')
export class MaintenanceController {
  private readonly logger = new Logger(MaintenanceController.name);
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async stats(): Promise<MaintenanceStats> {
    try {
      const [row] = await this.prisma.$queryRaw<
        { stats: MaintenanceStats }[]
      >`SELECT maintenance.cleanup_stats() || jsonb_build_object(
      'reducedUntil', CASE WHEN reduced_until > now() THEN reduced_until END,
      'activeClients', (SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()
        AND backend_type='client backend' AND state='active' AND pid <> pg_backend_pid())
    ) AS stats FROM maintenance.report_budget WHERE singleton`;
      return row.stats;
    } catch (error) {
      this.logger.error(
        'Could not read maintenance stats',
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'Maintenance stats are unavailable. Check the database connection and maintenance migration.',
      );
    }
  }

  @Post('report-budget')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async setBudget(@Body('reduced') reduced: unknown) {
    if (typeof reduced !== 'boolean')
      throw new BadRequestException('Choose a report mode.');
    const updated = await this.prisma.$executeRaw`
      UPDATE maintenance.report_budget
      SET reduced_until = CASE WHEN ${reduced} THEN now() + interval '1 hour' ELSE NULL END
      WHERE singleton`;
    if (updated !== 1)
      throw new ServiceUnavailableException('Report settings unavailable.');
    return { ok: true };
  }

  @Post('cleanup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async cleanup(@Body('confirm') confirm: unknown): Promise<CleanupCounts> {
    if (confirm !== true)
      throw new BadRequestException('Confirm cleanup before running it.');
    // Never retry a destructive request after a lost connection.
    let result: CleanupCounts | { busy: true };
    try {
      const [row] = await this.prisma.$queryRaw<
        { result: CleanupCounts | { busy: true } }[]
      >`SELECT maintenance.cleanup('manual') AS result`;
      result = row.result;
    } catch (error) {
      this.logger.error(
        'Manual cleanup failed',
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        'Could not confirm cleanup. Refresh run history before trying again.',
      );
    }
    if ('busy' in result)
      throw new ConflictException(
        'Another cleanup is running. Refresh in a moment.',
      );
    return result;
  }
}
