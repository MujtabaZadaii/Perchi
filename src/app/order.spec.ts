import { describe, expect, it } from 'vitest';
import { checkDuplicate, computeTotals, parseChat, toCsv, type Order } from './order';

const base: Order = {
  id: 'P-1001',
  createdAt: '2026-12-27',
  name: 'Ayesha Khan',
  phone: '03000000001',
  city: 'Lahore',
  address: 'House 12 Johar Town',
  items: 'Lawn suit',
  qty: 1,
  amount: 4850,
  advance: 500,
  payment: 'Advance',
  status: 'confirmed',
  tid: 'TID123',
  shotHash: 'abc',
};

describe('parseChat', () => {
  it('parses structured template', () => {
    const d = parseChat(
      'Assalam o Alaikum, mujhe order karna hai. Product: 3-piece lawn suit mint green. Quantity: 1. Naam: Ayesha Khan. Phone: 0300 0000001. City: Lahore. Address: House 12, Street 4, Johar Town. Payment: COD. Rs 4,850',
    );
    expect(d.name).toContain('Ayesha');
    expect(d.phone).toBe('03000000001');
    expect(d.city).toBe('Lahore');
    expect(d.amount).toBe(4850);
    expect(d.payment).toBe('COD');
  });
  it('parses free-form Roman Urdu with advance', () => {
    const d = parseChat(
      'salam bhai order: wireless earbuds 1 adad, Rs 3,499. Maine JazzCash pe 500 advance bhej diya hai, baqi COD. Naam: Hamza Tariq, 0333 0000003, G-11/2 Islamabad, house 7 street 9',
    );
    expect(d.phone).toBe('03330000003');
    expect(d.city).toBe('Islamabad');
    expect(d.advance).toBe(500);
    expect(d.payment).toBe('Advance');
  });
  it('flags missing fields instead of guessing', () => {
    const d = parseChat('price?');
    expect(d.missing).toContain('phone');
    expect(d.missing).toContain('amount');
  });
  it('normalizes +92 phone', () => {
    expect(
      parseChat('Naam: Ali Raza, +92 302 0000007, Karachi, COD, Rs 2,500, order: shoes').phone,
    ).toBe('03020000007');
  });
});

describe('checkDuplicate', () => {
  it('blocks reused TID', () => {
    const w = checkDuplicate([base], { tid: 'tid123' });
    expect(w[0]?.level).toBe('block');
  });
  it('blocks exact screenshot hash', () => {
    expect(checkDuplicate([base], { shotHash: 'abc' })[0]?.level).toBe('block');
  });
  it('warns same phone+amount', () => {
    expect(checkDuplicate([base], { amount: 4850, phone: '03000000001' })[0]?.level).toBe('warn');
  });
  it('clean candidate passes', () => {
    expect(checkDuplicate([base], { tid: 'NEW9', amount: 100, phone: '03110000000' })).toEqual([]);
  });
});

