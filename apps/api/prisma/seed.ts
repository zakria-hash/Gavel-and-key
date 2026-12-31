import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config({ path: [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '../../.env')] });

import { PrismaClient, type Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import { SAMPLE_IMAGE, reservationFeePence } from '@auction/contracts';

const prisma = new PrismaClient();

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function main(): Promise<void> {
  // Demo seed data only. On a public demo host, set ALLOW_DEMO_SEED=1 on purpose.
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== '1') {
    throw new Error('Refusing to seed when NODE_ENV=production (set ALLOW_DEMO_SEED=1 for a demo host).');
  }
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'demo-admin-pass-2026';
  const demoHash = await hash('DemoPass123!', 12);
  const adminHash = await hash(adminPassword, 12);
  const now = Date.now();
  const at = (ms: number) => new Date(now + ms);
  const hours = (h: number) => h * 3600_000;
  const days = (d: number) => d * 24 * hours(1);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { passwordHash: adminHash, fullName: 'Demo Admin', role: 'ADMIN' },
    create: { id: ID(1), email: adminEmail, passwordHash: adminHash, fullName: 'Demo Admin', role: 'ADMIN' },
  });
  const users = [
    { id: ID(2), email: 'seller1@example.com', fullName: 'Sarah Bennett', role: 'SELLER' as const, agencyName: null as string | null },
    { id: ID(3), email: 'seller2@example.com', fullName: 'James Carter', role: 'SELLER' as const, agencyName: null as string | null },
    { id: ID(4), email: 'buyer1@example.com', fullName: 'Samantha Reeve', role: 'BUYER' as const, agencyName: null as string | null },
    { id: ID(5), email: 'buyer2@example.com', fullName: 'Omar Haddad', role: 'BUYER' as const, agencyName: null as string | null },
    { id: ID(6), email: 'buyer3@example.com', fullName: 'Priya Shah', role: 'BUYER' as const, agencyName: null as string | null },
    { id: ID(7), email: 'agency1@example.com', fullName: 'Daniel Hart', role: 'AGENCY' as const, agencyName: 'Harbour & Vale Estates' },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, role: u.role, agencyName: u.agencyName, passwordHash: demoHash },
      create: { ...u, passwordHash: demoHash },
    });
  }
  void admin;

  interface SeedListing {
    id: string;
    n: number;
    sellerId: string;
    title: string;
    description: string;
    addressLine1: string;
    town: string;
    postcode: string;
    propertyType: 'HOUSE' | 'FLAT' | 'BUNGALOW' | 'LAND';
    bedrooms: number;
    tenure: 'FREEHOLD' | 'LEASEHOLD' | 'NOT_APPLICABLE';
    epc: string | null;
    guidePence: number;
    startPence: number;
    reservePence: number;
    buyNowPence?: number;
    stepPence: number;
    lotNumber: number;
    startAt: Date;
    endAt: Date;
    auctionStatus: 'SCHEDULED' | 'LIVE' | 'ENDED_SOLD' | 'ENDED_UNSOLD';
    bids: { bidderId: string; amountPence: number; at: Date }[];
    winnerId?: string;
    endedAt?: Date;
    payment?: { paid: boolean };
    images: string[];
  }

  // 20 live photo lots, one per image in assets/img. n is used for deterministic auction/bid/payment ids.
  // n = 8 is kept for the ended-sold payment demo lot (id 108) below.
  const demoNote = 'Demo listing with sample information; photos are illustrative.';

  // Extra lot facts for the property page. Sample information for the demo, not surveyed facts.
  interface LotFacts {
    council?: string;
    features: string[];
    leaseYears?: number;
    groundRentPence?: number;
    serviceChargePence?: number;
    rentPence?: number;
    note?: string;
    notice?: string;
    addendum?: { at: Date; note: string };
  }
  const LOT_FACTS: Record<number, LotFacts> = {
    1: { council: 'H', features: ['Grade II listed townhouse', 'Original sash windows', 'Walled garden', 'Views over the Thames valley', 'Vacant possession'], rentPence: 420_000, note: 'A rare listed house on Richmond Hill. Check the listed-building consents in the pack before you bid.', addendum: { at: at(-hours(6)), note: 'The seller\u2019s solicitor has added a reply to a local search enquiry. Please read the addendum in the pack before you bid.' } },
    2: { council: 'G', features: ['Honey-stone cottage', 'Large garden and old orchard', 'Converted stone barn', 'Recently re-roofed', 'Quiet lane'], rentPence: 260_000, note: 'Recently re-roofed. The stone barn may suit a home office, subject to consent.' },
    3: { council: 'G', features: ['Top-floor penthouse', 'Wrap-around terrace', 'Docklands views', 'Secure parking space', '24-hour concierge'], leaseYears: 994, groundRentPence: 75_000, serviceChargePence: 1_450_000, rentPence: 360_000, note: 'Read the service charge accounts and the lease in the pack before you bid.' },
    4: { council: 'F', features: ['Bath stone terrace', 'Arranged over three floors', 'Period fireplaces', 'Courtyard garden', 'Walk to the city centre'], rentPence: 240_000, note: 'Period house. Buyers should check the survey and any listed consent.' },
    5: { council: 'D', features: ['Whitewashed cottage', 'Harbour and sea views', 'Cobbled lane', 'Holiday-let history'], rentPence: 150_000, note: 'A proven holiday let. Check the letting history and any use rules in the pack.' },
    6: { council: 'G', features: ['Detached family house', 'Large garden', 'Double garage', 'Study', 'Close to schools and the station'], rentPence: 300_000, note: 'Family house at the end of a quiet cul-de-sac.' },
    7: { council: 'F', features: ['First-floor apartment', 'Share of freehold', 'Drawing room with high ceilings', 'Private garden', 'Near Richmond Park'], leaseYears: 962, groundRentPence: 15_000, serviceChargePence: 480_000, rentPence: 265_000, note: 'Share of freehold: the lease and management company details are in the pack.' },
    8: { council: 'G', features: ['Detached family house', 'Four bedrooms', 'Guildford location', 'Sold at auction'], rentPence: 300_000 },
    9: { council: 'D', features: ['Georgian terrace', 'Two fireplaces', 'Large sitting room', 'Walk to the city centre'], leaseYears: 957, groundRentPence: 25_000, serviceChargePence: 280_000, rentPence: 170_000, note: 'First-floor maisonette with period features.' },
    10: { council: 'D', features: ['Converted net loft', 'Exposed beams', 'Harbour views', 'Walk to Porthmeor Beach'], leaseYears: 121, groundRentPence: 25_000, serviceChargePence: 310_000, rentPence: 145_000, note: 'Top-floor loft with harbour views.' },
    11: { council: 'G', features: ['14th floor', 'Floor-to-ceiling glass', 'Docklands views', 'Concierge', 'Secure parking'], leaseYears: 987, groundRentPence: 50_000, serviceChargePence: 790_000, rentPence: 295_000, note: 'High-floor apartment with dock views.' },
    12: { council: 'E', features: ['9th floor', 'Separate sleeping area', 'Fitted storage', 'Good first home or letting'], leaseYears: 981, groundRentPence: 50_000, serviceChargePence: 540_000, rentPence: 185_000, note: 'Compact studio in a modern block.' },
    13: { council: 'F', features: ['Large private terrace', 'Water views', 'Open-plan living', 'Lift access', 'Long lease'], leaseYears: 121, groundRentPence: 45_000, serviceChargePence: 760_000, rentPence: 280_000, note: 'Terrace loft with a long lease.' },
    14: { council: 'F', features: ['Two-bedroom bungalow', 'Level garden', 'Detached garage', 'Fitted kitchen', 'No onward chain'], rentPence: 260_000, note: 'Single-level home close to Kew Gardens.' },
    15: { council: 'E', features: ['Converted stone barn', 'Double-height sitting room', 'Doors onto the old orchard', 'Edge-of-village setting'], rentPence: 200_000, note: 'Converted barn. Check the conversion consents in the pack.' },
    16: { council: 'D', features: ['Honey-stone bungalow', 'Private courtyard garden', 'All rooms on one level', 'Close to the High Street'], rentPence: 150_000, note: 'Single-level home a short walk from the High Street.' },
    17: { council: 'E', features: ['Bath stone bungalow', 'Three bedrooms', 'Fitted kitchen', 'Parking', 'Good-sized garden'], rentPence: 195_000, note: 'Bungalow on the southern slopes of Bath.' },
    18: { council: 'D', features: ['Sea views', 'Sheltered garden', 'Walk to Porthmeor Beach', 'Holiday-let history'], rentPence: 145_000, note: 'Holiday let a short walk from the beach.' },
    19: { council: 'G', features: ['Detached family house', 'Wide sitting room', 'Study', 'Large rear garden', 'Close to schools and the station'], rentPence: 285_000, note: 'Four-bedroom family house in a quiet road.' },
    20: { council: 'F', features: ['Open-plan kitchen and dining room', 'Utility room', 'Mature garden with patio', 'Easy access to the A3'], rentPence: 225_000, note: 'Three-bedroom bungalow with a mature garden.' },
    21: { council: 'F', features: ['Large lawned garden', 'Patio for outdoor dining', 'Separate home office', 'Close to the North Downs'], rentPence: 235_000, note: 'Family house with a separate home office.' },
    22: { council: 'E', features: ['Converted chapel', 'High arched windows', 'Open-plan reception room', 'Walled garden'], rentPence: 170_000 },
    23: { features: ['Level building plot', 'Outline planning permission for a three-bedroom detached house', 'Sought-after residential area', 'Services believed to be nearby'], notice: 'Buyers must make their own planning and services enquiries. No warranty is given about services or planning.' },
    24: { council: 'F', features: ['Three-bedroom mews house', 'Gated courtyard', 'Private patio', 'Study', 'Integral garage', 'No onward chain'], rentPence: 290_000, note: 'Mews house a short walk from the river and the town centre.' },
    25: { council: 'E', features: ['Converted coach house', 'Walled garden', 'Off-street parking', 'Walk to the station', 'Open-plan living room'], rentPence: 165_000, note: 'Character coach house with parking and a walled garden.' },
  };
  const CONTACTS = [
    { name: 'Daniel Hart', role: 'Auctioneer' },
    { name: 'Priya Nair', role: 'Property specialist' },
    { name: 'Tom Whitfield', role: 'Auctioneer' },
    { name: 'Aisha Bello', role: 'Property specialist' },
  ];
  const listings: SeedListing[] = [
    {
      id: ID(101), n: 1, sellerId: ID(2),
      title: 'The Georgian',
      description:
        'A Grade II listed townhouse on Richmond Hill, with original sash windows, a walled garden and views over the Thames valley. Offered with vacant possession. ' + demoNote,
      addressLine1: 'The Georgian, Richmond Hill', town: 'London', postcode: 'TW10 6RP', propertyType: 'HOUSE', bedrooms: 3, tenure: 'FREEHOLD', epc: 'D',
      guidePence: 125_000_000, startPence: 115_000_000, reservePence: 117_500_000, stepPence: 1_000_000, lotNumber: 1,
      startAt: at(-hours(24)), endAt: at(hours(3)), auctionStatus: 'LIVE',
      bids: [
        { bidderId: ID(4), amountPence: 115_000_000, at: at(-hours(20)) },
        { bidderId: ID(5), amountPence: 118_000_000, at: at(-hours(5)) },
      ],
      winnerId: ID(5),
      images: ['/img/georgian.jpg'],
    },
    {
      id: ID(102), n: 2, sellerId: ID(2),
      title: 'Orchard Cottage',
      description:
        'A honey-stone cottage at the end of a quiet lane, with a large garden, old orchard and a converted stone barn. Recently re-roofed and ready to move into. ' + demoNote,
      addressLine1: 'Orchard Cottage, Church Street', town: 'Chipping Campden', postcode: 'GL55 6AN', propertyType: 'HOUSE', bedrooms: 4, tenure: 'FREEHOLD', epc: 'E',
      guidePence: 79_500_000, startPence: 75_000_000, reservePence: 77_500_000, buyNowPence: 83_000_000, stepPence: 1_000_000, lotNumber: 2,
      startAt: at(-hours(6)), endAt: at(days(2)), auctionStatus: 'LIVE', bids: [],
      images: ['/img/cottage.jpg'],
    },
    {
      id: ID(103), n: 3, sellerId: ID(3),
      title: 'Skyline Penthouse',
      description:
        'A top-floor apartment with floor-to-ceiling glass, a wrap-around terrace and views across the docklands. Includes a secure parking space and 24-hour concierge. ' + demoNote,
      addressLine1: 'Penthouse, 1 Canada Square', town: 'London', postcode: 'E14 5AB', propertyType: 'FLAT', bedrooms: 2, tenure: 'LEASEHOLD', epc: 'B',
      guidePence: 115_000_000, startPence: 105_000_000, reservePence: 110_000_000, stepPence: 1_000_000, lotNumber: 3,
      startAt: at(-hours(12)), endAt: at(days(1)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(4), amountPence: 105_000_000, at: at(-hours(2)) }],
      winnerId: ID(4),
      images: ['/img/penthouse.jpg'],
    },
    {
      id: ID(104), n: 4, sellerId: ID(3),
      title: '14 Marlborough Terrace',
      description:
        'A Georgian terraced house of Bath stone, a short walk from the city centre. Three floors, period fireplaces and a courtyard garden to the rear. ' + demoNote,
      addressLine1: '14 Marlborough Terrace', town: 'Bath', postcode: 'BA1 2AA', propertyType: 'HOUSE', bedrooms: 3, tenure: 'FREEHOLD', epc: 'D',
      guidePence: 67_500_000, startPence: 62_500_000, reservePence: 65_000_000, buyNowPence: 70_000_000, stepPence: 1_000_000, lotNumber: 4,
      startAt: at(-hours(8)), endAt: at(days(3)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(6), amountPence: 65_500_000, at: at(-hours(2)) }],
      winnerId: ID(6),
      images: ['/img/victorian.jpg'],
    },
    {
      id: ID(105), n: 5, sellerId: ID(2),
      title: 'Harbour Cottage',
      description:
        'A whitewashed cottage on a cobbled lane above the harbour, with sea views from the upper floor. A popular holiday let for most of the year. ' + demoNote,
      addressLine1: 'Harbour Cottage, The Wharf', town: 'St Ives', postcode: 'TR26 1AA', propertyType: 'HOUSE', bedrooms: 2, tenure: 'FREEHOLD', epc: 'F',
      guidePence: 52_500_000, startPence: 47_500_000, reservePence: 50_000_000, stepPence: 1_000_000, lotNumber: 5,
      startAt: at(-hours(3)), endAt: at(days(4)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(4), amountPence: 50_500_000, at: at(-hours(1)) }],
      winnerId: ID(4),
      images: ['/img/coastal.jpg'],
    },
    {
      id: ID(106), n: 6, sellerId: ID(3),
      title: 'Larchwood House',
      description:
        'A detached family house at the end of a cul-de-sac, with a large garden, double garage and a study. Close to good schools and the station. ' + demoNote,
      addressLine1: 'Larchwood House, 3 Larchwood Close', town: 'Guildford', postcode: 'GU1 2AA', propertyType: 'HOUSE', bedrooms: 4, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 97_500_000, startPence: 90_000_000, reservePence: 95_000_000, stepPence: 1_000_000, lotNumber: 6,
      startAt: at(-hours(34)), endAt: at(days(2) + hours(4)), auctionStatus: 'LIVE',
      bids: [
        { bidderId: ID(5), amountPence: 91_000_000, at: at(-hours(5)) },
        { bidderId: ID(6), amountPence: 96_000_000, at: at(-hours(2)) },
      ],
      winnerId: ID(6),
      images: ['/img/family.jpg'],
    },
    {
      id: ID(107), n: 7, sellerId: ID(2),
      title: 'The Richmond Apartment',
      description:
        'A first-floor apartment in a stucco-fronted house near Richmond Park, with a grand drawing room and high ceilings. Share of freehold and a private garden. ' + demoNote,
      addressLine1: 'Flat 2, 18 Richmond Hill', town: 'London', postcode: 'TW10 6RH', propertyType: 'FLAT', bedrooms: 2, tenure: 'LEASEHOLD', epc: 'C',
      guidePence: 69_500_000, startPence: 65_000_000, reservePence: 67_500_000, stepPence: 500_000, lotNumber: 7,
      startAt: at(-hours(14)), endAt: at(days(1) + hours(5)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(4), amountPence: 67_500_000, at: at(-hours(3)) }],
      winnerId: ID(4),
      images: ['/img/georgian-living.jpg'],
    },
    {
      id: ID(109), n: 9, sellerId: ID(3),
      title: 'Bath Stone Maisonette',
      description:
        'A two-bedroom maisonette in a Georgian terrace of Bath stone, with a large sitting room and two fireplaces. A short walk to the city centre. ' + demoNote,
      addressLine1: 'Maisonette, 7 Great Pulteney Street', town: 'Bath', postcode: 'BA2 4AA', propertyType: 'FLAT', bedrooms: 2, tenure: 'LEASEHOLD', epc: 'D',
      guidePence: 42_500_000, startPence: 39_500_000, reservePence: 41_000_000, buyNowPence: 44_500_000, stepPence: 500_000, lotNumber: 8,
      startAt: at(-hours(20)), endAt: at(days(2) + hours(8)), auctionStatus: 'LIVE', bids: [],
      images: ['/img/victorian-living.jpg'],
    },
    {
      id: ID(110), n: 10, sellerId: ID(2),
      title: 'Harbour Loft',
      description:
        'A light two-bedroom loft on the top floor of a converted net loft, with exposed beams and views over the harbour. A short walk to Porthmeor Beach. ' + demoNote,
      addressLine1: 'Harbour Loft, Back Road East', town: 'St Ives', postcode: 'TR26 1AB', propertyType: 'FLAT', bedrooms: 2, tenure: 'LEASEHOLD', epc: 'E',
      guidePence: 41_500_000, startPence: 38_500_000, reservePence: 40_000_000, stepPence: 500_000, lotNumber: 9,
      startAt: at(-days(2)), endAt: at(days(3) + hours(6)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(6), amountPence: 40_000_000, at: at(-hours(4)) }],
      winnerId: ID(6),
      images: ['/img/coastal-living.jpg'],
    },
    {
      id: ID(111), n: 11, sellerId: ID(3),
      title: 'Docklands Glass Apartment',
      description:
        'A bright two-bedroom apartment on the 14th floor, with floor-to-ceiling glass and views across the docklands. Concierge and secure parking. ' + demoNote,
      addressLine1: 'Apartment 1402, 2 South Quay', town: 'London', postcode: 'E14 9AB', propertyType: 'FLAT', bedrooms: 2, tenure: 'LEASEHOLD', epc: 'B',
      guidePence: 67_500_000, startPence: 62_500_000, reservePence: 65_000_000, stepPence: 500_000, lotNumber: 10,
      startAt: at(-hours(16)), endAt: at(days(1) + hours(9)), auctionStatus: 'LIVE',
      bids: [
        { bidderId: ID(5), amountPence: 63_000_000, at: at(-hours(6)) },
        { bidderId: ID(4), amountPence: 65_000_000, at: at(-hours(1)) },
      ],
      winnerId: ID(4),
      images: ['/img/penthouse-living.jpg'],
    },
    {
      id: ID(112), n: 12, sellerId: ID(3),
      title: 'Canary Wharf Studio',
      description:
        'A one-bedroom studio apartment with a separate sleeping area and fitted storage, on the 9th floor of a modern block. Ideal for a first home or letting. ' + demoNote,
      addressLine1: 'Studio 904, 5 Pan Peninsula Square', town: 'London', postcode: 'E14 9HD', propertyType: 'FLAT', bedrooms: 1, tenure: 'LEASEHOLD', epc: 'B',
      guidePence: 36_500_000, startPence: 34_500_000, reservePence: 35_500_000, buyNowPence: 38_000_000, stepPence: 250_000, lotNumber: 11,
      startAt: at(-hours(22)), endAt: at(days(4)), auctionStatus: 'LIVE', bids: [],
      images: ['/img/penthouse-bedroom.jpg'],
    },
    {
      id: ID(113), n: 13, sellerId: ID(2),
      title: 'Terrace Loft',
      description:
        'A two-bedroom loft with a large private terrace and views over the water. Open-plan living, lift access and a long lease. ' + demoNote,
      addressLine1: 'Loft 3, 12 Millharbour', town: 'London', postcode: 'E14 9AB', propertyType: 'FLAT', bedrooms: 2, tenure: 'LEASEHOLD', epc: 'B',
      guidePence: 62_500_000, startPence: 57_500_000, reservePence: 60_000_000, stepPence: 500_000, lotNumber: 12,
      startAt: at(-hours(30)), endAt: at(days(2) + hours(10)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(6), amountPence: 60_500_000, at: at(-hours(5)) }],
      winnerId: ID(6),
      images: ['/img/penthouse-terrace.jpg'],
    },
    {
      id: ID(114), n: 14, sellerId: ID(2),
      title: "Gardeners' Bungalow",
      description:
        'A two-bedroom bungalow at the end of a quiet residential road, with a fitted kitchen, a level garden and a detached garage. No onward chain. ' + demoNote,
      addressLine1: '4 Kew Gardens Road', town: 'Richmond', postcode: 'TW9 3AA', propertyType: 'BUNGALOW', bedrooms: 2, tenure: 'FREEHOLD', epc: 'D',
      guidePence: 72_500_000, startPence: 67_500_000, reservePence: 70_000_000, stepPence: 500_000, lotNumber: 13,
      startAt: at(-days(2)), endAt: at(days(3)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(5), amountPence: 70_000_000, at: at(-hours(7)) }],
      winnerId: ID(5),
      images: ['/img/georgian-kitchen.jpg'],
    },
    {
      id: ID(115), n: 15, sellerId: ID(3),
      title: 'Orchard Barn',
      description:
        'A stone barn converted into a three-bedroom house, with a double-height sitting room and doors onto the old orchard. Quiet edge-of-village setting. ' + demoNote,
      addressLine1: 'Orchard Barn, Broad Campden', town: 'Chipping Campden', postcode: 'GL55 6AB', propertyType: 'HOUSE', bedrooms: 3, tenure: 'FREEHOLD', epc: 'D',
      guidePence: 62_500_000, startPence: 57_500_000, reservePence: 60_000_000, buyNowPence: 66_000_000, stepPence: 500_000, lotNumber: 14,
      startAt: at(-days(3)), endAt: at(days(5)), auctionStatus: 'LIVE', bids: [],
      images: ['/img/cottage-living.jpg'],
    },
    {
      id: ID(116), n: 16, sellerId: ID(2),
      title: 'Honeystone Bungalow',
      description:
        'A honey-stone bungalow with two bedrooms, a bright kitchen and a private courtyard garden. All rooms on one level and close to the High Street. ' + demoNote,
      addressLine1: '11 Aston Road', town: 'Chipping Campden', postcode: 'GL55 6AN', propertyType: 'BUNGALOW', bedrooms: 2, tenure: 'FREEHOLD', epc: 'E',
      guidePence: 47_500_000, startPence: 44_000_000, reservePence: 45_500_000, stepPence: 500_000, lotNumber: 15,
      startAt: at(-days(2)), endAt: at(days(4) + hours(6)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(4), amountPence: 46_000_000, at: at(-hours(3)) }],
      winnerId: ID(4),
      images: ['/img/cottage-kitchen.jpg'],
    },
    {
      id: ID(117), n: 17, sellerId: ID(3),
      title: 'Combe Down Bungalow',
      description:
        'A three-bedroom bungalow of Bath stone on the southern slopes of the city, with a fitted kitchen, parking and a good-sized garden. ' + demoNote,
      addressLine1: '22 Combe Road', town: 'Bath', postcode: 'BA2 5AA', propertyType: 'BUNGALOW', bedrooms: 3, tenure: 'FREEHOLD', epc: 'D',
      guidePence: 54_500_000, startPence: 50_000_000, reservePence: 52_000_000, stepPence: 500_000, lotNumber: 16,
      startAt: at(-days(3)), endAt: at(days(5) + hours(3)), auctionStatus: 'LIVE', bids: [],
      images: ['/img/victorian-kitchen.jpg'],
    },
    {
      id: ID(118), n: 18, sellerId: ID(2),
      title: 'Porthmeor Bungalow',
      description:
        'A two-bedroom bungalow a short walk from Porthmeor Beach, with sea views from the kitchen window and a sheltered garden. A proven holiday let. ' + demoNote,
      addressLine1: '9 Bowling Green Terrace', town: 'St Ives', postcode: 'TR26 1JZ', propertyType: 'BUNGALOW', bedrooms: 2, tenure: 'FREEHOLD', epc: 'E',
      guidePence: 52_500_000, startPence: 48_500_000, reservePence: 50_500_000, stepPence: 500_000, lotNumber: 17,
      startAt: at(-days(2)), endAt: at(days(3) + hours(12)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(6), amountPence: 50_500_000, at: at(-hours(6)) }],
      winnerId: ID(6),
      images: ['/img/coastal-kitchen.jpg'],
    },
    {
      id: ID(119), n: 19, sellerId: ID(3),
      title: 'Oakfield House',
      description:
        'A four-bedroom detached family house with a wide sitting room, a study and a large rear garden. In a quiet road close to schools and the station. ' + demoNote,
      addressLine1: 'Oakfield House, 15 Oakfield Road', town: 'Guildford', postcode: 'GU2 4AA', propertyType: 'HOUSE', bedrooms: 4, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 87_500_000, startPence: 82_000_000, reservePence: 85_000_000, stepPence: 1_000_000, lotNumber: 18,
      startAt: at(-days(3)), endAt: at(days(6)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(5), amountPence: 85_000_000, at: at(-hours(9)) }],
      winnerId: ID(5),
      images: ['/img/family-living.jpg'],
    },
    {
      id: ID(120), n: 20, sellerId: ID(2),
      title: 'Shere Bungalow',
      description:
        'A three-bedroom bungalow with an open-plan kitchen and dining room, a utility room and a mature garden with a patio. Easy access to the A3. ' + demoNote,
      addressLine1: '6 Shere Road', town: 'Guildford', postcode: 'GU5 9AA', propertyType: 'BUNGALOW', bedrooms: 3, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 64_500_000, startPence: 59_500_000, reservePence: 62_000_000, buyNowPence: 68_000_000, stepPence: 500_000, lotNumber: 19,
      startAt: at(-days(3)), endAt: at(days(6) + hours(5)), auctionStatus: 'LIVE', bids: [],
      images: ['/img/family-kitchen.jpg'],
    },
    {
      id: ID(121), n: 21, sellerId: ID(3),
      title: 'The Garden House',
      description:
        'A three-bedroom family house with a large lawned garden, a patio for outdoor dining and a separate home office. Close to the North Downs. ' + demoNote,
      addressLine1: 'The Garden House, 21 Pewley Hill', town: 'Guildford', postcode: 'GU1 1AA', propertyType: 'HOUSE', bedrooms: 3, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 57_500_000, startPence: 53_500_000, reservePence: 55_500_000, stepPence: 500_000, lotNumber: 20,
      startAt: at(-days(3)), endAt: at(days(5) + hours(9)), auctionStatus: 'LIVE',
      bids: [{ bidderId: ID(4), amountPence: 56_000_000, at: at(-hours(8)) }],
      winnerId: ID(4),
      images: ['/img/family-garden.jpg'],
    },
    {
      id: ID(108), n: 8, sellerId: ID(3),
      title: 'The Willows',
      description:
        'A detached family house in Guildford, sold at auction. The winning bidder has an example reservation fee waiting to be paid. ' + demoNote,
      addressLine1: 'The Willows, 3 Larchwood Close', town: 'Guildford', postcode: 'GU1 2AA', propertyType: 'HOUSE', bedrooms: 4, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 89_500_000, startPence: 85_000_000, reservePence: 87_500_000, stepPence: 1_000_000, lotNumber: 23,
      startAt: at(-days(4)), endAt: at(-hours(1)), auctionStatus: 'ENDED_SOLD',
      bids: [{ bidderId: ID(5), amountPence: 89_000_000, at: at(-hours(3)) }],
      winnerId: ID(5), endedAt: at(-hours(1)), payment: { paid: false },
      images: ['/sample-property.svg'],
    },
    {
      id: ID(122), n: 22, sellerId: ID(3),
      title: 'The Old Chapel',
      description:
        'A converted chapel with high arched windows, an open-plan reception room and a walled garden. Sold at auction with vacant possession; the example buyer fee was paid in full. Demo listing with sample information.',
      addressLine1: 'The Old Chapel, 9 Mill Lane', town: 'Knutsford', postcode: 'WA16 0AA', propertyType: 'HOUSE', bedrooms: 2, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 46_500_000, startPence: 42_500_000, reservePence: 44_500_000, stepPence: 500_000, lotNumber: 21,
      startAt: at(-days(6)), endAt: at(-days(1)), auctionStatus: 'ENDED_SOLD',
      bids: [{ bidderId: ID(4), amountPence: 47_000_000, at: at(-days(2)) }],
      winnerId: ID(4), endedAt: at(-days(1)), payment: { paid: true },
      images: ['/sample-property.svg'],
    },
    {
      id: ID(123), n: 23, sellerId: ID(2),
      title: 'Millbrook building plot',
      description:
        'A level building plot with outline planning permission for a single three-bedroom detached dwelling, in a sought-after residential area. All services are believed to be nearby; buyers should make their own planning enquiries. Demo listing with sample information.',
      addressLine1: 'Land at Millbrook Lane', town: 'Altrincham', postcode: 'WA14 1AA', propertyType: 'LAND', bedrooms: 0, tenure: 'FREEHOLD', epc: null,
      guidePence: 32_500_000, startPence: 29_500_000, reservePence: 31_000_000, stepPence: 500_000, lotNumber: 22,
      startAt: at(-days(5)), endAt: at(-days(2)), auctionStatus: 'ENDED_UNSOLD', bids: [], endedAt: at(-days(2)),
      images: ['/sample-property.svg'],
    },
    {
      id: ID(125), n: 24, sellerId: ID(2),
      title: 'Riverside Mews House',
      description:
        'A three-bedroom mews house in a gated courtyard a short walk from the river, with a private patio, a study and an integral garage. Offered with no onward chain. ' + demoNote,
      addressLine1: '2 Riverside Mews', town: 'Kingston upon Thames', postcode: 'KT1 1AA', propertyType: 'HOUSE', bedrooms: 3, tenure: 'FREEHOLD', epc: 'C',
      guidePence: 72_500_000, startPence: 67_500_000, reservePence: 70_000_000, buyNowPence: 76_000_000, stepPence: 500_000, lotNumber: 24,
      startAt: at(days(2) + hours(3)), endAt: at(days(5) + hours(3)), auctionStatus: 'SCHEDULED', bids: [],
      images: ['/sample-property.svg'],
    },
    {
      id: ID(126), n: 25, sellerId: ID(3),
      title: 'The Coach House',
      description:
        'A two-bedroom converted coach house with a walled garden, off-street parking and a station a short walk away. Character brickwork and an open-plan living room. ' + demoNote,
      addressLine1: 'The Coach House, 14 Stamford Road', town: 'Altrincham', postcode: 'WA14 3AA', propertyType: 'HOUSE', bedrooms: 2, tenure: 'FREEHOLD', epc: 'D',
      guidePence: 38_500_000, startPence: 35_000_000, reservePence: 36_500_000, stepPence: 500_000, lotNumber: 25,
      startAt: at(days(4) + hours(6)), endAt: at(days(7) + hours(6)), auctionStatus: 'SCHEDULED', bids: [],
      images: ['/sample-property.svg'],
    },
  ];

  for (const l of listings) {
    const facts = LOT_FACTS[l.n] ?? { features: [] };
    const contact = CONTACTS[(l.n - 1) % CONTACTS.length]!;
    const listingData: Prisma.ListingUncheckedCreateInput = {
      id: l.id,
      sellerId: l.sellerId,
      title: l.title,
      description: l.description,
      addressLine1: l.addressLine1,
      town: l.town,
      postcode: l.postcode,
      propertyType: l.propertyType,
      bedrooms: l.bedrooms,
      tenure: l.tenure,
      epcRating: l.epc,
      keyFeatures: facts.features,
      councilTaxBand: facts.council ?? null,
      leaseYearsRemaining: facts.leaseYears ?? null,
      groundRentPence: facts.groundRentPence == null ? null : BigInt(facts.groundRentPence),
      serviceChargePence: facts.serviceChargePence == null ? null : BigInt(facts.serviceChargePence),
      auctioneerNote: facts.note ?? null,
      importantNotice: facts.notice ?? null,
      addendumAt: facts.addendum?.at ?? null,
      addendumNote: facts.addendum?.note ?? null,
      packIssuedAt: new Date(l.startAt.getTime() - 2 * days(1)),
      contactName: contact.name,
      contactRole: contact.role,
      guidePricePence: BigInt(l.guidePence),
      estimatedRentPence: facts.rentPence == null ? null : BigInt(facts.rentPence),
      buyNowPence: l.buyNowPence == null ? null : BigInt(l.buyNowPence),
      startingBidPence: BigInt(l.startPence),
      reservePricePence: BigInt(l.reservePence),
      bidStepPence: BigInt(l.stepPence),
      auctionStartAt: l.startAt,
      auctionEndAt: l.endAt,
      status: 'PUBLISHED',
      lotNumber: l.lotNumber,
      submittedAt: l.startAt,
      approvedAt: l.startAt,
    };
    await prisma.listing.upsert({
      where: { id: l.id },
      update: {
        ...listingData,
        id: undefined,
      },
      create: listingData,
    });
    for (let i = 0; i < l.images.length; i++) {
      const url = l.images[i]!;
      await prisma.listingImage.upsert({
        where: { listingId_sortOrder: { listingId: l.id, sortOrder: i } },
        update: { url, altText: l.title },
        create: { listingId: l.id, url, altText: l.title, sortOrder: i },
      });
    }

    const highest = l.bids.reduce<SeedListing['bids'][number] | null>(
      (best, b) => (best == null || b.amountPence > best.amountPence ? b : best),
      null,
    );
    const reserveMet = highest != null && highest.amountPence >= l.reservePence;
    const auctionData = {
      listingId: l.id,
      status: l.auctionStatus,
      startAt: l.startAt,
      endAt: l.endAt,
      originalEndAt: l.endAt,
      extensionCount: 0,
      startingBidPence: BigInt(l.startPence),
      bidStepPence: BigInt(l.stepPence),
      reservePricePence: BigInt(l.reservePence),
      reserveMet,
      currentBidPence: highest ? BigInt(highest.amountPence) : null,
      currentWinnerId: l.winnerId ?? null,
      endedAt: l.endedAt ?? null,
    };
    const auction = await prisma.auction.upsert({
      where: { listingId: l.id },
      update: auctionData,
      create: { id: ID(200 + l.n), ...auctionData },
    });

    for (let i = 0; i < l.bids.length; i++) {
      const b = l.bids[i]!;
      const isHighest = highest != null && b.amountPence === highest.amountPence;
      const bidId = ID(300 + l.n * 10 + i);
      await prisma.bid.upsert({
        where: { id: bidId },
        update: { amountPence: BigInt(b.amountPence), status: isHighest ? 'LEADING' : 'OUTBID', createdAt: b.at },
        create: {
          id: bidId,
          auctionId: auction.id,
          bidderId: b.bidderId,
          amountPence: BigInt(b.amountPence),
          status: isHighest ? 'LEADING' : 'OUTBID',
          createdAt: b.at,
        },
      });
    }

    if (l.payment && l.winnerId) {
      const amount = reservationFeePence(highest!.amountPence);
      const paymentData = {
        auctionId: auction.id,
        buyerId: l.winnerId,
        amountPence: BigInt(amount),
        currency: 'GBP',
        status: l.payment.paid ? ('PAID' as const) : ('PENDING' as const),
        checkoutExpiresAt: new Date((l.endedAt?.getTime() ?? now) + 24 * hours(1)),
        paidAt: l.payment.paid ? new Date((l.endedAt?.getTime() ?? now) + hours(1)) : null,
      };
      await prisma.payment.upsert({
        where: { auctionId: auction.id },
        update: paymentData,
        create: { id: ID(500 + l.n), ...paymentData },
      });
    }
  }

  // One listing waiting for admin review so the queue is not empty on first run.
  const pendingId = ID(124);
  const pendingData: Prisma.ListingUncheckedCreateInput = {
    id: pendingId,
    sellerId: ID(3),
    title: '3-bed townhouse with roof terrace',
    description:
      'A modern three-bedroom townhouse arranged over three floors with a roof terrace, integral garage and open-plan kitchen/diner. Located close to Altrincham town centre and excellent schools. Demo listing with sample information.',
    addressLine1: '8 Regent Mews',
    town: 'Altrincham',
    postcode: 'WA14 2AB',
    propertyType: 'HOUSE',
    bedrooms: 3,
    tenure: 'FREEHOLD',
    epcRating: 'B',
    guidePricePence: BigInt(42_500_000),
    estimatedRentPence: BigInt(210_000),
    startingBidPence: BigInt(39_000_000),
    reservePricePence: BigInt(40_500_000),
    bidStepPence: BigInt(500_000),
    auctionStartAt: at(days(3)),
    auctionEndAt: at(days(10)),
    status: 'PENDING_REVIEW',
    submittedAt: at(-hours(2)),
  };
  await prisma.listing.upsert({
    where: { id: pendingId },
    update: { status: 'PENDING_REVIEW', submittedAt: at(-hours(2)), auctionStartAt: at(days(3)), auctionEndAt: at(days(10)) },
    create: pendingData,
  });
  await prisma.listingImage.upsert({
    where: { listingId_sortOrder: { listingId: pendingId, sortOrder: 0 } },
    update: {},
    create: {
      listingId: pendingId,
      url: SAMPLE_IMAGE,
      altText: '3-bed townhouse with roof terrace',
      sortOrder: 0,
    },
  });

  // Demo bidder checks: the three buyer accounts are approved to bid on every published lot.
  // This is a demo check only: no identity document was seen. New accounts register on the lot page.
  const buyers = [ID(4), ID(5), ID(6)];
  const published = await prisma.listing.findMany({ where: { status: 'PUBLISHED' }, select: { id: true } });
  for (const listing of published) {
    for (const bidderId of buyers) {
      await prisma.bidderRegistration.upsert({
        where: { userId_listingId: { userId: bidderId, listingId: listing.id } },
        update: { status: 'APPROVED' },
        create: {
          userId: bidderId,
          listingId: listing.id,
          status: 'APPROVED',
          idType: 'PASSPORT',
          idLast4: '4821',
          termsAcceptedAt: at(-days(3)),
          approvedAt: at(-days(2)),
        },
      });
    }
  }

  // Buyer1 starts with two saved lots so the watchlist is not empty.
  for (const [i, listingId] of [ID(102), ID(105)].entries()) {
    await prisma.watchlistItem.upsert({
      where: { userId_listingId: { userId: ID(4), listingId } },
      update: {},
      create: { userId: ID(4), listingId, createdAt: at(-hours(2 + i)) },
    });
  }

  // Two sample enquiries so the staff panel has work to show.
  const seedEnquiries = [
    {
      id: ID(701),
      type: 'VIEWING' as const,
      listingId: ID(102),
      name: 'Hannah Price',
      email: 'hannah.price@example.com',
      phone: '01632 960 118',
      preferredDate: at(days(1)),
      message: 'I would like to view Orchard Cottage on Saturday morning, if a slot is free.',
    },
    {
      id: ID(702),
      type: 'VALUATION' as const,
      listingId: null,
      name: 'Mark Ellery',
      email: 'mark.ellery@example.com',
      phone: '01632 960 204',
      preferredDate: null,
      message: 'I am selling a three-bedroom semi in Sale and would like an auction valuation.',
    },
  ];
  for (const e of seedEnquiries) {
    await prisma.enquiry.upsert({
      where: { id: e.id },
      update: { status: 'NEW' },
      create: { ...e, status: 'NEW', userId: null },
    });
  }

  console.log('Seed complete:', {
    admin: admin.email,
    demoPassword: 'DemoPass123!',
    listings: listings.length + 1,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
