import { describe, expect, it } from 'vitest';
import { planArchitecture } from './arch';
import { sample } from './fixtures';

describe('planArchitecture', () => {
  it('chia module theo chức năng, entity theo module, orders phụ thuộc auth', () => {
    const s = sample();
    const a = planArchitecture(s.confirmed, s.spec, s.domain);
    expect(a.modules).toEqual([
      { id: 'auth', name: 'Đăng nhập', requirements: ['R01'], entities: ['ENT-USER'], dependsOn: [] },
      { id: 'orders', name: 'Đặt món', requirements: ['R02'], entities: ['ENT-ORDER'], dependsOn: ['auth'] },
    ]);
    expect(a.adr).toContain('ADR-001');
  });

  it('tất định: cùng đầu vào cùng kết quả', () => {
    const s = sample();
    expect(planArchitecture(s.confirmed, s.spec, s.domain)).toEqual(planArchitecture(s.confirmed, s.spec, s.domain));
  });

  it('yêu cầu quy mô lớn chọn modular monolith sẵn sàng mở rộng ngang', () => {
    const s = sample();
    s.spec.nonFunctional.push({ id: 'NFR-02', category: 'scale', statement: 'Phục vụ người dùng đồng thời', metric: '5.000 người dùng đồng thời' });
    expect(planArchitecture(s.confirmed, s.spec, s.domain).pattern).toBe('modular-monolith-scale');
  });

  it('nhiều vòng đời trạng thái chọn máy trạng thái', () => {
    const s = sample();
    s.domain.states.push({ code: 'ST-TABLE', entity: 'ENT-ORDER', states: ['Trống', 'Có khách'], transitions: [{ from: 'Trống', to: 'Có khách', by: 'ROLE-STAFF', requirement: 'R02' }] });
    expect(planArchitecture(s.confirmed, s.spec, s.domain).pattern).toBe('state-machine');
  });

  it('ref hai chiều không tạo vòng phụ thuộc', () => {
    const s = sample();
    s.domain.entities[0]!.fields.push({ name: 'lastOrder', label: 'Đơn gần nhất', type: 'ref', required: false, unique: false, rule: 'ENT-ORDER' });
    const a = planArchitecture(s.confirmed, s.spec, s.domain);
    expect(a.modules.find((m) => m.id === 'auth')!.dependsOn).toEqual([]);
  });
});
