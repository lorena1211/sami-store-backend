import { BadRequestException, Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../generated/prisma/client';
import { UploadsService } from './uploads.service';

class PresignDto {
    @IsString() filename: string;
    @IsString() contentType: string;
}

@ApiTags('uploads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('uploads')
export class UploadsController {
    constructor(private uploads: UploadsService) {}

    @Post('presign')
    presign(@Body() dto: PresignDto) {
        if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(dto.contentType)) {
            throw new BadRequestException('Images type not allow');
        }
        return this.uploads.presign(dto.filename, dto.contentType);
    }
}
