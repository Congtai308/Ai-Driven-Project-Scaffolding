import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';
import { appConfig } from '../config/app-config';

/** Tham số phân trang dùng chung; DTO lọc của module kế thừa lớp này. */
export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}

/** skip/take cho Prisma; không gửi limit thì lấy mặc định, gửi lớn hơn trần thì dùng trần. Dạng response theo API.md. */
export function pageArgs(query: PaginationQueryDto): { page: number; limit: number; skip: number; take: number } {
  const page = query.page ?? 1;
  const limit = Math.min(query.limit ?? appConfig.pageSize, appConfig.pageSizeMax);
  return { page, limit, skip: (page - 1) * limit, take: limit };
}
