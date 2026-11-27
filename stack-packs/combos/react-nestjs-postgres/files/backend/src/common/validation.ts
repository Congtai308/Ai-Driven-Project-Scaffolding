import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

function collect(list: ValidationError[], out: Record<string, string>, prefix = ''): void {
  for (const e of list) {
    const key = prefix + e.property;
    // class-validator trả constraint theo thứ tự ngược với thứ tự decorator → lấy cái khai báo đầu tiên
    const messages = Object.values(e.constraints ?? {});
    if (messages.length && !(key in out)) out[key] = messages[messages.length - 1]!;
    if (e.children?.length) collect(e.children, out, `${key}.`);
  }
}

/** whitelist bỏ trường lạ (vd role); lỗi → 400 { message: lỗi đầu tiên, errors: { field: message } } */
export function validationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (errors) => {
      const fields: Record<string, string> = {};
      collect(errors, fields);
      return new BadRequestException({ message: Object.values(fields)[0] ?? 'Dữ liệu không hợp lệ', errors: fields });
    },
  });
}