describe('totals + csv', () => {
  it('computes totals excluding returned', () => {
    const t = computeTotals([base, { ...base, id: 'P-2', status: 'returned' }], '2026-12-27');
    expect(t.todayCount).toBe(1);
    expect(t.codPending).toBe(4350);
    expect(t.received).toBe(500);
  });
  it('csv has BOM and escaped fields', () => {
    const csv = toCsv([{ ...base, address: 'House 1, "Block" A' }]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('""Block""');
  });
});

describe('parseChat Roman Urdu', () => {
  it('mixed: chahiye + qty word + rupay + parcel par paisay', () => {
    const d = parseChat(
      'Salam bhai, mujhe black kurta medium do piece chahiye. Qeemat 6200 rupay hai, paisay parcel milne par dunga. Mera naam Bilal Ahmed hai, number 0321-0000002, pata House 45 Block C North Nazimabad Karachi',
    );
    expect(d.name).toBe('Bilal Ahmed');
    expect(d.phone).toBe('03210000002');
    expect(d.city).toBe('Karachi');
    expect(d.qty).toBe(2);
    expect(d.amount).toBe(6200);
    expect(d.payment).toBe('COD');
    expect(d.items.toLowerCase()).toContain('kurta');
  });
  it('bayana + baqi split derives total', () => {
    const d = parseChat(
      'Bhai order hai: wireless earbuds ek adad. Bayana 1000 JazzCash kar diya hai, baqi 2499 parcel par. Naam Hamza Tariq, 0333 000 0003, Islamabad',
    );
    expect(d.advance).toBe(1000);
    expect(d.amount).toBe(3499);
    expect(d.payment).toBe('Advance');
    expect(d.phone).toBe('03330000003');
    expect(d.city).toBe('Islamabad');
  });
  it('amount with /- and city alias Khi', () => {
    const d = parseChat(
      'Order karna hai: shoes UK9 brown, 7900/- COD. Naam Usman Ghani, mobile +92 345 0000005, Khi',
    );
    expect(d.amount).toBe(7900);
    expect(d.city).toBe('Karachi');
    expect(d.phone).toBe('03450000005');
  });
  it('raqam label + teen jori + Pindi alias', () => {
    const d = parseChat(
      'Mujhe golden bangles teen jori chahiye, raqam Rs 1,800. Naam: Sana Iqbal, 0312-0000006, Pindi, mohalla Satellite Town gali number 3',
    );
    expect(d.qty).toBe(3);
    expect(d.amount).toBe(1800);
    expect(d.city).toBe('Rawalpindi');
    expect(d.address.toLowerCase()).toContain('mohalla');
  });
  it('poori payment kar di = Paid', () => {
    const d = parseChat(
      'Bhai 3-piece lawn suit mint chahiye, 4850 rupay. Poori payment kar di hai Easypaisa par. Naam Ayesha Khan, 0300 0000001, Lahore, ghar number 12 Johar Town',
    );
    expect(d.payment).toBe('Paid');
    expect(d.amount).toBe(4850);
    expect(d.city).toBe('Lahore');
  });
  it('6.2k amount unambiguous', () => {
    const d = parseChat('Order: kurta medium, 6.2k, COD. Naam Ali Raza, 0302 0000007, Faisalabad');
    expect(d.amount).toBe(6200);
  });
  it('new cities: Okara, Sheikhupura, Mirpur', () => {
    expect(parseChat('Naam: Ahmad, 0301 0000008, Okara, COD, Rs 2,000, order: cap').city).toBe(
      'Okara',
    );
    expect(
      parseChat('Naam: Ahmad, 0301 0000008, Sheikhupura, COD, Rs 2,000, order: cap').city,
    ).toBe('Sheikhupura');
    expect(parseChat('Naam: Ahmad, 0301 0000008, Mirpur, COD, Rs 2,000, order: cap').city).toBe(
      'Mirpur',
    );
  });
  it('sector address cue without label', () => {
    const d = parseChat(
      'Salam, mujhe unstitched suit chahiye do set, qeemat 3950/-. Naam Fatima Noor, 0301-0000004, Multan, sector B phase 2 qareeb masjid',
    );
    expect(d.qty).toBe(2);
    expect(d.amount).toBe(3950);
    expect(d.city).toBe('Multan');
    expect(d.address.toLowerCase()).toContain('sector');
  });
  it('mein X hoon name + bhej dein item', () => {
    const d = parseChat(
      'Assalam o alaikum, mein Ahmed Raza hoon. Bhej dein: blue shalwar kameez large, Rs 3,200, COD, 0322 0000009, Gujranwala',
    );
    expect(d.name).toBe('Ahmed Raza');
    expect(d.amount).toBe(3200);
    expect(d.city).toBe('Gujranwala');
  });
  it('phone digits never become amount', () => {
    const d = parseChat(
      'Naam: Sara, number 03331234567, Karachi. Order: dupatta, COD par bhej dein',
    );
    expect(d.phone).toBe('03331234567');
    expect(d.amount).toBe(0);
    expect(d.missing).toContain('amount');
  });
  it('advance larger than stated total clamps to Paid', () => {
    const d = parseChat(
      'Order: watch, Rs 2,500. Bayana 2500 bhej diya. Naam Daniyal, 0345 0000010, Sialkot',
    );
    expect(d.advance).toBe(2500);
    expect(d.payment).toBe('Paid');
  });
  it('missing fields stay missing in Roman Urdu too', () => {
    const d = parseChat('bhai ye wala suit chahiye, qeemat bata dein');
    expect(d.missing).toContain('phone');
    expect(d.missing).toContain('name');
    expect(d.amount).toBe(0);
  });
  it('paanch piece + advance label after amount', () => {
    const d = parseChat(
      'Mujhe socks paanch piece chahiye, total 1500 rupay, 500 advance bhej raha hoon baqi COD. Naam Imran, 0300 0000011, Hyderabad',
    );
    expect(d.qty).toBe(5);
    expect(d.amount).toBe(1500);
    expect(d.advance).toBe(500);
    expect(d.payment).toBe('Advance');
  });
});

describe('parseChat colloquial Roman Urdu (free-AI hardening)', () => {
  it('exact customer message: 2000 hazar redundant unit + hosue typo', () => {
    const d = parseChat(
      'hello mera naam mujtaba hai aur mujhe kurta chaiye 2000 hazar ka cod pe chaiye hosue hai e65 karachi',
    );
    expect(d.name).toBe('Mujtaba');
    expect(d.items).toBe('kurta');
    expect(d.amount).toBe(2000);
    expect(d.payment).toBe('COD');
    expect(d.address).toBe('house E65');
    expect(d.city).toBe('Karachi');
    expect(d.phone).toBe('');
    expect(d.missing).toEqual(['phone']);
  });
  it('dhai hazar = 2500', () => {
    const d = parseChat('mujhe shirt chahiye dhai hazar ki, cod, naam Ali, Lahore');
    expect(d.amount).toBe(2500);
    expect(d.items).toBe('shirt');
  });
  it('sawa lakh = 125000 and adha lakh = 50000', () => {
    expect(parseChat('mujhe bike chahiye sawa lakh ki, cod, naam Ali, Lahore').amount).toBe(125000);
    expect(parseChat('mujhe phone chahiye adha lakh ka, cod, naam Ali, Lahore').amount).toBe(50000);
  });
  it('paune do hazar = 1750, sawa do hazar = 2250, saade teen hazar = 3500, dedh hazar = 1500', () => {
    expect(parseChat('kurta chahiye paune do hazar ka cod naam Ali Lahore').amount).toBe(1750);
    expect(parseChat('kurta chahiye sawa do hazar ka cod naam Ali Lahore').amount).toBe(2250);
    expect(parseChat('kurta chahiye saade teen hazar ka cod naam Ali Lahore').amount).toBe(3500);
    expect(parseChat('kurta chahiye dedh hazar ka cod naam Ali Lahore').amount).toBe(1500);
  });
  it('5000 hazar redundant unit = 5000, but 200 hazar = 200000', () => {
    expect(parseChat('mujhe kurta chahiye 5000 hazar ka cod naam Ali Lahore').amount).toBe(5000);
    expect(parseChat('mujhe car chahiye 200 hazar ki cod naam Ali Lahore').amount).toBe(200000);
  });
  it('word numbers: teen hazar paanch sau = 3500, ek lakh bees hazar = 120000', () => {
    expect(parseChat('suit chahiye teen hazar paanch sau ka cod naam Sara Karachi').amount).toBe(
      3500,
    );
    expect(parseChat('bike chahiye ek lakh bees hazar ki cod naam Sara Karachi').amount).toBe(
      120000,
    );
  });
  it('bare number fallback after masking phone and address', () => {
    const d = parseChat('mujhe kurta chahiye 2500 cod, naam Ali, 0300 0000012, house 45 Karachi');
    expect(d.amount).toBe(2500);
    expect(d.phone).toBe('03000000012');
    expect(d.address).toContain('house 45');
  });
  it('budget guard: 2000 tak ka is a ceiling, amount stays missing', () => {
    const d = parseChat('mujhe kurta chahiye 2000 tak ka, cod, naam Ali, Lahore');
    expect(d.amount).toBe(0);
    expect(d.missing).toContain('amount');
  });
  it('mein karachi se hoon = city, not name', () => {
    const d = parseChat('mein karachi se hoon, mujhe kurta chahiye do hazar ka cod');
    expect(d.name).toBe('');
    expect(d.missing).toContain('name');
    expect(d.city).toBe('Karachi');
    expect(d.amount).toBe(2000);
    expect(d.items).toBe('kurta');
  });
  it('bayana paanch sau baqi do hazar = advance 500, total 2500', () => {
    const d = parseChat(
      'mujhe kurta chahiye, bayana paanch sau bhej diya, baqi do hazar cod par, naam Ali, Lahore',
    );
    expect(d.advance).toBe(500);
    expect(d.amount).toBe(2500);
    expect(d.payment).toBe('Advance');
  });
  it('amount inside item clause is stripped: mujhe 2000 ka kurta chahiye', () => {
    const d = parseChat('mujhe 2000 ka kurta chahiye cod naam Ali Lahore');
    expect(d.items).toBe('kurta');
    expect(d.amount).toBe(2000);
    const d2 = parseChat('mujhe do hazar ki shirt chahiye cod naam Ali Lahore');
    expect(d2.items).toBe('shirt');
    expect(d2.amount).toBe(2000);
  });
  it('qty word vs amount word: do kurte = qty 2, do hazar = amount', () => {
    const d = parseChat('mujhe do kurte chahiye do hazar ke cod naam Ali Lahore');
    expect(d.qty).toBe(2);
    expect(d.amount).toBe(2000);
    expect(d.items).toBe('kurte');
  });
  it('typos: mera nam, adres, kimat, fone', () => {
    const d = parseChat(
      'mera nam Ahmed hai, mujhe cap chahiye, kimat 900 hai, cod, adres flat 4b Clifton Karachi, fone 0300 0000013',
    );
    expect(d.name).toBe('Ahmed');
    expect(d.amount).toBe(900);
    expect(d.address.toLowerCase()).toContain('flat 4B'.toLowerCase());
    expect(d.phone).toBe('03000000013');
    expect(d.city).toBe('Karachi');
  });
  it('ghar par paisay dunga is COD, not address', () => {
    const d = parseChat('mujhe kurta chahiye do hazar ka, ghar par paisay dunga, naam Ali, Lahore');
    expect(d.payment).toBe('COD');
    expect(d.address).toBe('');
    expect(d.missing).toContain('address');
  });
  it('name without hai / naam mera / mein X aur', () => {
    expect(parseChat('mera naam mujtaba, mujhe kurta chahiye 2000 ka cod Karachi').name).toBe(
      'Mujtaba',
    );
    expect(parseChat('naam mera mujtaba hai, mujhe kurta chahiye 2000 ka cod Karachi').name).toBe(
      'Mujtaba',
    );
    expect(parseChat('mein mujtaba aur mujhe kurta chahiye 2000 ka cod Karachi').name).toBe(
      'Mujtaba',
    );
    expect(parseChat('my name is Mujtaba Hyder, kurta chahiye 2000 ka cod Karachi').name).toBe(
      'Mujtaba Hyder',
    );
  });
});
