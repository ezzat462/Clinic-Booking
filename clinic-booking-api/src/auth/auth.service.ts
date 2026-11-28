import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';

// Study note: passwords are never stored in plain text. bcrypt hashes
// them with a salt (cost 10). Login compares the given password with the
// stored hash — it never decrypts anything.
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email already registered');

    const password = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password,
        name: dto.name,
        phone: dto.phone,
        role: dto.role ?? 'PATIENT',
      },
      select: { id: true, email: true, name: true, phone: true, role: true, createdAt: true },
    });
    return { user, accessToken: this.sign(user) };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Invalid email or password');
    const ok = await bcrypt.compare(dto.password, user.password);
    if (!ok) throw new UnauthorizedException('Invalid email or password');

    const { password: _password, ...safe } = user;
    return { user: safe, accessToken: this.sign(user) };
  }

  private sign(user: { id: string; email: string; role: string }): string {
    return this.jwtService.sign({ userId: user.id, email: user.email, role: user.role });
  }
}
