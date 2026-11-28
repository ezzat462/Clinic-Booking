import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

// Seed script: `npm run seed`
// Creates one admin, one demo patient, and 6 real doctors across 6
// specialties, each with a real weekly working schedule, plus a few
// sample appointments. Safe to re-run: it wipes the clinic tables first
// (dev only!). Appointment dates are computed relative to today so the
// sample bookings are always in the future when you re-seed.

const prisma = new PrismaClient();

// dayOfWeek: 0 = Sunday, 1 = Monday, ... 6 = Saturday
type ScheduleSeed = { dayOfWeek: number; startTime: string; endTime: string; slotMinutes?: number };

type DoctorSeed = {
  name: string;
  nameAr: string; // Arabic display name shown when the UI is in Arabic
  email: string;
  phone: string;
  specialty: string;
  bio: string;
  bioAr: string; // Arabic bio shown when the UI is in Arabic
  fee: number;
  // Real portrait photo of a medical professional (Unsplash). The seed
  // names are generic demo names — the photos are stock portraits, not
  // pictures of these specific (fictional) people.
  photoUrl: string;
  schedules: ScheduleSeed[];
};

const DOCTORS: DoctorSeed[] = [
  {
    name: 'Dr. Ahmed Hassan',
    nameAr: 'د. أحمد حسن',
    email: 'ahmed.hassan@clinic.local',
    phone: '+20 100 111 2201',
    specialty: 'Cardiology',
    bio: 'Consultant cardiologist with 12 years of experience in heart disease diagnosis, ECG and echocardiography.',
    bioAr: 'استشاري أمراض القلب، خبرة 12 سنة في تشخيص أمراض القلب ورسم القلب والموجات فوق الصوتية على القلب.',
    fee: 450,
    photoUrl: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=600&q=80',
    schedules: [
      { dayOfWeek: 1, startTime: '09:00', endTime: '13:00' },
      { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' },
      { dayOfWeek: 4, startTime: '16:00', endTime: '20:00' },
    ],
  },
  {
    name: 'Dr. Sara Mahmoud',
    nameAr: 'د. سارة محمود',
    email: 'sara.mahmoud@clinic.local',
    phone: '+20 100 111 2202',
    specialty: 'Dermatology',
    bio: 'Dermatology specialist focused on acne treatment, skin care and laser sessions.',
    bioAr: 'أخصائية أمراض جلدية، متخصصة في علاج حب الشباب والعناية بالبشرة وجلسات الليزر.',
    fee: 350,
    photoUrl: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=600&q=80',
    schedules: [
      { dayOfWeek: 0, startTime: '10:00', endTime: '14:00' },
      { dayOfWeek: 2, startTime: '10:00', endTime: '14:00' },
      { dayOfWeek: 4, startTime: '10:00', endTime: '14:00' },
    ],
  },
  {
    name: 'Dr. Omar Khalil',
    nameAr: 'د. عمر خليل',
    email: 'omar.khalil@clinic.local',
    phone: '+20 100 111 2203',
    specialty: 'Pediatrics',
    bio: 'Pediatrician caring for newborns and children, vaccinations and growth follow-up.',
    bioAr: 'طبيب أطفال، بيتابع حديثي الولادة والأطفال والتطعيمات ومتابعة النمو.',
    fee: 300,
    photoUrl: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=600&q=80',
    schedules: [
      { dayOfWeek: 1, startTime: '16:00', endTime: '20:00' },
      { dayOfWeek: 2, startTime: '16:00', endTime: '20:00' },
      { dayOfWeek: 5, startTime: '10:00', endTime: '14:00' },
    ],
  },
  {
    name: 'Dr. Mona Adel',
    nameAr: 'د. منى عادل',
    email: 'mona.adel@clinic.local',
    phone: '+20 100 111 2204',
    specialty: 'Orthopedics',
    bio: 'Orthopedic surgeon treating fractures, joint pain and sports injuries.',
    bioAr: 'جراحة عظام، بتعالج الكسور وآلام المفاصل وإصابات الملاعب.',
    fee: 400,
    photoUrl: 'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?w=600&q=80',
    schedules: [
      { dayOfWeek: 0, startTime: '16:00', endTime: '20:00' },
      { dayOfWeek: 3, startTime: '16:00', endTime: '20:00' },
      { dayOfWeek: 6, startTime: '10:00', endTime: '13:00' },
    ],
  },
  {
    name: 'Dr. Karim Nasser',
    nameAr: 'د. كريم ناصر',
    email: 'karim.nasser@clinic.local',
    phone: '+20 100 111 2205',
    specialty: 'Ophthalmology',
    bio: 'Ophthalmologist for vision tests, eye infections and cataract follow-up.',
    bioAr: 'طبيب عيون، لفحص النظر وعلاج التهابات العين ومتابعة المياه البيضاء.',
    fee: 350,
    photoUrl: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=600&q=80',
    schedules: [
      { dayOfWeek: 1, startTime: '10:00', endTime: '14:00' },
      { dayOfWeek: 4, startTime: '10:00', endTime: '14:00' },
      { dayOfWeek: 6, startTime: '16:00', endTime: '19:00' },
    ],
  },
  {
    name: 'Dr. Laila Ibrahim',
    nameAr: 'د. ليلى إبراهيم',
    email: 'laila.ibrahim@clinic.local',
    phone: '+20 100 111 2206',
    specialty: 'Dentistry',
    bio: 'Dentist for fillings, cleaning, root canals and orthodontic consultations.',
    bioAr: 'طبيبة أسنان، للحشو والتنظيف وعلاج الجذور واستشارات تقويم الأسنان.',
    fee: 300,
    photoUrl: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=600&q=80',
    schedules: [
      { dayOfWeek: 2, startTime: '09:00', endTime: '13:00' },
      { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' },
      { dayOfWeek: 5, startTime: '16:00', endTime: '20:00' },
    ],
  },
];

function datePlusDays(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function nextDayOfWeek(target: number, minDaysAhead = 1): Date {
  // The next date whose weekday is `target`, at least minDaysAhead away.
  for (let i = minDaysAhead; i <= minDaysAhead + 7; i++) {
    const d = datePlusDays(i);
    if (d.getUTCDay() === target) return d;
  }
  return datePlusDays(minDaysAhead);
}

async function main() {
  // Dev-only wipe so re-seeding is idempotent.
  await prisma.review.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.workingSchedule.deleteMany();
  await prisma.doctorDocument.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.user.deleteMany();

  const adminPassword = await bcrypt.hash(
    process.env.SEED_ADMIN_PASSWORD || 'Admin123!',
    10,
  );
  const patientPassword = await bcrypt.hash('Patient123!', 10);
  const doctorPassword = await bcrypt.hash('Doctor123!', 10);

  await prisma.user.create({
    data: {
      email: process.env.SEED_ADMIN_EMAIL || 'admin@clinic.local',
      password: adminPassword,
      name: 'Clinic Admin',
      role: 'ADMIN',
    },
  });
  const patient = await prisma.user.create({
    data: {
      email: 'patient@clinic.local',
      password: patientPassword,
      name: 'Demo Patient',
      phone: '+20 111 456 9212',
      role: 'PATIENT',
    },
  });

  const doctorIds: Record<string, string> = {};
  for (const d of DOCTORS) {
    const user = await prisma.user.create({
      data: {
        email: d.email,
        password: doctorPassword,
        name: d.name,
        phone: d.phone,
        role: 'DOCTOR',
      },
    });
    const doctor = await prisma.doctor.create({
      data: {
        userId: user.id,
        specialty: d.specialty,
        bio: d.bio,
        bioAr: d.bioAr,
        nameAr: d.nameAr,
        photoUrl: d.photoUrl,
        consultationFee: d.fee,
        // Seeded demo doctors are pre-approved: they are demo data, and
        // the admin (who runs the seed) has already "verified" them.
        verificationStatus: 'APPROVED',
        verificationSubmittedAt: new Date(),
      },
    });
    for (const s of d.schedules) {
      await prisma.workingSchedule.create({
        data: {
          doctorId: doctor.id,
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          slotMinutes: s.slotMinutes ?? 30,
        },
      });
    }
    doctorIds[d.specialty] = doctor.id;
  }

  // Sample appointments for the demo patient — always in the future.
  // Cardiology: next Monday 10:00 (confirmed). Dermatology: next Sunday 11:00 (pending).
  const cardioDate = nextDayOfWeek(1);
  const dermDate = nextDayOfWeek(0);
  await prisma.appointment.create({
    data: {
      doctorId: doctorIds['Cardiology'],
      patientId: patient.id,
      date: cardioDate,
      startTime: '10:00',
      endTime: '10:30',
      status: 'CONFIRMED',
      reason: 'Follow-up checkup',
    },
  });
  await prisma.appointment.create({
    data: {
      doctorId: doctorIds['Dermatology'],
      patientId: patient.id,
      date: dermDate,
      startTime: '11:00',
      endTime: '11:30',
      status: 'PENDING',
      reason: 'Skin consultation',
    },
  });

  // One completed appointment in the past with a review, so the doctor
  // list shows a real rating.
  const pastDate = datePlusDays(-5);
  const completed = await prisma.appointment.create({
    data: {
      doctorId: doctorIds['Pediatrics'],
      patientId: patient.id,
      date: pastDate,
      startTime: '16:00',
      endTime: '16:30',
      status: 'COMPLETED',
      reason: 'Child vaccination',
    },
  });
  await prisma.review.create({
    data: {
      appointmentId: completed.id,
      doctorId: doctorIds['Pediatrics'],
      patientId: patient.id,
      rating: 5,
      comment: 'Very patient with my son and explained everything clearly.',
    },
  });
  await prisma.doctor.update({
    where: { id: doctorIds['Pediatrics'] },
    data: { rating: 5, reviewCount: 1 },
  });

  console.log(`Seeded ${DOCTORS.length} doctors across 6 specialties.`);
  console.log('Admin: admin@clinic.local / Admin123! (or SEED_ADMIN_*)');
  console.log('Patient: patient@clinic.local / Patient123!');
  console.log('Doctors: <firstname>.<lastname>@clinic.local / Doctor123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
