import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Senha@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@bigasup.local' },
    update: { role: Role.ADMIN, passwordHash },
    create: {
      email: 'admin@bigasup.local',
      name: 'Administrador',
      passwordHash,
      role: Role.ADMIN,
    },
  });

  const agent = await prisma.user.upsert({
    where: { email: 'atendente@bigasup.local' },
    update: { role: Role.AGENT, passwordHash },
    create: {
      email: 'atendente@bigasup.local',
      name: 'Atendente',
      passwordHash,
      role: Role.AGENT,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'cliente@bigasup.local' },
    update: { role: Role.CUSTOMER, passwordHash },
    create: {
      email: 'cliente@bigasup.local',
      name: 'Cliente Exemplo',
      passwordHash,
      role: Role.CUSTOMER,
      company: 'Empresa Exemplo',
    },
  });

  console.log({ admin: admin.email, agent: agent.email, customer: customer.email });
  console.log('Senha para todos: Senha@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
