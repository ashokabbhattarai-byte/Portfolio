import { Controller, Get, Header, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ContentService } from './content.service';

@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** Grouped fetch: one round trip for the whole public site. Sends ETag + Cache-Control */
  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=0, must-revalidate')
  async get(
    @Query('only') only: string | undefined,
    @Query('view') view: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const start = performance.now();
    const data =
      only === 'blogs' && view === 'summary'
        ? await this.content.getBlogSummaries()
        : await this.content.getSiteContent(only);
    res.setHeader(
      'Server-Timing',
      'content;dur=' + (performance.now() - start).toFixed(1),
    );
    const body = JSON.stringify(data);
    const etag = `"${createHash('sha256').update(body).digest('hex').slice(0, 16)}"`;
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag) {
      res.status(304).send();
      return;
    }
    res.type('application/json').send(body);
  }

  /** Fast aggregated statistics and profile metadata for the admin control dashboard */
  @Get('admin/stats')
  @Roles('ADMIN', 'EDITOR')
  @Header('Cache-Control', 'no-store')
  async adminStats() {
    return this.content.getAdminStats();
  }

  /** Lightweight health / version for TanStack prefetch warming */
  @Public()
  @Get('meta')
  async meta() {
    return this.content.getMeta();
  }
}
