import type { AllowedEmail } from '@myrooms/shared-types';
import { describe, expect, it } from 'vitest';
import { createAdminService } from '../../../src/features/admin/admin-service';
import type { AllowlistStore } from '../../../src/features/admin/allowlist-store';

const ADMIN = { id: 'u-admin', email: 'admin@example.com' };
const SELF_ID = '00000000-0000-4000-8000-000000000001';

function memoryAllowlist(initial: AllowedEmail[] = []): AllowlistStore {
  const rows = [...initial];
  let seq = 10;
  return {
    list: () => Promise.resolve([...rows]),
    findById: (id) => Promise.resolve(rows.find((r) => r.id === id) ?? null),
    insert: (entry) => {
      if (rows.some((r) => r.email === entry.email)) {
        return Promise.resolve(null);
      }
      seq++;
      const row: AllowedEmail = {
        id: `00000000-0000-4000-8000-0000000000${seq}`,
        ...entry,
        createdAt: new Date(0).toISOString(),
      };
      rows.push(row);
      return Promise.resolve(row);
    },
    remove: (id) => {
      const i = rows.findIndex((r) => r.id === id);
      if (i >= 0) {
        rows.splice(i, 1);
      }
      return Promise.resolve(i >= 0);
    },
  };
}

const selfEntry: AllowedEmail = {
  id: SELF_ID,
  email: 'admin@example.com',
  role: 'admin',
  addedBy: null,
  createdAt: new Date(0).toISOString(),
};

describe('admin-service.invite', () => {
  it('normaliza o e-mail, aplica role user por padrão e registra quem convidou', async () => {
    const service = createAdminService({ allowlist: memoryAllowlist() });
    const created = await service.invite(ADMIN, { email: '  Ana@Example.COM ' });
    expect(created).toMatchObject({ email: 'ana@example.com', role: 'user', addedBy: 'u-admin' });
  });

  it('recusa e-mail repetido (409)', async () => {
    const service = createAdminService({ allowlist: memoryAllowlist() });
    await service.invite(ADMIN, { email: 'ana@example.com' });
    await expect(service.invite(ADMIN, { email: 'ANA@example.com' })).rejects.toMatchObject({
      status: 409,
      code: 'EMAIL_ALREADY_ALLOWED',
    });
  });

  it('valida a entrada (400)', async () => {
    const service = createAdminService({ allowlist: memoryAllowlist() });
    await expect(service.invite(ADMIN, { email: 'não é e-mail' })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      service.invite(ADMIN, { email: 'a@b.com', role: 'superuser' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('admin-service.remove', () => {
  it('remove uma entrada existente', async () => {
    const service = createAdminService({ allowlist: memoryAllowlist([selfEntry]) });
    const created = await service.invite(ADMIN, { email: 'ana@example.com' });
    await service.remove(ADMIN, created.id);
    expect(await service.listAllowlist()).toEqual([selfEntry]);
  });

  it('não deixa o admin remover o próprio e-mail (409)', async () => {
    const service = createAdminService({ allowlist: memoryAllowlist([selfEntry]) });
    await expect(service.remove(ADMIN, SELF_ID)).rejects.toMatchObject({
      status: 409,
      code: 'CANNOT_REMOVE_SELF',
    });
  });

  it('404 para id inexistente ou inválido', async () => {
    const service = createAdminService({ allowlist: memoryAllowlist() });
    await expect(service.remove(ADMIN, SELF_ID)).rejects.toMatchObject({ status: 404 });
    await expect(service.remove(ADMIN, 'xyz')).rejects.toMatchObject({ status: 404 });
  });
});
