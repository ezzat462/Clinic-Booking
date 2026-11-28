import { AuthService } from './auth.service';

describe('AuthService (mocked Prisma + JWT)', () => {
  const jwtService = { sign: jest.fn().mockReturnValue('fake-jwt-token') } as any;

  function makeService(user: any) {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(user),
        create: jest.fn().mockImplementation(async ({ data }: any) => ({
          id: 'u1',
          email: data.email,
          name: data.name,
          phone: data.phone ?? null,
          role: data.role,
          createdAt: new Date(),
        })),
      },
    } as any;
    return { service: new AuthService(prisma, jwtService), prisma };
  }

  it('registers a new patient by default and returns a token', async () => {
    const { service } = makeService(null);
    const result = await service.register({
      email: 'new@clinic.local',
      password: 'Password123',
      name: 'New Patient',
    });
    expect(result.accessToken).toBe('fake-jwt-token');
    expect(result.user.email).toBe('new@clinic.local');
    expect(result.user.role).toBe('PATIENT');
  });

  it('refuses to register an existing email', async () => {
    const { service } = makeService({ email: 'a@b.com' });
    await expect(
      service.register({ email: 'a@b.com', password: 'Password123', name: 'X' }),
    ).rejects.toThrow('Email already registered');
  });

  it('refuses login with a wrong password', async () => {
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Correct123', 10);
    const { service } = makeService({ id: 'u1', email: 'a@b.com', password: hash, role: 'PATIENT' });
    await expect(service.login({ email: 'a@b.com', password: 'Wrong123' })).rejects.toThrow(
      'Invalid email or password',
    );
  });

  it('logs in with the correct password and never returns the hash', async () => {
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Correct123', 10);
    const { service } = makeService({ id: 'u1', email: 'a@b.com', password: hash, role: 'PATIENT', name: 'A' });
    const result = await service.login({ email: 'a@b.com', password: 'Correct123' });
    expect(result.accessToken).toBe('fake-jwt-token');
    expect(result.user).not.toHaveProperty('password');
  });
});
