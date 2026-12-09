import {
  BadRequestException, Body, Controller, DefaultValuePipe, Delete, Get, HttpCode,
  NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { PrismaService } from './prisma.service';

function trimString({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

class UpdateProductDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @Length(1, 120)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  priceCents?: number;
}

class CreateProductDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 120)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  priceCents!: number;
}

@Controller('products')
export class ProductsController {
  constructor(private readonly db: PrismaService) {}

  @Post()
  create(@Body() data: CreateProductDto) {
    return this.db.product.create({ data });
  }

  @Get()
  list(
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset: number,
  ) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2147483647 || limit < 1 || limit > 100) {
      throw new BadRequestException('Use limit 1–100 and offset 0–2147483647');
    }
    return this.db.product.findMany({
      take: limit,
      skip: offset,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  @Get(':id')
  async find(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    const product = await this.db.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() data: UpdateProductDto,
  ) {
    if (data.name === undefined && data.priceCents === undefined) {
      throw new BadRequestException('Provide name or priceCents');
    }
    return this.handleMissing(this.db.product.update({ where: { id }, data }));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    await this.handleMissing(this.db.product.delete({ where: { id } }));
  }

  private async handleMissing<T>(operation: Promise<T>) {
    try {
      return await operation;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Product not found');
      }
      throw error;
    }
  }
}
