import { ecommerceInput, type StylePreset } from '@aipco/blueprint';
import { CreateProjectBody } from '@aipco/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button, Card, ErrorBox, Field, inputClass } from '../components/ui';
import { api, ApiError } from '../lib/api';

const PRESETS: Array<{ id: StylePreset; label: string; hint: string }> = [
  { id: 'clean-commerce', label: 'Clean Commerce', hint: 'Bán hàng · sáng, nhấn cam' },
  { id: 'corporate', label: 'Corporate', hint: 'Quản lý nội bộ · xanh dương' },
  { id: 'friendly', label: 'Friendly', hint: 'Đặt lịch, nhà hàng · màu ấm' },
  { id: 'minimal-dark', label: 'Minimal Dark', hint: 'Công cụ, dashboard · nền tối' },
];

export function NewProjectPage() {
  const navigate = useNavigate();
  const stacks = useQuery({ queryKey: ['stacks'], queryFn: api.stacks });
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [features, setFeatures] = useState('');
  const [stylePreset, setStylePreset] = useState<StylePreset>('clean-commerce');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Phạm vi v9: một stack duy nhất, không cho chọn
  const combo = stacks.data?.[0];
  const create = useMutation({
    mutationFn: api.createProject,
    onSuccess: (p) => navigate(`/projects/${p.id}`),
    onError: (e) => { if (e instanceof ApiError && e.errors) setErrors(e.errors); },
  });

  const fillDemo = () => {
    setName(ecommerceInput.name);
    setDescription(ecommerceInput.description);
    setFeatures(ecommerceInput.features.join('\n'));
    setStylePreset('clean-commerce');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { name, description, stylePreset, features: features.split('\n').map((s) => s.trim()).filter(Boolean) };
    const parsed = CreateProjectBody.safeParse(body);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.'), i.message])));
      return;
    }
    setErrors({});
    create.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dự án mới</h1>
          <p className="text-sm text-muted">Nhập ý tưởng và chức năng. AIPSO sẽ phân tích và hỏi lại những điểm quan trọng trước khi sinh gói.</p>
        </div>
        <Button type="button" variant="secondary" onClick={fillDemo}>Điền mẫu web bán hàng</Button>
      </div>

      <Card title="1. Đề tài">
        <div className="space-y-4">
          <Field label="Tên dự án" error={errors.name}>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="ShopVN" />
          </Field>
          <Field label="Mô tả" hint="Ai dùng, dùng để làm gì, quy tắc nghiệp vụ quan trọng" error={errors.description}>
            <textarea className={`${inputClass} min-h-24`} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Chức năng mong muốn" hint="Mỗi dòng một chức năng" error={errors.features}>
            <textarea className={`${inputClass} min-h-32 font-mono`} value={features} onChange={(e) => setFeatures(e.target.value)} placeholder={'Đăng ký\nĐăng nhập\nGiỏ hàng'} />
          </Field>
        </div>
      </Card>

      <Card title="2. Phong cách giao diện">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => setStylePreset(p.id)} className={`rounded-lg border p-3 text-left text-sm ${stylePreset === p.id ? 'border-brand bg-indigo-50' : 'border-line'}`}>
              <span className="block font-medium">{p.label}</span>
              <span className="block text-xs text-muted">{p.hint}</span>
            </button>
          ))}
        </div>
      </Card>

      {create.isError && <ErrorBox message={(create.error as Error).message} />}
      <div className="flex justify-end">
        <Button type="submit" disabled={create.isPending || !combo?.available}>{create.isPending ? 'Đang gửi…' : 'Phân tích yêu cầu →'}</Button>
      </div>
    </form>
  );
}
