import { config } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

// .env nằm ở thư mục gốc monorepo; lệnh prisma luôn chạy trong backend/.
// Chưa có .env (máy mới, chưa chạy doctor --fix) thì lấy giá trị dev của .env.example để generate, build chạy được.
// dotenv không ghi đè biến đã có, nên .env luôn thắng. Production không dùng .env.example: thiếu biến thì báo lỗi.
config({ path: '../.env', quiet: true });
if (process.env.NODE_ENV !== 'production') config({ path: '../.env.example', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: env('DATABASE_URL') },
});
