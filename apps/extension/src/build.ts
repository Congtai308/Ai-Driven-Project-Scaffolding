// esbuild gắn commit lúc đóng gói (--production) vào __AIPSO_BUILD__; chạy từ mã nguồn thì là 'dev'.
declare const __AIPSO_BUILD__: string | undefined;

export const BUILD_SHA: string = typeof __AIPSO_BUILD__ === 'string' && __AIPSO_BUILD__ ? __AIPSO_BUILD__ : 'dev';
