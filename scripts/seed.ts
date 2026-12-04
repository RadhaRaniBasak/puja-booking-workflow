import mongoose from 'mongoose';
import { connectDb } from '../lib/db';
import { Booking, Counter, Notification } from '../lib/models';
import { advance, createBooking, type CreateBookingInput } from '../lib/bookings';
import { STAGES, type Stage } from '../lib/workflow';

interface SeedEntry extends CreateBookingInput {
  targetStage: Stage;
  videoUrl?: string;
}

const SEED_DATA: SeedEntry[] = [
  // 4 Confirmed
  {
    bookingId: 'AS-1041',
    devotee: { name: 'Rohan Kulkarni', phone: '+919800001041', gotra: 'Kashyap' },
    pujaName: 'Rudrabhishek',
    templeName: 'Kashi Vishwanath',
    pujaDate: '2026-12-12T01:30:00.000Z',
    amount: 2100,
    targetStage: 'BOOKING_CONFIRMED',
  },
  {
    bookingId: 'AS-1042',
    devotee: { name: 'Meera Chatterjee', phone: '+919800001042', gotra: 'Shandilya' },
    pujaName: 'Baglamukhi Puja',
    templeName: 'Kamakhya Temple',
    pujaDate: '2026-12-12T03:00:00.000Z',
    amount: 3100,
    targetStage: 'BOOKING_CONFIRMED',
  },
  {
    bookingId: 'AS-1043',
    devotee: { name: 'Vikramaditya Joshi', phone: '+919800001043', gotra: 'Bharadwaj' },
    pujaName: 'Navagraha Shanti',
    templeName: 'Mahakaleshwar',
    pujaDate: '2026-12-13T02:00:00.000Z',
    amount: 2500,
    targetStage: 'BOOKING_CONFIRMED',
  },
  {
    bookingId: 'AS-1044',
    devotee: { name: 'Priya Nair', phone: '+919800001044' },
    pujaName: 'Satyanarayan Katha',
    templeName: 'Siddhivinayak',
    pujaDate: '2026-12-14T04:30:00.000Z',
    amount: 1500,
    targetStage: 'BOOKING_CONFIRMED',
  },
  // 4 Puja Started
  {
    bookingId: 'AS-1045',
    devotee: { name: 'Siddharth Agarwal', phone: '+919800001045', gotra: 'Garg' },
    pujaName: 'Mahamrityunjaya Jaap',
    templeName: 'Trimbakeshwar',
    pujaDate: '2026-12-10T01:00:00.000Z',
    amount: 5100,
    targetStage: 'PUJA_STARTED',
  },
  {
    bookingId: 'AS-1046',
    devotee: { name: 'Kavita Deshmukh', phone: '+919800001046', gotra: 'Atri' },
    pujaName: 'Kaal Sarp Dosh Nivaran',
    templeName: 'Trimbakeshwar',
    pujaDate: '2026-12-10T02:30:00.000Z',
    amount: 4100,
    targetStage: 'PUJA_STARTED',
  },
  {
    bookingId: 'AS-1047',
    devotee: { name: 'Arjun Malhotra', phone: '+919800001047', gotra: 'Vashistha' },
    pujaName: 'Sundarkand Path',
    templeName: 'Hanuman Garhi',
    pujaDate: '2026-12-10T04:00:00.000Z',
    amount: 1800,
    targetStage: 'PUJA_STARTED',
  },
  {
    bookingId: 'AS-1048',
    devotee: { name: 'Nandini Sen', phone: '+919800001048', gotra: 'Alambayan' },
    pujaName: 'Chandi Path',
    templeName: 'Kalighat',
    pujaDate: '2026-12-11T01:30:00.000Z',
    amount: 3500,
    targetStage: 'PUJA_STARTED',
  },
  // 4 Puja Completed
  {
    bookingId: 'AS-1049',
    devotee: { name: 'Deepak Verma', phone: '+919800001049', gotra: 'Gautam' },
    pujaName: 'Rudrabhishek',
    templeName: 'Mahakaleshwar',
    pujaDate: '2026-12-08T01:30:00.000Z',
    amount: 2100,
    targetStage: 'PUJA_COMPLETED',
  },
  {
    bookingId: 'AS-1050',
    devotee: { name: 'Sonal Patel', phone: '+919800001050', gotra: 'Kashyap' },
    pujaName: 'Lakshmi Narayan Puja',
    templeName: 'Somnath',
    pujaDate: '2026-12-08T03:30:00.000Z',
    amount: 2800,
    targetStage: 'PUJA_COMPLETED',
  },
  {
    bookingId: 'AS-1051',
    devotee: { name: 'Karthik Iyer', phone: '+919800001051', gotra: 'Kaundinya' },
    pujaName: 'Navagraha Shanti',
    templeName: 'Rameshwaram',
    pujaDate: '2026-12-09T02:00:00.000Z',
    amount: 2500,
    targetStage: 'PUJA_COMPLETED',
  },
  {
    bookingId: 'AS-1052',
    devotee: { name: 'Ritu Bansal', phone: '+919800001052' },
    pujaName: 'Mangal Dosh Nivaran',
    templeName: 'Mangalnath Temple',
    pujaDate: '2026-12-09T03:00:00.000Z',
    amount: 2200,
    targetStage: 'PUJA_COMPLETED',
  },
  // 3 Video Available
  {
    bookingId: 'AS-1053',
    devotee: { name: 'Abhishek Mishra', phone: '+919800001053', gotra: 'Bharadwaj' },
    pujaName: 'Rudrabhishek',
    templeName: 'Kashi Vishwanath',
    pujaDate: '2026-12-05T01:30:00.000Z',
    amount: 2100,
    targetStage: 'VIDEO_AVAILABLE',
    videoUrl: 'https://videos.aaradhyasetu.com/puja/as-1053',
  },
  {
    bookingId: 'AS-1054',
    devotee: { name: 'Tanvi Rao', phone: '+919800001054', gotra: 'Atri' },
    pujaName: 'Kamakhya Sindoor Archana',
    templeName: 'Kamakhya Temple',
    pujaDate: '2026-12-06T02:00:00.000Z',
    amount: 3100,
    targetStage: 'VIDEO_AVAILABLE',
    videoUrl: 'https://videos.aaradhyasetu.com/puja/as-1054',
  },
  {
    bookingId: 'AS-1055',
    devotee: { name: 'Harshvardhan Singh', phone: '+919800001055', gotra: 'Vashistha' },
    pujaName: 'Mahamrityunjaya Jaap',
    templeName: 'Kashi Vishwanath',
    pujaDate: '2026-12-07T01:00:00.000Z',
    amount: 5100,
    targetStage: 'VIDEO_AVAILABLE',
    videoUrl: 'https://videos.aaradhyasetu.com/puja/as-1055',
  },
];

async function run() {
  await connectDb();
  await Promise.all([Booking.deleteMany({}), Notification.deleteMany({})]);
  await Promise.all([Booking.syncIndexes(), Notification.syncIndexes()]);
  await Counter.findByIdAndUpdate(
    'bookingId',
    { $set: { seq: 1055 } },
    { upsert: true },
  );

  for (const entry of SEED_DATA) {
    const { targetStage, videoUrl, ...bookingInput } = entry;
    let current = await createBooking(bookingInput);
    const targetIndex = STAGES.indexOf(targetStage);

    for (let step = 0; step < targetIndex; step++) {
      const nextStage = STAGES[step + 1];
      const res = await advance(
        current._id.toString(),
        current.status,
        nextStage === 'VIDEO_AVAILABLE' ? videoUrl : undefined,
      );
      if (!res.ok) {
        throw new Error(`Seed failed on ${entry.bookingId}: ${res.error}`);
      }
      current = res.booking;
    }
  }

  const [bookingCount, notifCount] = await Promise.all([
    Booking.countDocuments(),
    Notification.countDocuments(),
  ]);
  console.log(`Seeded ${bookingCount} bookings and ${notifCount} notifications.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
