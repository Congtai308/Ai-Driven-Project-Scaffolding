export * from './schema';
export * from './partials';
export * from './catalog';
export * from './assemble';
export { ecommerceFixture, ecommerceInput } from './fixtures/ecommerce';

import { ecommerceFixture } from './fixtures/ecommerce';

export const FIXTURES = { ecommerce: ecommerceFixture } as const;
export type FixtureName = keyof typeof FIXTURES;
