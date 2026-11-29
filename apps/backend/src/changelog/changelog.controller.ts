import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Public } from '@thallesp/nestjs-better-auth';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminGuard } from '../auth/guards/admin.guard.js';

import { ChangelogService } from './changelog.service.js';
import { CreateChangelogDto } from './dto/create-changelog.dto.js';
import { UpdateChangelogDto } from './dto/update-changelog.dto.js';

@ApiTags('Changelog')
@Controller('changelog')
export class ChangelogController {
  constructor(private readonly changelogService: ChangelogService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Listar publicações do changelog' })
  findAll() {
    return this.changelogService.findAll();
  }

  @Post()
  @UseGuards(AdminGuard)
  @ApiCookieAuth('session-cookie')
  @ApiOperation({ summary: 'Criar publicação do changelog (administrador)' })
  create(@Body() dto: CreateChangelogDto) {
    return this.changelogService.create(dto);
  }

  @Patch(':id')
  @UseGuards(AdminGuard)
  @ApiCookieAuth('session-cookie')
  @ApiOperation({ summary: 'Editar publicação do changelog (administrador)' })
  update(@Param('id') id: string, @Body() dto: UpdateChangelogDto) {
    return this.changelogService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  @ApiCookieAuth('session-cookie')
  @ApiOperation({ summary: 'Remover publicação do changelog (administrador)' })
  remove(@Param('id') id: string) {
    return this.changelogService.remove(id);
  }
}
