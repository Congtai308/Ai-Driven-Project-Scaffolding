import { STACK_CATALOG } from '@aipco/blueprint';
import { ConfirmProjectBody, CreateProjectBody, StartBuildBody } from '@aipco/contracts';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { stackDto } from '../common/mappers';
import { ZodPipe } from '../common/zod.pipe';
import { ProjectsService } from './projects.service';

@Controller()
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('stacks')
  stacks() {
    return STACK_CATALOG.map(stackDto);
  }

  @Get('projects')
  list() {
    return this.projects.list();
  }

  @Post('projects')
  create(@Body(new ZodPipe(CreateProjectBody)) body: CreateProjectBody) {
    return this.projects.create(body);
  }

  @Get('projects/:id')
  get(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string) {
    return this.projects.get(id);
  }

  @Post('projects/:id/confirm')
  @HttpCode(200)
  confirm(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body(new ZodPipe(ConfirmProjectBody)) body: ConfirmProjectBody) {
    return this.projects.confirm(id, body);
  }

  @Post('projects/:id/build')
  @HttpCode(200)
  build(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body(new ZodPipe(StartBuildBody)) body: StartBuildBody) {
    return this.projects.startBuild(id, body ?? {});
  }

  @Post('projects/:id/app/stop')
  @HttpCode(202)
  stopApp(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string) {
    return this.projects.stopApp(id);
  }
}
